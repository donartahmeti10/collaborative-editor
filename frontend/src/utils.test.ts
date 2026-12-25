import { expect, test } from 'vitest';
import { normalizeDocumentName } from './utils';

test('normalizes document names', () => {
  expect(normalizeDocumentName(' Team Notes ')).toBe('Team Notes');
  expect(normalizeDocumentName('Office2')).toBe('Office2');
});

test('rejects invalid document names', () => {
  expect(normalizeDocumentName('')).toBeNull();
  expect(normalizeDocumentName('a'.repeat(65))).toBeNull();
});
