# Guide de déploiement ApexFlow (Supabase + Render + Vercel)

Architecture retenue :
- **Base de données** : PostgreSQL sur **Supabase**, accédée via **Prisma ORM**
- **Backend** : Service Web **Node.js / Express + WebSocket** tout-en-un sur **Render.com** (protégé par `API_ACCESS_KEY`)
- **Frontend** : Application SPA **React + Vite** sur **Vercel.app**

---

## 1. Préparer la base PostgreSQL sur Supabase

1. Créez un projet sur [Supabase](https://supabase.com).
2. Ouvrez **Project Settings → Database → Connection string** et récupérez deux URLs :
   - **Transaction Pooler (port `6543`)** → `DATABASE_URL`  
     Ajoutez `?pgbouncer=true&connection_limit=1` à la fin :
     ```
     postgresql://postgres.<ref>:<motdepasse>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1
     ```
   - **Session Pooler / Direct (port `5432`)** → `DIRECT_URL` (utilisée uniquement par Prisma pour pousser le schéma) :
     ```
     postgresql://postgres.<ref>:<motdepasse>@aws-0-<region>.pooler.supabase.com:5432/postgres
     ```
3. Depuis votre machine locale (avec `.env` contenant `DATABASE_URL` et `DIRECT_URL`), poussez le schéma Prisma :
   ```bash
   npm ci
   npm run prisma:generate
   npm run prisma:push
   ```

> Sans `DATABASE_URL`, le backend bascule automatiquement sur un stockage JSON local de secours (utile en développement uniquement).

---

## 2. Déployer le backend sur Render.com

1. Poussez ce dépôt sur GitHub.
2. Sur [Render](https://render.com), cliquez sur **New → Blueprint** et sélectionnez le dépôt (Render lit `render.yaml`).
3. Renseignez les variables d’environnement demandées :
   - `DATABASE_URL` : URL pooler Supabase (port `6543`)
   - `DIRECT_URL` : URL directe Supabase (port `5432`)
   - `FRONTEND_ORIGIN` : temporairement vide, à compléter juste après l’étape Vercel
   - `API_ACCESS_KEY` : générée automatiquement par Render (notez-la pour déverrouiller le terminal)
   - `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` : optionnel, pour l’envoi d’alertes Telegram live
   - `PYTHON_QUANT_URL` : optionnel, laissez vide pour utiliser le moteur quantitatif Node.js intégré
4. Lancez le déploiement et vérifiez la santé du backend sur :
   ```
   https://<votre-service>.onrender.com/api/health
   ```

---

## 3. Déployer le frontend sur Vercel.app

1. Sur [Vercel](https://vercel.com), importez le même dépôt GitHub (`vercel.json` configure automatiquement Vite, les redirections SPA et les en-têtes de sécurité).
2. Configurez les variables d’environnement Vercel (ne mettez **jamais** de secrets serveur ici) :
   - `VITE_API_URL` = `https://<votre-service>.onrender.com`
   - `VITE_WS_URL` = `wss://<votre-service>.onrender.com/ws`
3. Déployez et copiez l’URL de production Vercel (ex. `https://apexflow.vercel.app`).

---

## 4. Finaliser la liaison CORS (Render ↔ Vercel)

1. Retournez sur **Render → Environment** du service `apexflow-backend`.
2. Définissez `FRONTEND_ORIGIN` avec l’URL exacte de Vercel (sans slash final), par exemple :
   ```
   https://apexflow.vercel.app
   ```
   *(Vous pouvez autoriser plusieurs domaines, comme des previews, en les séparant par des virgules.)*
3. Redémarrez le service Render.
4. Ouvrez votre URL Vercel : l’écran de déverrouillage vous demandera `API_ACCESS_KEY`. La clé reste uniquement en mémoire de session (jamais enregistrée dans le stockage du navigateur).

---

## 5. Microservice Python quantitatif (optionnel)

Par défaut, Render exécute le moteur Node.js tout-en-un (Order Flow, Carnet, Footprint, CVD, IPDA/ICT).  
Si vous souhaitez externaliser les calculs lourds dans `services/python-quant`, décommentez le second service dans `render.yaml` puis renseignez son URL publique dans `PYTHON_QUANT_URL` sur `apexflow-backend`.
