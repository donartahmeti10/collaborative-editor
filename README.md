# Collaborative Editor

React, TypeScript, Tailwind CSS, TipTap, Yjs, Node.js, PostgreSQL and Prisma.

- Sign in and create documents
- Share documents with Editor / Viewer access
- Real-time editing, cursors and formatting
- Autosave and version history

## Start

Node.js 22.12+

Backend:

```bash
cd backend
npm install
cp .env.example .env
npm run db:generate
npm run db:local
```

In another terminal:

```bash
cd backend
npm run db:migrate
npm start
```

Frontend:

```bash
cd frontend
npm install
npm start
```

Open http://localhost:3000. You can also start PostgreSQL with `docker compose up -d` instead of `npm run db:local`.

## Tests

```bash
cd backend
npm test
```

```bash
cd frontend
npm run test:unit
npx playwright install chromium
npm test
npm run build
```

Playwright uses a separate migrated PostgreSQL database named editor_test (`TEST_DATABASE_URL`). GitHub Actions runs all checks.
