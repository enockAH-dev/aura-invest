# Aura Invest (PHP + MySQL) — installation avec WAMP

## 1. Démarrer WAMP
Lance WAMP et attends que l'icône dans la barre des tâches soit **verte**.
(Orange ou rouge = Apache ou MySQL n'est pas démarré.)

## 2. Copier le projet
Extrais le zip et mets le dossier `aura-invest` dans le dossier `www` de WAMP :

    C:\wamp64\www\aura-invest

Tu dois avoir ce fichier : `C:\wamp64\www\aura-invest\index.html`

## 3. Ouvrir l'application
Dans ton navigateur : **http://localhost/aura-invest/**

La base de données `aura_invest` et ses tables se créent **automatiquement** la première fois
(dès que la page se charge). Rien à importer.

## 4. Voir la base de données
Ouvre **http://localhost/phpmyadmin** (utilisateur `root`, mot de passe vide), puis clique sur `aura_invest` :
- `users` : les comptes (mots de passe chiffrés)
- `scenarios` : les simulations sauvegardées
- `login_attempts` : limitation des tentatives de connexion

## Si ça ne marche pas
- **« Connexion MySQL impossible »** : WAMP n'est pas vert, ou ton mot de passe MySQL n'est pas vide.
  Dans ce cas modifie `api/config.php` (DB_USER / DB_PASS).
- **Page blanche / 404** : vérifie que le dossier est bien `www\aura-invest` et que l'URL se termine par `/aura-invest/`.
- **Besoin de créer la base à la main** (facultatif) : phpMyAdmin → onglet *Importer* → choisis `sql/schema.sql`.

## Structure
- `index.html` : interface (design Stitch)
- `app.js` : calcul, graphique, compte, sauvegardes
- `api/index.php` : API PHP (inscription, connexion, simulations)
- `api/config.php` : réglages MySQL
- `sql/schema.sql` : structure de la base (facultatif)

## Mise en ligne
Sur un hébergeur PHP/MySQL classique : envoie les fichiers, crée une base MySQL, puis renseigne ses
identifiants dans `api/config.php`. Utilise HTTPS.
