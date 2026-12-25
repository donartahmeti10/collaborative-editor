import { Server } from '@hocuspocus/server';
import * as Y from 'yjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStorage, isValidDocument } from './storage.js';

const allowedOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const dataDirectory = process.env.EDITOR_DATA_DIR ||
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const storage = createStorage(dataDirectory);

const server = new Server({
  port: 3001,
  address: '127.0.0.1',
  quiet: true,
  debounce: 500,
  maxDebounce: 2000,
  websocketOptions: { maxPayload: 1024 * 1024 },
  async onConnect({ documentName, requestHeaders }) {
    // This is a local demo, not a public document hosting service.
    if (!allowedOrigins.includes(requestHeaders.get('origin')) ||
      !isValidDocument(documentName)) {
      throw new Error('Connection not allowed');
    }
  },
  async onLoadDocument({ documentName }) {
    const data = await storage.load(documentName);
    if (data) return new Uint8Array(data);
  },
  async onStoreDocument({ documentName, document }) {
    await storage.save(documentName, Y.encodeStateAsUpdate(document));
  },
});

await server.listen();
console.log('Collaborative editor listening on ws://127.0.0.1:3001');
