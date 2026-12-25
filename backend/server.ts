import { Server } from '@hocuspocus/server';
import * as Y from 'yjs';
import { prisma } from './database.ts';
import { createApi, origins } from './api.ts';
import { getSession, getMember } from './auth.ts';

type Context = { userId: string; sessionId: string };

const server = new Server<Context>({
  port: 3001,
  address: '127.0.0.1',
  quiet: true,
  debounce: 500,
  maxDebounce: 2000,
  websocketOptions: { maxPayload: 1024 * 1024 },
  async onConnect({ requestHeaders }) {
    if (!origins.includes(requestHeaders.get('origin') || '')) throw new Error('Connection not allowed');
  },
  async onAuthenticate({ token, documentName, connectionConfig }) {
    const session = await getSession(token);
    if (!session) throw new Error('Sign in first');
    const member = await getMember(documentName, session.user.id);
    if (!member) throw new Error('Access denied');
    connectionConfig.readOnly = member.role === 'VIEWER';
    return { userId: session.user.id, sessionId: session.id };
  },
  async beforeHandleMessage({ context, documentName, connection }) {
    const session = await prisma.session.findUnique({ where: { id: context.sessionId } });
    const member = await getMember(documentName, context.userId);
    if (!session || session.expiresAt <= new Date() || !member) throw new Error('Access denied');
    connection.readOnly = member.role === 'VIEWER';
  },
  async onLoadDocument({ documentName }) {
    const document = await prisma.document.findUnique({ where: { id: documentName } });
    if (!document) throw new Error('Document not found');
    if (document.state) return new Uint8Array(document.state);
  },
  async onStoreDocument({ documentName, document }) {
    const state = Uint8Array.from(Y.encodeStateAsUpdate(document));
    await prisma.$transaction(async (db) => {
      const current = await db.document.findUnique({ where: { id: documentName }, select: { state: true } });
      if (current?.state && Buffer.from(current.state).equals(Buffer.from(state))) return;
      await db.document.update({ where: { id: documentName }, data: { state } });
      await db.revision.create({ data: { documentId: documentName, state } });
    });
  },
});

await prisma.$connect();
await server.listen();
const api = createApi((id, userId, sessionId) => {
  const document = server.hocuspocus.documents.get(id);
  document?.getConnections().forEach((connection) => {
    if (connection.context.userId !== userId) return;
    if (sessionId && connection.context.sessionId !== sessionId) return;
    connection.readOnly = true;
    connection.webSocket.close(4205, 'Access changed');
  });
}).listen(3002, '127.0.0.1');

console.log('Collaborative editor listening on ws://127.0.0.1:3001');
console.log('API listening on http://127.0.0.1:3002');

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  api.close();
  await server.destroy();
  await prisma.$disconnect();
};

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
