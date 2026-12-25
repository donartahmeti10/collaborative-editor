import express from 'express';
import type { Request } from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import * as Y from 'yjs';
import { prisma } from './database.ts';
import { createSession, getSession, getMember } from './auth.ts';
import { hashPassword, verifyPassword } from './password.ts';

export const origins = ['http://127.0.0.1:3000', 'http://localhost:3000'];

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const emailSchema = z.email().transform((value) => value.trim().toLowerCase());
const credentials = z.object({ email: emailSchema, password: z.string().min(10).max(128) });
const registerSchema = credentials.extend({ name: z.string().trim().min(2).max(48) });

const sessionFor = async (request: Request) => {
  const token = request.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  const session = await getSession(token);
  if (!session) throw new ApiError(401, 'Sign in first');
  return session;
};

const memberFor = async (request: Request, id: string, owner = false) => {
  const session = await sessionFor(request);
  const member = await getMember(id, session.user.id);
  if (!member || (owner && member.role !== 'OWNER')) throw new ApiError(403, 'Access denied');
  return member;
};

const plainText = (node: Y.XmlElement | Y.XmlText): string => {
  if (node instanceof Y.XmlText) {
    return node.toDelta().map((entry: { insert?: unknown }) =>
      typeof entry.insert === 'string' ? entry.insert : '').join('');
  }
  return node.toArray().map((child) =>
    child instanceof Y.XmlElement || child instanceof Y.XmlText ? plainText(child) : '').join('');
};

export const createApi = (closeConnections: (documentId: string, userId: string, sessionId?: string) => void) => {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && !origins.includes(origin)) return res.status(403).json({ message: 'Access denied' });
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '32kb' }));

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60 });

  app.post('/api/register', authLimiter, async (req, res) => {
    const { name, email, password } = registerSchema.parse(req.body);
    const user = await prisma.user.create({
      data: { name, email, passwordHash: await hashPassword(password) },
      select: { id: true, name: true, email: true },
    });
    res.status(201).json({ user, token: await createSession(user.id) });
  });

  app.post('/api/login', authLimiter, async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const account = await prisma.user.findUnique({ where: { email } });
    if (!account || !await verifyPassword(password, account.passwordHash)) {
      throw new ApiError(401, 'Invalid email or password');
    }
    const { id, name } = account;
    res.json({ user: { id, name, email }, token: await createSession(id) });
  });

  app.get('/api/me', async (req, res) => {
    res.json((await sessionFor(req)).user);
  });

  app.post('/api/logout', async (req, res) => {
    const session = await sessionFor(req);
    await prisma.session.delete({ where: { id: session.id } });
    const memberships = await prisma.documentMember.findMany({
      where: { userId: session.user.id },
      select: { documentId: true },
    });
    memberships.forEach(({ documentId }) => closeConnections(documentId, session.user.id, session.id));
    res.sendStatus(204);
  });

  app.get('/api/documents', async (req, res) => {
    const session = await sessionFor(req);
    const members = await prisma.documentMember.findMany({
      where: { userId: session.user.id },
      include: { document: { select: { id: true, title: true, updatedAt: true } } },
      orderBy: { document: { updatedAt: 'desc' } },
    });
    res.json(members.map(({ document, role }) => ({ ...document, role })));
  });

  app.post('/api/documents', async (req, res) => {
    const session = await sessionFor(req);
    const { title } = z.object({ title: z.string().trim().min(1).max(64) }).parse(req.body);
    const document = await prisma.document.create({
      data: { title, members: { create: { userId: session.user.id, role: 'OWNER' } } },
      select: { id: true, title: true, updatedAt: true },
    });
    res.status(201).json({ ...document, role: 'OWNER' });
  });

  app.get('/api/documents/:id/members', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await memberFor(req, id, true);
    const members = await prisma.documentMember.findMany({
      where: { documentId: id },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    res.json(members.map(({ user, role }) => ({ ...user, role })));
  });

  app.post('/api/documents/:id/members', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const owner = await memberFor(req, id, true);
    const { email, role } = z.object({ email: emailSchema, role: z.enum(['EDITOR', 'VIEWER']) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new ApiError(404, 'User not found');
    if (user.id === owner.userId) throw new ApiError(400, 'Owner role cannot be changed');
    const existing = await getMember(id, user.id);
    await prisma.documentMember.upsert({
      where: { documentId_userId: { documentId: id, userId: user.id } },
      create: { documentId: id, userId: user.id, role },
      update: { role },
    });
    if (existing && existing.role !== role) closeConnections(id, user.id);
    res.sendStatus(204);
  });

  app.delete('/api/documents/:id/members/:userId', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const userId = z.uuid().parse(req.params.userId);
    const owner = await memberFor(req, id, true);
    if (userId === owner.userId) throw new ApiError(400, 'Owner cannot be removed');
    await prisma.documentMember.deleteMany({ where: { documentId: id, userId } });
    closeConnections(id, userId);
    res.sendStatus(204);
  });

  app.get('/api/documents/:id/history', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await memberFor(req, id);
    res.json(await prisma.revision.findMany({
      where: { documentId: id },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }));
  });

  app.get('/api/documents/:id/history/:revisionId', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const revisionId = z.uuid().parse(req.params.revisionId);
    await memberFor(req, id);
    const revision = await prisma.revision.findFirst({ where: { id: revisionId, documentId: id } });
    if (!revision) throw new ApiError(404, 'Version not found');
    const document = new Y.Doc();
    try {
      Y.applyUpdate(document, revision.state);
      const text = document.getXmlFragment('default').toArray().map((node) => {
        if (node instanceof Y.XmlElement || node instanceof Y.XmlText) return plainText(node);
        return '';
      }).join('\n');
      res.json({ id: revisionId, createdAt: revision.createdAt, text });
    } finally {
      document.destroy();
    }
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ApiError) return res.status(error.status).json({ message: error.message });
    if (error instanceof z.ZodError) return res.status(400).json({ message: 'Check the entered values' });
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return res.status(409).json({ message: 'Email already registered' });
    }
    res.status(500).json({ message: 'Something went wrong' });
  });

  return app;
};
