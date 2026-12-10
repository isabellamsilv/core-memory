import { hashPresenceContent, hashPresenceManifest, normalizePresenceContent } from './hash.js';
import type { CompiledPresenceBundle, PresenceBundle, PresenceManifest, PresenceSection } from './types.js';

const SHA256 = /^[0-9a-f]{64}$/;
const KEY = /^[a-z0-9][a-z0-9._/-]{1,119}$/;

export type PresenceCompileOptions = Readonly<{
  maxAlwaysChars?: number;
  separator?: string;
}>;

function fail(code: string): never {
  throw new Error(code);
}

function validDate(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function validateManifest(manifest: PresenceManifest): void {
  if (!manifest || typeof manifest !== 'object' || !manifest.bundleId?.trim() || !manifest.version?.trim()) {
    fail('presence_manifest_invalid');
  }
  if (!validDate(manifest.effectiveAt) || !Array.isArray(manifest.requiredKeys) || manifest.requiredKeys.length < 1) {
    fail('presence_manifest_invalid');
  }
  if (new Set(manifest.requiredKeys).size !== manifest.requiredKeys.length
    || manifest.requiredKeys.some(key => !KEY.test(key))) fail('presence_manifest_invalid');
  if (!manifest.source?.kind?.trim() || !SHA256.test(manifest.source.sha256)
    || (manifest.source.lastEditedAt !== undefined && !validDate(manifest.source.lastEditedAt))) {
    fail('presence_source_invalid');
  }
  if (!SHA256.test(manifest.manifestSha256)) fail('presence_manifest_hash_invalid');
}

function validateSection(section: PresenceSection, manifest: PresenceManifest): void {
  if (!section || typeof section !== 'object' || section.bundleId !== manifest.bundleId || !KEY.test(section.key)
    || !Number.isSafeInteger(section.revision) || section.revision < 1
    || !Number.isSafeInteger(section.ordinal) || section.ordinal < 0
    || !['always', 'on_demand'].includes(section.loadPolicy)
    || !section.content?.trim() || section.content.length > 50_000
    || !SHA256.test(section.contentSha256)) fail('presence_section_invalid');
  if (hashPresenceContent(section.content) !== section.contentSha256) fail('presence_section_hash_mismatch');
}

export function compilePresenceBundle(
  bundle: PresenceBundle,
  options: PresenceCompileOptions = {}
): CompiledPresenceBundle {
  const maxAlwaysChars = options.maxAlwaysChars ?? 18_000;
  if (!Number.isSafeInteger(maxAlwaysChars) || maxAlwaysChars < 1) fail('presence_context_budget_invalid');
  if (options.separator !== undefined && typeof options.separator !== 'string') fail('presence_separator_invalid');
  if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.sections) || bundle.sections.length < 1) {
    fail('presence_bundle_invalid');
  }
  validateManifest(bundle.manifest);
  bundle.sections.forEach(section => validateSection(section, bundle.manifest));
  const keys = bundle.sections.map(section => section.key);
  if (new Set(keys).size !== keys.length) fail('presence_section_duplicate');
  const ordinals = bundle.sections.map(section => section.ordinal);
  if (new Set(ordinals).size !== ordinals.length) fail('presence_section_ordinal_duplicate');

  const { manifestSha256: _ignored, ...unsigned } = bundle.manifest;
  if (hashPresenceManifest(unsigned, bundle.sections) !== bundle.manifest.manifestSha256) {
    fail('presence_manifest_hash_mismatch');
  }

  const ordered = [...bundle.sections].sort((left, right) => left.ordinal - right.ordinal || left.key.localeCompare(right.key));
  for (const key of bundle.manifest.requiredKeys) {
    const section = ordered.find(candidate => candidate.key === key);
    if (!section || section.loadPolicy !== 'always') fail('presence_required_section_missing');
  }

  const loaded = ordered.filter(section => section.loadPolicy === 'always');
  const separator = options.separator ?? '\n\n';
  const text = loaded.map(section => normalizePresenceContent(section.content)).join(separator);
  if (text.length > maxAlwaysChars) fail('presence_context_too_large');

  return Object.freeze({
    text,
    metadata: Object.freeze({
      bundleId: bundle.manifest.bundleId,
      version: bundle.manifest.version,
      effectiveAt: bundle.manifest.effectiveAt,
      sourceSha256: bundle.manifest.source.sha256,
      manifestSha256: bundle.manifest.manifestSha256,
      loadedKeys: Object.freeze(loaded.map(section => section.key)),
      availableKeys: Object.freeze(ordered.map(section => section.key))
    })
  });
}

