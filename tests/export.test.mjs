import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer } from './navigateur.mjs';

let nav, p;
test.before(async () => {
  nav = await demarrer(); p = await nav.ouvrir(); await p.nouveau('Cours 3e / Thalès');
  // deux pages, avec un rectangle rouge plein de texte sur chacune
  await p.dans(() => {
    const remplir = () => layer().objects.push({ id: uid(), type: 'rect', x: 0, y: 0, w: 200, h: 100, color: '#ff0000', size: 6 },
      { id: uid(), type: 'text', x: 20, y: 20, text: 'Thalès', color: '#1e293b', size: 3 });
    remplir(); document.querySelector('#addPage').click(); remplir(); changed();
  });
});
test.after(async () => { await nav?.fermer(); });
test.afterEach(() => assert.deepEqual(p.erreurs, [], 'erreur JavaScript dans la page'));

// construit le fichier comme le bouton « Télécharger » et le rapporte en texte binaire
const exporter = (fmt, idx) => p.dans(async (fmt, idx) => {
  const r = await buildExport(fmt, idx, 'a4l', 'pages');
  const o = new Uint8Array(await r.blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < o.length; i += 8192) bin += String.fromCharCode(...o.subarray(i, i + 8192));
  return { nom: r.name, bin };
}, fmt, idx);

test('image PNG : nom propre et dessin bien présent', async () => {
  const r = await exporter('png', [1]);
  assert.equal(r.nom, 'Cours 3e - Thalès – Page 2.png');
  assert.ok(r.bin.startsWith('\x89PNG'));
  const rouges = await p.dans(async bin => {
    const img = await createImageBitmap(new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) n++;
    return n;
  }, r.bin);
  assert.ok(rouges > 1000, `rectangle rouge absent (${rouges} points)`);
});

test('PDF : une feuille par page', async () => {
  const r = await exporter('pdf', [0, 1]);
  assert.equal(r.nom, 'Cours 3e - Thalès.pdf');
  assert.ok(r.bin.startsWith('%PDF'));
  assert.equal((r.bin.match(/\/Type\s*\/Page\b/g) || []).length, 2);
});

test('PowerPoint : une diapo par page', async () => {
  const r = await exporter('pptx', [0, 1]);
  assert.equal(r.nom, 'Cours 3e - Thalès.pptx');
  assert.ok(r.bin.startsWith('PK'));
  assert.equal(new Set(r.bin.match(/ppt\/slides\/slide\d+\.xml/g)).size, 2);
});

test('exporter ne modifie pas le tableau ni la page affichée', async () => {
  const etat = () => ser([doc.current, doc.pages]);
  const avant = await p.dans(etat);
  await exporter('pdf', [0]);
  await exporter('pptx', [0]);
  assert.equal(await p.dans(etat), avant);
});

test('le bouton « Télécharger » produit bien le fichier', async () => {
  await p.dans(() => { window.recu = null; window.download = (blob, nom) => { window.recu = { nom, taille: blob.size }; }; openExport('png'); document.querySelector('#expGo').click(); });
  await p.attendre(() => window.recu, 'téléchargement');
  const r = await p.dans(() => window.recu);
  assert.ok(r.nom.endsWith('.png') && r.taille > 1000, JSON.stringify(r));
});
