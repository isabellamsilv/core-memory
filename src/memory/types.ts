export type MemoryTruthStatus = 'observed' | 'stated' | 'derived' | 'uncertain' | 'disputed';

export type MemorySensitivity = 'standard' | 'personal' | 'protected';

export type MemorySource = Readonly<{
  kind: string;
  capturedAt: string;
  reference?: string;
  title?: string;
  evidence?: string;
}>;

export type MemoryRevision = Readonly<{
  revision: number;
  content: string;
  summary?: string;
  truthStatus: MemoryTruthStatus;
  source: MemorySource;
  createdAt: string;
  contentSha256: string;
}>;

export type MemoryRecord = Readonly<{
  id: string;
  key: string;
  zone: string;
  tags: readonly string[];
  sensitivity: MemorySensitivity;
  createdAt: string;
  updatedAt: string;
  currentRevision: number;
  revisions: readonly MemoryRevision[];
}>;

export type CreateMemoryInput = Readonly<{
  id: string;
  key: string;
  zone: string;
  content: string;
  summary?: string;
  tags?: readonly string[];
  sensitivity?: MemorySensitivity;
  truthStatus: MemoryTruthStatus;
  source: MemorySource;
  createdAt?: string;
}>;

export type AppendMemoryRevisionInput = Readonly<{
  content: string;
  summary?: string;
  truthStatus: MemoryTruthStatus;
  source: MemorySource;
  createdAt?: string;
  tags?: readonly string[];
  sensitivity?: MemorySensitivity;
}>;

export function currentMemoryRevision(record: MemoryRecord): MemoryRevision {
  const revision = record.revisions.find(candidate => candidate.revision === record.currentRevision);
  if (!revision) throw new Error('memory_current_revision_missing');
  return revision;
}

