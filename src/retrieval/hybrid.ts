import { currentMemoryRevision, type MemoryRecord } from '../memory/types.js';
import {
  assertEmbedding,
  assertEmbeddingVector,
  type EmbeddingInput,
  type EmbeddingVector
} from '../providers/embeddings.js';
import { cosineSimilarity } from './cosine.js';

export type RetrievalCandidate = Readonly<{
  memory: MemoryRecord;
  embedding?: EmbeddingInput;
}>;

export type RetrievalResult = Readonly<{
  memory: MemoryRecord;
  score: number;
  semanticScore: number;
  lexicalScore: number;
}>;

export type HybridRetrievalOptions = Readonly<{
  semanticWeight?: number;
  lexicalWeight?: number;
  limit?: number;
  minimumScore?: number;
  zones?: readonly string[];
  tags?: readonly string[];
}>;

const wordSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('und', { granularity: 'word' })
  : undefined;

function normalizeToken(token: string): string {
  return /^[\p{Script=Latin}\p{M}\p{N}]+$/u.test(token)
    ? token.normalize('NFKD').replace(/\p{M}+/gu, '')
    : token;
}

function tokens(value: string): Set<string> {
  const normalized = value.toLowerCase().normalize('NFKC');
  if (wordSegmenter) {
    const result = new Set<string>();
    for (const segment of wordSegmenter.segment(normalized)) {
      if (segment.isWordLike) result.add(normalizeToken(segment.segment));
    }
    return result;
  }
  return new Set((normalized.match(/[\p{L}\p{N}]+/gu) ?? []).map(normalizeToken));
}

function isEmbeddingVector(embedding: EmbeddingInput): embedding is EmbeddingVector {
  return !Array.isArray(embedding);
}

function embeddingValues(embedding: EmbeddingInput): readonly number[] {
  return isEmbeddingVector(embedding) ? embedding.values : embedding;
}

function assertEmbeddingInput(embedding: EmbeddingInput): void {
  if (isEmbeddingVector(embedding)) assertEmbeddingVector(embedding);
  else assertEmbedding(embedding);
}

function embeddingsAreCompatible(left: EmbeddingInput, right: EmbeddingInput): boolean {
  const leftStructured = isEmbeddingVector(left);
  const rightStructured = isEmbeddingVector(right);
  if (leftStructured && rightStructured) {
    return left.space === right.space
      && left.model === right.model
      && left.dimensions === right.dimensions;
  }
  if (!leftStructured && !rightStructured) {
    return left.length === right.length;
  }
  return false;
}

function candidateEmbeddingIsUsable(embedding: EmbeddingInput): boolean {
  try {
    assertEmbeddingInput(embedding);
    return true;
  } catch {
    return false;
  }
}

export function lexicalSimilarity(query: string, document: string): number {
  const left = tokens(query);
  const right = tokens(document);
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  return (2 * intersection) / (left.size + right.size);
}

export function hybridRetrieve(
  query: Readonly<{ text: string; embedding?: EmbeddingInput }>,
  candidates: readonly RetrievalCandidate[],
  options: HybridRetrievalOptions = {}
): readonly RetrievalResult[] {
  const semanticWeight = options.semanticWeight ?? 0.7;
  const lexicalWeight = options.lexicalWeight ?? 0.3;
  const limit = options.limit ?? 8;
  const minimumScore = options.minimumScore ?? 0;
  if (!Number.isFinite(semanticWeight) || !Number.isFinite(lexicalWeight)
    || semanticWeight < 0 || lexicalWeight < 0 || semanticWeight + lexicalWeight <= 0) {
    throw new Error('retrieval_weights_invalid');
  }
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('retrieval_limit_invalid');
  if (!Number.isFinite(minimumScore) || minimumScore < 0 || minimumScore > 1) {
    throw new Error('retrieval_minimum_score_invalid');
  }
  if (query.embedding) assertEmbeddingInput(query.embedding);
  const zoneSet = options.zones ? new Set(options.zones) : undefined;
  const tagSet = options.tags ? new Set(options.tags) : undefined;
  const results: RetrievalResult[] = [];

  for (const candidate of candidates) {
    if (zoneSet && !zoneSet.has(candidate.memory.zone)) continue;
    if (tagSet && !candidate.memory.tags.some(tag => tagSet.has(tag))) continue;
    const revision = currentMemoryRevision(candidate.memory);
    const lexicalScore = lexicalSimilarity(query.text, `${revision.summary ?? ''} ${revision.content}`);
    const semanticAvailable = semanticWeight > 0
      && query.embedding !== undefined
      && candidate.embedding !== undefined
      && candidateEmbeddingIsUsable(candidate.embedding)
      && embeddingsAreCompatible(query.embedding, candidate.embedding);
    const semanticScore = semanticAvailable
      ? Math.max(0, cosineSimilarity(
        embeddingValues(query.embedding!),
        embeddingValues(candidate.embedding!)
      ))
      : 0;
    const activeLexicalWeight = lexicalWeight > 0 ? lexicalWeight : 0;
    const activeSemanticWeight = semanticAvailable ? semanticWeight : 0;
    const activeWeight = activeLexicalWeight + activeSemanticWeight;
    const score = activeWeight > 0
      ? ((semanticScore * activeSemanticWeight) + (lexicalScore * activeLexicalWeight)) / activeWeight
      : 0;
    if (score >= minimumScore) {
      results.push(Object.freeze({ memory: candidate.memory, score, semanticScore, lexicalScore }));
    }
  }

  return Object.freeze(results
    .sort((left, right) => right.score - left.score || left.memory.key.localeCompare(right.memory.key))
    .slice(0, limit));
}
