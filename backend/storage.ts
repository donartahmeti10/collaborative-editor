import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const isValidDocument = (name: unknown): name is string => (
  typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(name)
);

export const createStorage = (directory: string) => {
  const documentPath = (name: string) => {
    if (!isValidDocument(name)) throw new Error('Invalid document name');
    return path.join(directory, name + '.bin');
  };

  const load = async (name: string) => {
    try {
      return await readFile(documentPath(name));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
      throw error;
    }
  };

  const save = async (name: string, update: Uint8Array) => {
    const file = documentPath(name);
    await mkdir(directory, { recursive: true });
    const temporaryFile = file + '.' + randomUUID() + '.tmp';
    await writeFile(temporaryFile, update, { mode: 0o600 });
    await rename(temporaryFile, file);
  };

  return { load, save };
};
