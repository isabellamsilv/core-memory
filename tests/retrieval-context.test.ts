import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleContext,
  createMemoryRecord,
  hybridRetrieve,
  lexicalSimilarity,
  type EmbeddingVector
} from '../src/index.js';

const source = { kind: 'document', capturedAt: '2026-01-01T00:00:00.000Z' } as const;
const memory = (id: string, key: string, content: string) => createMemoryRecord({
  id, key, zone: 'knowledge', content, truthStatus: 'stated', source,
  createdAt: '2026-01-01T00:00:00.000Z'
});

const vector = (
  values: readonly number[],
  space = 'test-space-v1',
  model = 'test-model-v1'
): EmbeddingVector => ({ values, space, model, dimensions: values.length });

test('hybrid retrieval combines semantic and lexical evidence deterministically', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap', embedding: [1, 0] },
    [
      { memory: memory('1', 'projects/roadmap', 'The project roadmap covers the next release.'), embedding: [0.9, 0.1] },
      { memory: memory('2', 'notes/meal', 'A note about dinner.'), embedding: [0, 1] }
    ]
  );
  assert.equal(results[0].memory.key, 'projects/roadmap');
  assert.ok(results[0].score > results[1].score);
});

test('hybrid retrieval falls back to lexical evidence for mixed vector dimensions', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap', embedding: [1, 0] },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap'), embedding: [1, 0, 0] }],
    { minimumScore: 0.8 }
  );
  assert.equal(results.length, 1);
  assert.equal(results[0]!.semanticScore, 0);
  assert.equal(results[0]!.lexicalScore, 1);
  assert.equal(results[0]!.score, 1);
});

test('hybrid retrieval renormalises a lexical-only query over available evidence', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap' },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap') }],
    { minimumScore: 0.8 }
  );
  assert.equal(results.length, 1);
  assert.equal(results[0]!.score, 1);
});

test('hybrid retrieval renormalises a candidate that is not embedded yet', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap', embedding: vector([1, 0]) },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap') }]
  );
  assert.equal(results[0]!.semanticScore, 0);
  assert.equal(results[0]!.score, 1);
});

test('hybrid retrieval compares structured embeddings only inside the same space and model', () => {
  const candidates = [
    { memory: memory('1', 'same-space', 'project roadmap'), embedding: vector([1, 0]) },
    { memory: memory('2', 'other-space', 'project roadmap'), embedding: vector([1, 0], 'test-space-v2') },
    { memory: memory('3', 'other-model', 'project roadmap'), embedding: vector([1, 0], 'test-space-v1', 'test-model-v2') }
  ];
  const results = hybridRetrieve({ text: 'project roadmap', embedding: vector([1, 0]) }, candidates);
  assert.equal(results.find(result => result.memory.key === 'same-space')!.semanticScore, 1);
  assert.equal(results.find(result => result.memory.key === 'other-space')!.semanticScore, 0);
  assert.equal(results.find(result => result.memory.key === 'other-model')!.semanticScore, 0);
});

test('hybrid retrieval keeps the configured weights when both signals are available', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap', embedding: vector([1, 0]) },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap'), embedding: vector([0, 1]) }]
  );
  assert.equal(results[0]!.lexicalScore, 1);
  assert.equal(results[0]!.semanticScore, 0);
  assert.ok(Math.abs(results[0]!.score - 0.3) < Number.EPSILON);
});

test('hybrid retrieval treats a malformed candidate embedding as lexical-only', () => {
  const malformed = {
    values: [1, 0],
    space: 'test-space-v1',
    model: 'test-model-v1',
    dimensions: 3
  } as const;
  const results = hybridRetrieve(
    { text: 'project roadmap', embedding: vector([1, 0]) },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap'), embedding: malformed }]
  );
  assert.equal(results[0]!.semanticScore, 0);
  assert.equal(results[0]!.score, 1);
});

test('hybrid retrieval rejects a malformed query embedding', () => {
  const malformed = {
    values: [1, 0],
    space: 'test-space-v1',
    model: 'test-model-v1',
    dimensions: 3
  } as const;
  assert.throws(() => hybridRetrieve(
    { text: 'project roadmap', embedding: malformed },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap') }]
  ), /embedding_invalid/);
});

test('hybrid retrieval returns a finite zero when no weighted signal is available', () => {
  const results = hybridRetrieve(
    { text: 'project roadmap' },
    [{ memory: memory('1', 'projects/roadmap', 'project roadmap') }],
    { semanticWeight: 1, lexicalWeight: 0 }
  );
  assert.equal(results[0]!.score, 0);
  assert.ok(Number.isFinite(results[0]!.score));
});

test('lexical retrieval keeps Greek, Cyrillic and continuous CJK text', () => {
  assert.equal(lexicalSimilarity('μνήμη σύστημα', 'σύστημα μνήμη'), 1);
  assert.equal(lexicalSimilarity('память система', 'система память'), 1);
  assert.ok(lexicalSimilarity('記憶', 'これは記憶です') > 0);
});

test('lexical retrieval preserves Latin diacritic folding', () => {
  assert.equal(lexicalSimilarity('memoria persistente', 'memória persistente'), 1);
});

test('hybrid retrieval rejects invalid runtime options', () => {
  const candidates = [{ memory: memory('1', 'projects/roadmap', 'A project roadmap.'), embedding: [1, 0] }];
  assert.throws(() => hybridRetrieve({ text: 'roadmap', embedding: [1, 0] }, candidates, {
    semanticWeight: Number.NaN
  }), /retrieval_weights_invalid/);
  assert.throws(() => hybridRetrieve({ text: 'roadmap' }, candidates, { limit: -1 }), /retrieval_limit_invalid/);
});

test('context assembly preserves required blocks whole and skips optional overflow', () => {
  const context = assembleContext([
    { key: 'identity', content: 'IDENTITY', required: true, ordinal: 1 },
    { key: 'high', content: 'HIGH PRIORITY', priority: 10 },
    { key: 'low', content: 'LOW PRIORITY CONTENT THAT DOES NOT FIT', priority: 1 }
  ], { maxChars: 24, separator: '\n' });

  assert.equal(context.text, 'IDENTITY\nHIGH PRIORITY');
  assert.deepEqual(context.includedKeys, ['identity', 'high']);
  assert.deepEqual(context.excludedKeys, ['low']);
});

test('context assembly fails closed when protected content exceeds the budget', () => {
  assert.throws(() => assembleContext([
    { key: 'required', content: 'This required block is too large.', required: true }
  ], { maxChars: 10 }), /context_required_blocks_exceed_budget/);
});
