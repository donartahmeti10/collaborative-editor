import { expect, test } from 'vitest';
import { normalizeDocumentName } from './utils';

test('normalizes document names', () => {
  expect(normalizeDocumentName(' Team Notes ')).toBe('team-notes');
  expect(normalizeDocumentName('Office2')).toBe('office2');
});

test('rejects invalid document names', () => {
  expect(normalizeDocumentName('../notes')).toBeNull();
  expect(normalizeDocumentName('a/b')).toBeNull();
  expect(normalizeDocumentName('')).toBeNull();
  expect(normalizeDocumentName('a'.repeat(65))).toBeNull();
});
