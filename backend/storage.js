import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const isValidDocument = (name) => (
  typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(name)
);

export const createStorage = (directory) => {
  const documentPath = (name) => {
    if (!isValidDocument(name)) throw new Error('Invalid document name');
    return path.join(directory, name + '.bin');
  };

  const load = async (name) => {
    try {
      return await readFile(documentPath(name));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  };

  const save = async (name, update) => {
    const file = documentPath(name);
    await mkdir(directory, { recursive: true });
    const temporaryFile = file + '.' + randomUUID() + '.tmp';
    await writeFile(temporaryFile, update, { mode: 0o600 });
    await rename(temporaryFile, file);
  };

  return { load, save };
};
