# Activer les comptes professeurs (privés)

Sans cette étape, le tableau marche quand même : tout est enregistré dans le navigateur de l'appareil.
Avec les comptes, chaque prof retrouve ses tableaux partout, et **personne ne voit ceux des autres**.

## 1. Créer le projet (gratuit, 5 minutes)
1. Va sur https://supabase.com et crée un compte, puis **New project** (choisis la région Europe, ex. Paris ou Francfort).
2. Note le mot de passe de la base quelque part (tu n'en auras pas besoin dans le tableau).

## 2. Créer la table sécurisée
1. Dans le projet : **SQL Editor** > **New query**.
2. Colle tout le contenu de `supabase.sql` puis **Run**.
   Ça crée la table `boards` et les règles qui font que chaque prof ne voit que ses tableaux.

## 3. Brancher le tableau
1. **Project Settings** > **API** : copie la **Project URL** et la clé **anon public**.
2. Dans `index.html`, cherche la ligne :
   ```js
   const CLOUD={url:'',key:''};
   ```
   et remplis-la, par exemple :
   ```js
   const CLOUD={url:'https://abcdxyz.supabase.co',key:'eyJhbGciOi...'};
   ```
   La clé « anon public » est faite pour être dans une page web : ce sont les règles de l'étape 2 qui protègent les données.
   **Ne mets jamais la clé `service_role` dans le fichier.**

## 4. Les e-mails de confirmation
- **Authentication** > **URL Configuration** > **Site URL** : mets l'adresse en ligne du tableau
  (ex. `https://thgnas.github.io/tableau-maths/`). Les liens « confirmer mon compte » et « mot de passe oublié » y renvoient.
- Le service d'e-mails gratuit de Supabase est limité (quelques e-mails par heure). Pour beaucoup de profs,
  branche un service d'envoi (Authentication > Emails > SMTP), par exemple Brevo qui a une offre gratuite.

## Ce que voit qui
- Un prof connecté : uniquement ses propres tableaux (règles de sécurité dans la base, pas seulement dans la page).
- À la déconnexion, le tableau et la liste d'élèves sont effacés de l'appareil : la personne suivante ne voit rien.
