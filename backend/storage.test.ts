import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as Y from 'yjs';
import { createStorage, isValidDocument } from './storage.ts';

test('document names cannot point outside the data directory', () => {
  assert.equal(isValidDocument('team-notes'), true);
  for (const name of ['', '../notes', 'a/b', 'hello world', 'x'.repeat(65)]) {
    assert.equal(isValidDocument(name), false);
  }
});

test('documents can be restored separately from stored Yjs updates', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'editor-test-'));
  const storage = createStorage(directory);
  const a = new Y.Doc();
  const restored = new Y.Doc();
  try {
    assert.equal(await storage.load('missing'), null);
    a.getText('content').insert(0, 'Team notes');
    await storage.save('first', Y.encodeStateAsUpdate(a));
    await storage.save('second', new Uint8Array([0, 0]));
    const update = await storage.load('first');
    assert.ok(update);
    Y.applyUpdate(restored, update);
    assert.equal(restored.getText('content').toString(), 'Team notes');
    assert.deepEqual(await storage.load('second'), Buffer.from([0, 0]));
    await assert.rejects(storage.load('../outside'), /Invalid document name/);
  } finally {
    a.destroy();
    restored.destroy();
    await rm(directory, { recursive: true, force: true });
  }
});

test('concurrent changes merge rather than replace a document', () => {
  const a = new Y.Doc();
  const b = new Y.Doc();
  try {
    a.getText('content').insert(0, 'Base');
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    a.getText('content').insert(4, ' A');
    b.getText('content').insert(4, ' B');
    const aUpdate = Y.encodeStateAsUpdate(a);
    const bUpdate = Y.encodeStateAsUpdate(b);
    Y.applyUpdate(a, bUpdate);
    Y.applyUpdate(b, aUpdate);
    const text = a.getText('content').toString();
    assert.equal(text, b.getText('content').toString());
    assert.ok(text.includes(' A') && text.includes(' B'));
  } finally {
    a.destroy();
    b.destroy();
  }
});
