import test from 'node:test';
import assert from 'node:assert/strict';
import { appendMemoryRevision, createMemoryRecord, currentMemoryRevision } from '../src/index.js';

const source = { kind: 'user_note', capturedAt: '2026-01-01T10:00:00.000Z', reference: 'note:example' } as const;

test('memory revisions are append-only and preserve provenance', () => {
  const original = createMemoryRecord({
    id: 'mem-1', key: 'preferences/format', zone: 'profile', content: 'Prefers concise summaries.',
    truthStatus: 'stated', source, tags: ['format'], createdAt: '2026-01-01T10:00:00.000Z'
  });
  const updated = appendMemoryRevision(original, {
    content: 'Prefers concise summaries with links to sources.', truthStatus: 'stated',
    source: { ...source, capturedAt: '2026-01-02T10:00:00.000Z', reference: 'note:update' },
    createdAt: '2026-01-02T10:00:00.000Z'
  });

  assert.equal(original.currentRevision, 1);
  assert.equal(original.revisions.length, 1);
  assert.equal(updated.currentRevision, 2);
  assert.equal(updated.revisions.length, 2);
  assert.equal(currentMemoryRevision(updated).source.reference, 'note:update');
  assert.notEqual(updated.revisions[0].contentSha256, updated.revisions[1].contentSha256);
});

test('memory revisions can preserve a disputed claim without erasing it', () => {
  const record = createMemoryRecord({
    id: 'mem-2', key: 'claims/review', zone: 'knowledge', content: 'A claim awaiting resolution.',
    truthStatus: 'disputed', source, createdAt: '2026-01-01T10:00:00.000Z'
  });
  assert.equal(currentMemoryRevision(record).truthStatus, 'disputed');
});

