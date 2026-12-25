import { randomBytes, createHash } from 'node:crypto';
import { prisma } from './database.ts';

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export const createSession = async (userId: string) => {
  const token = randomBytes(32).toString('base64url');
  await prisma.session.create({
    data: {
      userId,
      tokenHash: tokenHash(token),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });
  return token;
};

export const getSession = async (token: unknown) => {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  return session && session.expiresAt > new Date() ? session : null;
};

export const getMember = (documentId: string, userId: string) => prisma.documentMember.findUnique({
  where: { documentId_userId: { documentId, userId } },
});
