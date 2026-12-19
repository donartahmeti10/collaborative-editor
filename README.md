# Collaborative rich-text editor

A local portfolio demo written in React and Draft.js. Two tabs can share formatting and text updates through a small WebSocket relay. The relay uses full document updates rather than a CRDT: near-simultaneous edits can overwrite one another, and no document history is persisted.

## Run the demo

Use Node.js 22 or 24. Start both commands in separate terminals:

```sh
cd backend && npm ci && npm start
```

```sh
cd frontend && npm ci --legacy-peer-deps && npm start
```

Open http://localhost:3000 in two browser tabs. Write in one tab and confirm the content and author appear in the other.

This demo binds the WebSocket server to loopback. It has no accounts or authorization, so don't serve it from a public host or use sensitive text. No content is written to disk.

Source snapshot adapted from [the original repository](https://github.com/donarti10/collaborative-editor). Source manifests retain their original MIT license metadata; no new ownership claim is made.
