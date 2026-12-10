import { createHash } from 'node:crypto';
import type {
  AppendMemoryRevisionInput,
  CreateMemoryInput,
  MemoryRecord,
  MemoryRevision,
  MemorySource
} from './types.js';

const KEY = /^[a-z0-9][a-z0-9._/-]{1,119}$/;
const ZONE = /^[a-z][a-z0-9_-]{1,63}$/;
const TAG = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const TRUTH_STATUSES = new Set(['observed', 'stated', 'derived', 'uncertain', 'disputed']);
const SENSITIVITIES = new Set(['standard', 'personal', 'protected']);

export function normalizeMemoryContent(content: string): string {
  return String(content ?? '').replace(/\r\n/g, '\n').trim();
}

export function hashMemoryContent(content: string): string {
  return createHash('sha256').update(normalizeMemoryContent(content), 'utf8').digest('hex');
}

function validDate(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function assertSource(source: MemorySource): void {
  if (!source || typeof source !== 'object' || !source.kind?.trim() || !validDate(source.capturedAt)) {
    throw new Error('memory_source_invalid');
  }
}

function normalizeTags(tags: readonly string[] = []): readonly string[] {
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !TAG.test(tag))) {
    throw new Error('memory_tags_invalid');
  }
  return Object.freeze([...new Set(tags)].sort());
}

function freezeSource(source: MemorySource): MemorySource {
  assertSource(source);
  return Object.freeze({ ...source });
}

function revision(
  number: number,
  input: Pick<CreateMemoryInput, 'content' | 'summary' | 'truthStatus' | 'source'>,
  createdAt: string
): MemoryRevision {
  const content = normalizeMemoryContent(input.content);
  if (!content || content.length > 50_000 || !validDate(createdAt)
    || !TRUTH_STATUSES.has(input.truthStatus)) throw new Error('memory_revision_invalid');
  if (input.summary !== undefined && (!input.summary.trim() || input.summary.length > 1_000)) {
    throw new Error('memory_summary_invalid');
  }
  return Object.freeze({
    revision: number,
    content,
    ...(input.summary === undefined ? {} : { summary: input.summary.trim() }),
    truthStatus: input.truthStatus,
    source: freezeSource(input.source),
    createdAt,
    contentSha256: hashMemoryContent(content)
  });
}

export function createMemoryRecord(input: CreateMemoryInput): MemoryRecord {
  if (!input || typeof input !== 'object' || !input.id?.trim() || !KEY.test(input.key) || !ZONE.test(input.zone)) {
    throw new Error('memory_record_invalid');
  }
  if (input.sensitivity !== undefined && !SENSITIVITIES.has(input.sensitivity)) {
    throw new Error('memory_sensitivity_invalid');
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  const firstRevision = revision(1, input, createdAt);
  return Object.freeze({
    id: input.id,
    key: input.key,
    zone: input.zone,
    tags: normalizeTags(input.tags),
    sensitivity: input.sensitivity ?? 'standard',
    createdAt,
    updatedAt: createdAt,
    currentRevision: 1,
    revisions: Object.freeze([firstRevision])
  });
}

export function appendMemoryRevision(
  record: MemoryRecord,
  input: AppendMemoryRevisionInput
): MemoryRecord {
  if (!record || typeof record !== 'object' || record.revisions.length !== record.currentRevision) {
    throw new Error('memory_revision_sequence_invalid');
  }
  if (input.sensitivity !== undefined && !SENSITIVITIES.has(input.sensitivity)) {
    throw new Error('memory_sensitivity_invalid');
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  if (Date.parse(createdAt) < Date.parse(record.updatedAt)) throw new Error('memory_revision_time_invalid');
  const nextRevision = revision(record.currentRevision + 1, input, createdAt);
  return Object.freeze({
    ...record,
    tags: input.tags === undefined ? record.tags : normalizeTags(input.tags),
    sensitivity: input.sensitivity ?? record.sensitivity,
    updatedAt: createdAt,
    currentRevision: nextRevision.revision,
    revisions: Object.freeze([...record.revisions, nextRevision])
  });
}

