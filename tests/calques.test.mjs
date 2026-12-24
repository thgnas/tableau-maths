import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer } from './navigateur.mjs';

let nav;
test.before(async () => { nav = await demarrer(); });
test.after(async () => { await nav?.fermer(); });

async function essai(nom, fn) {
  test(nom, async () => { const p = await nav.ouvrir(); await p.nouveau(); await fn(p); assert.deepEqual(p.erreurs, [], 'erreur JavaScript dans la page'); });
}

const noms = () => page().layers.map(l => l.name);
const contenu = () => page().layers.map(l => l.objects.map(o => o.text));
const texte = t => { checkpoint(); layer().objects.push({ id: uid(), type: 'text', x: 0, y: 0, text: t, color: '#1e293b', size: 3 }); changed(); };
const clic = sel => document.querySelector(sel).click();
// bouton d'une ligne de la liste des calques (ligne repérée par le nom du calque)
const action = (nom, act) => { const l = page().layers.find(l => l.name === nom); document.querySelector(`#layerList .lrow[data-id="${l.id}"] [data-act="${act}"]`).click(); };

essai('ajouter, monter, descendre', async p => {
  await p.dans(clic, '#addLayer');
  assert.deepEqual(await p.dans(noms), ['Calque 1', 'Calque 2']);
  assert.equal(await p.dans(() => layer().name), 'Calque 2');
  await p.dans(action, 'Calque 2', 'down');
  assert.deepEqual(await p.dans(noms), ['Calque 2', 'Calque 1']);
  await p.dans(action, 'Calque 2', 'up');
  assert.deepEqual(await p.dans(noms), ['Calque 1', 'Calque 2']);
});

essai('on n’écrit pas sur un calque verrouillé ou masqué', async p => {
  for (const act of ['lock', 'eye']) {
    await p.dans(action, 'Calque 1', act);
    await p.tracer([[300, 300], [360, 340], [420, 320]]);
    assert.equal(await p.dans(() => layer().objects.length), 0, act);
    await p.dans(action, 'Calque 1', act);
  }
  await p.tracer([[300, 300], [360, 340], [420, 320]]);
  assert.equal(await p.dans(() => layer().objects.length), 1);
});

essai('supprimer un calque demande confirmation, et s’annule', async p => {
  await p.dans(clic, '#addLayer');
  await p.dans(texte, 'correction');
  await p.dans(() => { window.confirm = () => false; });
  await p.dans(action, 'Calque 2', 'del');
  assert.deepEqual(await p.dans(contenu), [[], ['correction']]);
  await p.dans(() => { window.confirm = () => true; });
  await p.dans(action, 'Calque 2', 'del');
  assert.deepEqual(await p.dans(noms), ['Calque 1']);
  await p.dans(() => undo());
  assert.deepEqual(await p.dans(contenu), [[], ['correction']]);
  await p.dans(() => redo());
  assert.deepEqual(await p.dans(noms), ['Calque 1']);
});

essai('le dernier calque ne peut pas être supprimé', async p => {
  await p.dans(action, 'Calque 1', 'del');
  assert.deepEqual(await p.dans(noms), ['Calque 1']);
});

essai('effacer le calque ne touche pas aux autres', async p => {
  await p.dans(texte, 'énoncé');
  await p.dans(clic, '#addLayer');
  await p.dans(texte, 'réponse');
  await p.dans(clic, '#clearLayer');
  assert.deepEqual(await p.dans(contenu), [['énoncé'], []]);
  await p.dans(() => undo());
  assert.deepEqual(await p.dans(contenu), [['énoncé'], ['réponse']]);
});

essai('dupliquer puis fusionner', async p => {
  await p.dans(texte, 'x');
  await p.dans(clic, '#dupLayer');
  assert.deepEqual(await p.dans(contenu), [['x'], ['x']]);
  assert.equal(await p.dans(() => new Set(page().layers.flatMap(l => l.objects.map(o => o.id))).size), 2, 'la copie a ses propres objets');
  await p.dans(clic, '#mergeLayer');
  assert.deepEqual(await p.dans(contenu), [['x', 'x']]);
});

essai('« Afficher seul » puis tout réafficher rend la visibilité d’avant', async p => {
  await p.dans(clic, '#addLayer');
  await p.dans(clic, '#addLayer');
  await p.dans(action, 'Calque 1', 'eye');
  const avant = await p.dans(() => page().layers.map(l => l.visible));
  await p.dans(clic, '#soloLayer');
  assert.deepEqual(await p.dans(() => page().layers.map(l => l.visible)), [false, false, true]);
  await p.dans(clic, '#soloLayer');
  assert.deepEqual(await p.dans(() => page().layers.map(l => l.visible)), avant);
});

essai('tableau et géométrie gardent chacun leurs calques', async p => {
  await p.dans(texte, 'au tableau');
  await p.dans(() => setTab('geo'));
  assert.deepEqual(await p.dans(contenu), [[]]);
  await p.dans(texte, 'en géométrie');
  await p.dans(() => setTab('board'));
  assert.deepEqual(await p.dans(contenu), [['au tableau']]);
  await p.dans(() => setTab('geo'));
  assert.deepEqual(await p.dans(contenu), [['en géométrie']]);
});

essai('les calques survivent à l’enregistrement (ordre, masqué, verrouillé)', async p => {
  await p.dans(clic, '#addLayer');
  await p.dans(action, 'Calque 1', 'lock');
  await p.dans(action, 'Calque 2', 'eye');
  await p.dans(async () => { await saveNow(true); });
  await p.recharger();
  await p.dans(async () => openProject((await IDB.all('meta'))[0].id));
  assert.deepEqual(await p.dans(() => page().layers.map(l => [l.name, l.visible, l.locked])), [['Calque 1', true, true], ['Calque 2', false, false]]);
});
