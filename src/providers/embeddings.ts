export type EmbeddingPurpose = 'document' | 'query';

export type EmbeddingVector = Readonly<{
  values: readonly number[];
  space: string;
  model: string;
  dimensions: number;
}>;

export type EmbeddingInput = readonly number[] | EmbeddingVector;

export interface EmbeddingProvider {
  readonly id: string;
  readonly dimensions: number;
  readonly space?: string;
  readonly model?: string;
  embed(input: string, purpose: EmbeddingPurpose): Promise<readonly number[]>;
}

export function assertEmbedding(vector: readonly number[], dimensions?: number): void {
  if (!Array.isArray(vector) || vector.length === 0
    || (dimensions !== undefined && vector.length !== dimensions)
    || vector.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error('embedding_invalid');
  }
}

export function assertEmbeddingVector(embedding: EmbeddingVector): void {
  if (!embedding || typeof embedding !== 'object'
    || typeof embedding.space !== 'string' || embedding.space.trim().length === 0
    || typeof embedding.model !== 'string' || embedding.model.trim().length === 0
    || !Number.isSafeInteger(embedding.dimensions) || embedding.dimensions < 1) {
    throw new Error('embedding_invalid');
  }
  assertEmbedding(embedding.values, embedding.dimensions);
}
