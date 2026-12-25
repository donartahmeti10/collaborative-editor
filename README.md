# Collaborative Editor

Rich text editor with React, TypeScript, Tailwind CSS, TipTap, Yjs and WebSocket.

- Edit documents at the same time
- Live cursors and users
- Text formatting and undo / redo
- Separate documents and autosave
- Reconnect and sync changes

## Start

Node.js 22.12+

Backend:

```bash
cd backend
npm install
npm start
```

Frontend:

```bash
cd frontend
npm install
npm start
```

Open http://localhost:3000 in two tabs. Use the same document name to edit together.

Server: 127.0.0.1:3001. Documents are stored in backend/data.

## Tests

```bash
cd backend
npm run typecheck
npm test
```

```bash
cd frontend
npm run test:unit
npx playwright install chromium
npm test
npm run build
```
