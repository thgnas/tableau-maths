import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer } from './navigateur.mjs';

let nav;
test.before(async () => { nav = await demarrer(); });
test.after(async () => { await nav?.fermer(); });

const objets = () => page().layers.flatMap(l => l.objects).map(o => o.type);
const texte = t => { checkpoint(); layer().objects.push({ id: uid(), type: 'text', x: 0, y: 0, text: t, color: '#1e293b', size: 3 }); changed(); };

async function essai(nom, fn) {
  test(nom, async () => { const p = await nav.ouvrir(); await fn(p); assert.deepEqual(p.erreurs, [], 'erreur JavaScript dans la page'); });
}

essai('un trait écrit est enregistré tout seul et retrouvé après rechargement', async p => {
  await p.nouveau('Fractions 5e B');
  await p.tracer([[300, 300], [340, 330], [380, 310], [420, 350]]);
  assert.deepEqual(await p.dans(objets), ['stroke']);
  await p.attendre(async () => (await IDB.all('docs')).some(r => r.data.pages[0].layers[0].objects.length === 1), 'enregistrement automatique');
  await p.recharger();
  assert.equal(await p.dans(async () => (await IDB.all('meta'))[0].title), 'Fractions 5e B');
  assert.equal(await p.dans(async () => openProject((await IDB.all('meta'))[0].id)), true);
  assert.deepEqual(await p.dans(objets), ['stroke']);
});

essai('fermer la page juste après avoir écrit ne perd rien', async p => {
  await p.nouveau();
  await p.dans(async () => { await saveNow(true); });
  await p.dans(texte, 'dernière seconde');
  await p.recharger(); // avant le délai d'enregistrement automatique
  await p.dans(async () => openProject((await IDB.all('meta'))[0].id));
  assert.equal(await p.dans(() => layer().objects[0]?.text), 'dernière seconde');
});

essai('deux tableaux ne s’écrasent pas', async p => {
  await p.nouveau('A');
  await p.dans(texte, 'contenu A');
  await p.nouveau('B');
  await p.dans(texte, 'contenu B');
  const lu = await p.dans(async () => {
    await saveNow(true);
    const docs = await IDB.all('docs');
    return Object.fromEntries(docs.map(r => [r.data.title, r.data.pages[0].layers[0].objects.map(o => o.text)]));
  });
  assert.deepEqual(lu, { A: ['contenu A'], B: ['contenu B'] });
});

essai('les données temporaires (_…) ne sont pas enregistrées', async p => {
  assert.equal(await p.dans(() => ser({ a: 1, _cache: 2, b: { _x: 3, c: 4 } })), '{"a":1,"b":{"c":4}}');
});

essai('fichier .tableau : téléchargé puis rouvert à l’identique', async p => {
  await p.nouveau('Pythagore');
  await p.dans(texte, 'AB² + AC² = BC²');
  const r = await p.dans(async () => {
    const r = await buildExport('tableau', [0]);
    return { nom: r.name, contenu: await r.blob.text() };
  });
  assert.equal(r.nom, 'Pythagore.tableau');
  await p.dans(async c => { await importProjectFile(new File([c], 'Pythagore.tableau')); await saveNow(true); }, r.contenu);
  assert.equal(await p.dans(() => layer().objects[0].text), 'AB² + AC² = BC²');
  assert.equal(await p.dans(async () => (await IDB.all('meta')).length), 2, 'l’original est conservé');
});

essai('un fichier abîmé est refusé sans toucher au tableau ouvert', async p => {
  await p.nouveau('Intact');
  await p.dans(texte, 'à garder');
  for (const c of ['pas du json', '{"pages":[]}', '{}'])
    await p.dans(async c => { await importProjectFile(new File([c], 'x.tableau')); }, c);
  assert.deepEqual(await p.dans(() => [doc.title, layer().objects[0].text]), ['Intact', 'à garder']);
});
