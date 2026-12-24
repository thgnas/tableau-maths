// Outillage des tests : sert le dépôt en local et pilote Chrome sans aucune dépendance à installer
// (Node 22 suffit : protocole DevTools via le WebSocket intégré).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
// Seul Internet autorisé : les bibliothèques (formules, PDF, PowerPoint). Aucun autre service n'est contacté.
const HOTES = ['127.0.0.1', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

export const pause = ms => new Promise(r => setTimeout(r, ms));

function trouverChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const noms = ['google-chrome', 'chromium', 'chromium-browser'];
  for (const d of (process.env.PATH || '').split(path.delimiter))
    for (const n of noms) if (existsSync(path.join(d, n))) return path.join(d, n);
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(mac)) return mac;
  throw new Error('Chrome introuvable : indique son chemin dans la variable CHROME_BIN');
}

async function servir() {
  const srv = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(RACINE, p);
    if (!f.startsWith(RACINE)) { res.writeHead(403).end(); return; }
    try { const data = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(data); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return srv;
}

export async function demarrer() {
  const srv = await servir();
  const profil = await mkdtemp(path.join(tmpdir(), 'jomath-test-'));
  const proc = spawn(trouverChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...(process.env.CI ? ['--no-sandbox'] : []),
    `--host-resolver-rules=MAP * ~NOTFOUND, ${HOTES.map(h => 'EXCLUDE ' + h).join(', ')}`, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const adresse = await new Promise((ok, ko) => {
    let log = '';
    const t = setTimeout(() => ko(new Error('Chrome ne démarre pas\n' + log)), 30000);
    proc.on('error', ko);
    proc.on('exit', c => ko(new Error(`Chrome s'est arrêté (code ${c})\n${log}`)));
    proc.stderr.on('data', d => { log += d; const m = log.match(/DevTools listening on (ws:\S+)/); if (m) { clearTimeout(t); ok(m[1]); } });
  });

  const ws = new WebSocket(adresse);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  let n = 0;
  const attentes = new Map(), erreurs = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const a = attentes.get(m.id); attentes.delete(m.id); if (a) m.error ? a.ko(new Error(m.error.message)) : a.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') erreurs.get(m.sessionId)?.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const envoyer = (method, params = {}, sessionId) => new Promise((ok, ko) => {
    attentes.set(++n, { ok, ko });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });

  const url = `http://127.0.0.1:${srv.address().port}/`;

  /** Un onglet neuf, avec son propre stockage : chaque test part d'un appareil vierge. */
  async function ouvrir() {
    const { browserContextId } = await envoyer('Target.createBrowserContext');
    const { targetId } = await envoyer('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await envoyer('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => envoyer(m, p, sessionId);
    erreurs.set(sessionId, []);
    await s('Runtime.enable'); await s('Page.enable'); await s('Network.enable');
    await s('Network.setBypassServiceWorker', { bypass: true });
    await s('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    const page = {
      erreurs: erreurs.get(sessionId),
      /** Exécute une fonction dans la page (elle voit toutes les fonctions de l'appli). */
      async dans(fn, ...args) {
        const r = await s('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async attendre(fn, quoi = String(fn), delai = 15000) {
        const fin = Date.now() + delai;
        while (Date.now() < fin) {
          try { if (await page.dans(fn)) return; } catch { /* page en cours de chargement */ }
          await pause(50);
        }
        throw new Error('Délai dépassé : ' + quoi);
      },
      async pret() {
        await page.attendre(() => document.readyState === 'complete' && typeof startApp === 'function' && !document.querySelector('#home').hidden, 'accueil affiché');
        // les boîtes de dialogue bloqueraient le test : on répond à leur place
        await page.dans(() => { window.confirm = () => true; window.prompt = (q, def) => def ?? 'Test'; });
      },
      async recharger() { await s('Page.reload'); await pause(100); await page.pret(); },
      /** Crée un tableau comme depuis l'accueil. */
      async nouveau(titre = 'Cours test') {
        await page.dans(async t => { window.prompt = () => t; await newProject('board'); opt.holdShapes = false; }, titre);
      },
      /** Un vrai trait à la souris, en coordonnées de la zone de dessin. */
      async tracer(points) {
        const o = await page.dans(() => { setTool('pen'); document.querySelectorAll('#coach').forEach(e => e.hidden = true); const r = stage.getBoundingClientRect(); return { x: r.left, y: r.top }; });
        const souris = (type, [x, y], buttons) => s('Input.dispatchMouseEvent', { type, x: o.x + x, y: o.y + y, button: 'left', buttons, clickCount: 1 });
        await souris('mousePressed', points[0], 1);
        for (const p of points.slice(1)) await souris('mouseMoved', p, 1);
        await souris('mouseReleased', points.at(-1), 0);
      },
    };
    await s('Page.navigate', { url });
    await page.pret();
    return page;
  }

  async function fermer() {
    ws.close();
    const fini = new Promise(r => proc.once('exit', r));
    proc.kill();
    await fini;
    srv.closeAllConnections(); srv.close();
    await rm(profil, { recursive: true, force: true, maxRetries: 5 });
  }
  return { ouvrir, fermer };
}
