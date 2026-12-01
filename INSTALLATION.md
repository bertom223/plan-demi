# Installation de ton app « Plan demi-marathon »

Compte environ 20 minutes, une seule fois. Fais-le sur un ordinateur, c'est plus simple.
Les noms de menus de Cloudflare et Strava peuvent varier un peu.

---

## 1. Créer le relais Strava sur Cloudflare (gratuit)

Le relais garde ta clé Strava à l'abri et va chercher tes activités pour l'app.

1. Crée un compte gratuit sur **dash.cloudflare.com**.
2. Menu **Workers et Pages** › **Créer** › **Créer un Worker**.
3. Nomme-le `strava-relais`, puis **Déployer**.
4. Touche **Modifier le code**. Efface tout le code d'exemple, colle le contenu du fichier
   `relais/strava-relais.js` de ce dépôt, puis **Déployer**.
5. Note l'adresse du Worker, du genre `https://strava-relais.TON-NOM.workers.dev`.

### Espace de stockage (KV)
6. Menu **Stockage et bases de données** › **KV** › **Créer un espace de noms**, nomme-le `demi`.
7. Retourne dans ton Worker › **Paramètres** › **Liaisons** › **Ajouter** › **Espace de noms KV**.
   - Nom de la variable : `DEMI_KV`
   - Espace de noms : `demi`

## 2. Créer ton application API Strava

1. Va sur **strava.com/settings/api** (connectée à ton compte Strava).
2. Remplis :
   - **Application Name** : Plan demi
   - **Category** : Training
   - **Website** : l'adresse de ton app GitHub (ex. `https://TON-NOM.github.io/plan-demi/`)
   - **Authorization Callback Domain** : seulement le domaine du relais, sans `https://`
     (ex. `strava-relais.TON-NOM.workers.dev`)
3. Note le **Client ID** et le **Client Secret**. Ne partage jamais le Client Secret.

## 3. Régler le relais

Dans ton Worker › **Paramètres** › **Variables et secrets**, ajoute :

| Nom | Type | Valeur |
|---|---|---|
| `STRAVA_CLIENT_ID` | Texte | ton Client ID Strava |
| `ALLOWED_ORIGIN` | Texte | `https://TON-NOM.github.io` (sans rien après) |
| `STRAVA_CLIENT_SECRET` | Secret | ton Client Secret Strava |
| `APP_KEY` | Secret | une phrase secrète que tu inventes, d'au moins 12 caractères |

Puis **Déployer**.

## 4. Relier l'app

1. Ouvre ton app sur ton iPhone, onglet **Réglages** › **Strava**.
2. Entre l'adresse du relais et ta clé de l'app (la même phrase que `APP_KEY`), puis **Enregistrer**.
3. Touche **Connecter mon compte Strava**, accepte l'accès aux activités.
4. De retour dans l'app, touche **Tester**. Tes activités arrivent toutes seules ensuite,
   chaque fois que tu ouvres l'app (au plus une fois aux 10 minutes).

Bonus : une copie de secours de tes données est aussi gardée sur le relais.

## 5. Transférer ton historique de l'ancienne app

1. Dans l'ancienne app (sur Claude) : **Réglages** › **Télécharger mes données**.
2. Dans la nouvelle app : **Réglages** › **Mes données** › **Importer des données**, choisis le fichier.

## 6. Installer l'app sur ton écran d'accueil

1. Ouvre l'adresse de l'app dans **Safari**.
2. **Partager** › **Sur l'écran d'accueil** › **Ajouter**.

L'icône montre Framboise avec son habit du moment. Elle est fixée quand tu ajoutes l'app.
Attention : sur iPhone, retirer l'app de l'écran d'accueil efface ses données. Si tu veux
mettre à jour l'icône, assure-toi d'avoir une copie (relais ou fichier) avant, puis restaure-la.

---

## Le mot de Claude du lundi

Chaque lundi, une tâche planifiée de Claude lit tes activités Strava et écrit son analyse dans
`analyses/latest.json`. L'app l'affiche dans l'onglet **Suivi**. Claude ne voit pas tes notes de
douleur, qui restent sur ton téléphone. Le bilan automatique de l'app, lui, en tient compte.

Ce dépôt est public : n'y mets jamais de clé ni de mot de passe.
