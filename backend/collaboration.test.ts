import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';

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
