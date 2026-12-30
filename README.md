# CampusFind — Smart Campus Lost & Found System

A full-stack campus Lost & Found web application built with **React**, **TypeScript**, **Tailwind CSS**, and **Express**. Includes student registration and login, Lost/Found reporting with validated image uploads, live search and filters, rule-based smart matching, two-way live chatbox, ownership verification claims, and an Admin Dashboard.

## Environment Variables

Copy `.env.example` to `.env` (or configure secrets in your hosting provider):

- `PORT` — Server port (default: `3000`).
- `NODE_ENV` — Set to `production` when deployed.
- `MONGODB_URI` — MongoDB Atlas connection string (`mongodb+srv://...`). Never commit credentials into source files; set this in **Settings → Secrets** or your hosting provider's environment variables. If omitted, the server falls back to local `data/campusfind.json`.
- `MONGODB_DB_NAME` — Optional MongoDB database name (default: `campusfind`).
- `ADMIN_PASSCODE` — Optional password for the Admin Dashboard. If omitted, the first visit to the **Admin** tab shows a one-time setup form to claim the admin password.

## Build & Run Locally

```bash
npm install
npm run build
NODE_ENV=production npm start
```

The app starts on `http://localhost:3000` with a health endpoint at `/api/health` (verifies database connectivity when `MONGODB_URI` is set).

## Deployment Options

### 1. MongoDB Atlas Setup
1. In MongoDB Atlas, create or select your cluster and database user.
2. Under **Network Access**, allow your hosting provider's outbound IP addresses (or `0.0.0.0/0` only when required by serverless platforms with dynamic IPs).
3. Copy your `mongodb+srv://` connection string into your host's `MONGODB_URI` secret (never hardcode it in code). If a password is ever shared or exposed, rotate it immediately in **Database Access**.

### 2. Vercel
1. Push this repository to GitHub and import it in **Vercel** (the included `vercel.json` builds only the frontend into `dist/` and routes `/api/*` and `/uploads/*` to the pre-bundled `api/index.js` serverless function).
2. In **Vercel Project Settings → Environment Variables**, add:
   - `MONGODB_URI` (required on Vercel for persistent data and photos)
   - `MONGODB_DB_NAME` (`campusfind`)
   - `ADMIN_PASSCODE` (optional; if omitted, claim the admin password on first visit)
3. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` so Vercel's dynamic serverless IPs can connect.
4. Click **Redeploy**.

### 3. Docker / Google Cloud Run
```bash
docker build -t campusfind .
docker run -p 3000:3000 \
  -e MONGODB_URI="your-mongodb-uri" \
  -e MONGODB_DB_NAME="campusfind" \
  -e ADMIN_PASSCODE="your-strong-password" \
  campusfind
```
When `MONGODB_URI` is configured, both records and uploaded item photos are stored inside MongoDB, so no persistent disk volumes are required. (If running without MongoDB, mount persistent volumes for `/app/data` and `/app/uploads`.)

### 4. Render
Push this repository to GitHub and create a new **Blueprint** service using `render.yaml`. Set `MONGODB_URI` and `ADMIN_PASSCODE` in the Render Environment tab.

### 5. Railway / Heroku
Push this repository and deploy directly; the included `Procfile` runs `dist/server.mjs` after `npm run build`. Set `MONGODB_URI`, `MONGODB_DB_NAME`, and `ADMIN_PASSCODE` in your service variables.

## Data Storage
- Application records (`students`, `items`, `messages`, `claims`, `sessions`, `settings`) are stored in MongoDB when `MONGODB_URI` is set (indexes are created automatically on connect), starting completely empty until users register and report items.
- Uploaded item images are validated (JPEG, PNG, WebP, max 4 MB) and stored as binary documents in MongoDB (`uploads` collection) when connected, so photos survive container restarts.
- When `MONGODB_URI` is not set, CampusFind falls back cleanly to local `data/campusfind.json` and `uploads/`.
