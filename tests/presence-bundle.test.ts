import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compilePresenceBundle, hashPresenceContent, hashPresenceManifest,
  type PresenceBundle, type PresenceManifest
} from '../src/index.js';

function fixture(): PresenceBundle {
  const unsigned: Omit<PresenceManifest, 'manifestSha256'> = {
    bundleId: 'bundle-example-1', version: '1.0.0', effectiveAt: '2026-01-01T00:00:00.000Z',
    requiredKeys: ['identity/core', 'values/core'],
    source: { kind: 'document', reference: 'doc:example', sha256: 'a'.repeat(64) }
  };
  const values = [
    { key: 'identity/core', content: 'A stable identity statement.', loadPolicy: 'always' as const, ordinal: 1 },
    { key: 'values/core', content: 'A compact set of operating values.', loadPolicy: 'always' as const, ordinal: 2 },
    { key: 'history/archive', content: 'Historical context loaded only when relevant.', loadPolicy: 'on_demand' as const, ordinal: 3 }
  ];
  const sections = values.map(value => ({
    ...value, bundleId: unsigned.bundleId, revision: 1, contentSha256: hashPresenceContent(value.content)
  }));
  const manifest = { ...unsigned, manifestSha256: hashPresenceManifest(unsigned, sections) };
  return {
    manifest,
    sections
  };
}

test('presence compiler loads required sections and exposes on-demand keys', () => {
  const result = compilePresenceBundle(fixture());
  assert.deepEqual(result.metadata.loadedKeys, ['identity/core', 'values/core']);
  assert.deepEqual(result.metadata.availableKeys, ['identity/core', 'values/core', 'history/archive']);
  assert.match(result.text, /stable identity/);
  assert.doesNotMatch(result.text, /Historical context/);
});

test('presence compiler rejects tampered content', () => {
  const bundle = fixture();
  const sections = [...bundle.sections];
  sections[0] = { ...sections[0], content: `${sections[0].content} changed` };
  assert.throws(() => compilePresenceBundle({ ...bundle, sections }), /presence_section_hash_mismatch/);
});

test('presence compiler rejects section metadata not bound to the manifest', () => {
  const bundle = fixture();
  const sections = [...bundle.sections];
  sections[2] = { ...sections[2], loadPolicy: 'always' };
  assert.throws(() => compilePresenceBundle({ ...bundle, sections }), /presence_manifest_hash_mismatch/);
});

test('presence compiler rejects an invalid context budget', () => {
  assert.throws(() => compilePresenceBundle(fixture(), { maxAlwaysChars: Number.NaN }), /presence_context_budget_invalid/);
});

