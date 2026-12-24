import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer } from './navigateur.mjs';

let nav, p;
test.before(async () => { nav = await demarrer(); p = await nav.ouvrir(); await p.nouveau(); });
test.after(async () => { await nav?.fermer(); });
test.afterEach(() => assert.deepEqual(p.erreurs, [], 'erreur JavaScript dans la page'));

test('fonctions tapées : priorités, signes et écriture française', async () => {
  // [expression, x, résultat]
  const cas = [['2x+1', 3, 7], ['f(x)=x²-4', 3, 5], ['y = -x^2', 3, -9], ['(-x)^2', 3, 9], ['2,5x', 2, 5],
    ['3(x+1)', 2, 9], ['x(x-1)', 4, 12], ['√(x+1)', 8, 3], ['2×x÷4', 6, 3], ['5−x', 2, 3], ['2^-x', 1, .5],
    ['2πx', 1, 2 * Math.PI], ['abs(x)', -2, 2], ['1/x', 4, .25]];
  const obtenu = await p.dans(cas => cas.map(([e, x]) => compile(e)?.(x) ?? null), cas);
  cas.forEach(([e, x, attendu], i) => assert.ok(obtenu[i] !== null && Math.abs(obtenu[i] - attendu) < 1e-9, `${e} en x=${x} : ${obtenu[i]} au lieu de ${attendu}`));
});

test('une saisie invalide est refusée', async () => {
  for (const e of ['', '2+', 'abc', 'x)', 'sin', 'alert(1)', 'x;x'])
    assert.equal(await p.dans(e => compile(e) === null, e), true, JSON.stringify(e));
});

test('symboles tapés au clavier', async () => {
  assert.deepEqual(await p.dans(() => ['x^2 <= 4', 'a != b', 'sqrt(2)', 'u_1 -> pi', 'copie'].map(mathify)),
    ['x² ≤ 4', 'a ≠ b', '√(2)', 'u₁ → π', 'copie']);
});

test('correction rapide : écriture simple ⇄ formule', async () => {
  assert.equal(await p.dans(() => plainToTex('1/2')), '\\frac{1}{2}');
  assert.equal(await p.dans(() => plainToTex('(x+1)/4')), '\\frac{x+1}{4}');
  assert.equal(await p.dans(() => plainToTex('racine(2)')), '\\sqrt{2}');
  assert.equal(await p.dans(() => texToPlain('\\frac{3}{4}')), '3/4');
  assert.equal(await p.dans(() => texToPlain('x^{2} \\leq 5')), 'x² ≤ 5');
  // aller-retour : corriger sans rien changer ne doit pas modifier la formule
  // (les espaces autour de + et − peuvent changer : c'est la formule produite qui doit rester la même)
  for (const s of ['x² + 3/4 = √2', '(x + 1)/(x - 1)', '2x/3 ≥ 1', 'AB² + AC² = BC²', '3,5 × 2 = 7']) {
    const [avant, apres] = await p.dans(s => [plainToTex(s), plainToTex(texToPlain(plainToTex(s)))], s);
    assert.equal(apres, avant, s);
  }
});

test('texte converti en formule', async () => {
  assert.equal(await p.dans(() => textToTex('3/4 × x²')), '\\frac{3}{4} \\times  x^{2}');
});

test('une formule posée sur le tableau se dessine, se modifie et s’annule', async () => {
  await p.dans(() => { texTarget = null; texIn.value = '\\frac{1}{2}+\\sqrt{3}'; texOk(); });
  await p.attendre(() => texImg(layer().objects[0])?.ok === true, 'rendu MathJax (il faut Internet)', 30000);
  const t = await p.dans(() => bbox(layer().objects[0]));
  assert.ok(t.w > 20 && t.h > 20, JSON.stringify(t));
  await p.dans(() => { texTarget = layer().objects[0]; texIn.value = 'x=2'; texOk(); });
  assert.deepEqual(await p.dans(() => layer().objects.map(o => o.tex)), ['x=2']);
  await p.dans(() => undo());
  assert.deepEqual(await p.dans(() => layer().objects.map(o => o.tex)), ['\\frac{1}{2}+\\sqrt{3}']);
});
