import { createHash } from 'node:crypto';
import type { PresenceManifest, PresenceSection } from './types.js';

export type PresenceSectionDescriptor = Pick<
  PresenceSection,
  'key' | 'revision' | 'contentSha256' | 'loadPolicy' | 'ordinal'
>;

export function normalizePresenceContent(content: string): string {
  return String(content ?? '').replace(/\r\n/g, '\n').trim();
}

export function hashPresenceContent(content: string): string {
  return createHash('sha256').update(normalizePresenceContent(content), 'utf8').digest('hex');
}

export function hashPresenceManifest(
  manifest: Omit<PresenceManifest, 'manifestSha256'>,
  sections: readonly PresenceSectionDescriptor[]
): string {
  const canonical = JSON.stringify({
    bundleId: manifest.bundleId,
    version: manifest.version,
    effectiveAt: manifest.effectiveAt,
    requiredKeys: [...manifest.requiredKeys],
    source: {
      kind: manifest.source.kind,
      reference: manifest.source.reference ?? null,
      lastEditedAt: manifest.source.lastEditedAt ?? null,
      sha256: manifest.source.sha256
    },
    sections: [...sections]
      .sort((left, right) => left.ordinal - right.ordinal || left.key.localeCompare(right.key))
      .map(section => ({
        key: section.key,
        revision: section.revision,
        contentSha256: section.contentSha256,
        loadPolicy: section.loadPolicy,
        ordinal: section.ordinal
      }))
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

