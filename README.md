# Jomath

Tableau blanc pour professeurs de mathématiques : écriture au stylet, géométrie dynamique, formules, fonctions, PDF, outils de classe.

- **Utiliser** : ouvrir la page publiée (GitHub Pages) puis « Installer l’appli » pour l’avoir aussi hors ligne.
- **Enregistrement** : automatique, sur l’appareil (IndexedDB). « Télécharger » produit un fichier `.tableau` qu’on rouvre avec « Ouvrir un fichier ».
- **Comptes privés (optionnel)** : voir `COMPTES.md` et `supabase.sql`.

Tout tient dans `index.html` (+ `sw.js` pour le hors ligne et `manifest.webmanifest` pour l’installation).

## Tests

`node --test tests/*.test.mjs` (Node 22 et Chrome, rien à installer ; Internet nécessaire pour les bibliothèques de formules et d’export). Ils vérifient la sauvegarde, les calques, les formules et les exports, et GitHub les relance à chaque envoi (`.github/workflows/tests.yml`).

## Lecture des formules manuscrites

« Écrit → Maths » combine deux lectures :

- **TeXlet** (`models/texlet/`), modèle libre qui tourne directement dans la page grâce à [ONNX Runtime Web](https://onnxruntime.ai/). Il vient de [aloudreader/texlet](https://huggingface.co/aloudreader/texlet), © 2026 les auteurs de TeXlet, sous licence **GNU AGPL-3.0** (voir `models/texlet/LICENSE` et `models/texlet/NOTICE`). Les fichiers sont repris tels quels (empreintes dans `SHA256SUMS`) ; `vocab.json` est la liste `vocab` de leur `tokenizer_meta.json`.
- la reconnaissance d’écriture de Google, lue symbole par symbole, dont les résultats sont proposés en alternatives.
