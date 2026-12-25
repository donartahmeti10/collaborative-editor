# Collaborative Editor

A React rich text editor where several people can work on the same document. The first version used Draft.js and a WebSocket relay. The current version replaces full-document messages with Yjs updates so edits made at the same time can be merged instead of overwriting each other.

![Two people working on the same document](docs/editor.png)

## Features

- Rich text formatting, headings, lists, quotes, code blocks and collaborative undo/redo
- Real-time edits, remote cursors and the names of people in a document
- Separate document rooms, selected using a document name or the URL
- Automatic reconnect and synchronization of edits made while a tab is temporarily disconnected
- Local persistence of the Yjs document state, including after restarting the server

The frontend is React and TipTap. The Node.js backend uses Hocuspocus to exchange Yjs updates over WebSocket. Document data is saved as binary updates on the server rather than recreating a Yjs document from HTML on every connection.

## Installation

Node.js 22.12+ or 24 is required. Run these commands in separate terminals:

```bash
cd backend
npm ci
npm start
```

```bash
cd frontend
npm ci
npm start
```

Open http://localhost:3000 in two tabs. The default document is `team-notes`. Open a different document name to start a separate document. Copy the document link to open the same room in another tab.

The backend saves documents under `backend/data` (gitignored). Use the `EDITOR_DATA_DIR` environment variable to choose another local folder.

## Tests

```bash
cd backend
npm test
cd ../frontend
npm run build
```

The backend tests cover concurrent updates, persistence, isolated documents and invalid document names. To run the browser integration test (keep ports 3000 and 3001 free):

```bash
cd frontend
npx playwright install chromium
npm test
```

The browser test opens independent sessions and checks shared formatting, late joins, document isolation, offline edits and restoration after restarting the server.

## Scope

This is a local portfolio application. The server is bound to loopback and only accepts the local frontend origin. Display names are not authenticated identities. Do not deploy it publicly or store sensitive documents without adding real authentication, document permissions, HTTPS/WSS, storage quotas and production monitoring. Offline edits are buffered in the current tab; closing that tab before reconnecting can lose unsynchronized edits.

The original implementation is available in the repository history and the [original repository](https://github.com/donarti10/collaborative-editor).
