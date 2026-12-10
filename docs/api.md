# API

The TypeScript surface is exported from `src/index.ts`. Version `0.1` is intentionally small and may change before a stable release.

## Memory

The memory module exports:

- `MemoryRecord`, `MemoryRevision` and `MemorySource` domain types;
- `CreateMemoryInput` and `AppendMemoryRevisionInput` write inputs;
- `createMemoryRecord` for the first immutable revision;
- `appendMemoryRevision` for additive correction and change;
- `currentMemoryRevision` for resolving the active revision;
- `normalizeMemoryContent` and `hashMemoryContent` for deterministic integrity checks.

These are provider-neutral domain operations. They do not write to a database and do not make model output authoritative. An authenticated host remains responsible for write approval and persistence.

## Presence

The presence module exports its manifest, section, bundle and compilation result types together with:

- `normalizePresenceContent` and `hashPresenceContent` for deterministic section hashes;
- `hashPresenceManifest` for integrity of the manifest and its ordered section descriptors;
- `compilePresenceBundle` to validate, order and compile the bundle.

Hosts should persist bundle activation separately from bundle compilation. Compilation validates a supplied value; it does not grant access to the source that supplied it.

## Retrieval

The retrieval module exports `cosineSimilarity`, `lexicalSimilarity` and `hybridRetrieve`, together with the candidate, result and options types used by hybrid ranking. A host provides already eligible candidates and, when semantic retrieval is enabled, vectors from an implementation of the embedding provider contract.

Prefer the structured `EmbeddingVector` form, which carries `values`, `space`, `model` and `dimensions`. Semantic comparison requires matching metadata and valid vector lengths. Raw numeric arrays remain accepted for compatibility only when the host already guarantees that both vectors belong to the same embedding space. Candidate embeddings that are absent, invalid or incompatible are ranked with lexical evidence; an invalid query embedding is rejected. Hybrid scores are renormalised over the weighted signals available for each candidate.

Lexical retrieval uses Unicode-aware word segmentation, with a Unicode letter-and-number fallback when `Intl.Segmenter` is unavailable.

Do not pass candidates from another user or visibility scope into ranking. Retrieval utilities are not an authorisation layer.

## Context

The context module exports `assembleContext`, `ContextBlock`, `ContextAssemblyOptions` and `AssembledContext`. It assembles bounded context from protected anchors, a compiled presence block and ranked optional memories. The result preserves selected block metadata so the host can retain provenance without exposing it in every generated answer.

Budget units are explicit in the API. Where character budgets are used, they are a deterministic safety bound rather than a promise about a particular model's tokenizer.

## Providers

The provider module exports `EmbeddingProvider`, `EmbeddingPurpose`, `EmbeddingVector`, `EmbeddingInput`, `assertEmbedding` and `assertEmbeddingVector`. The interface describes the input and output needed by retrieval without selecting a vendor. Implementations should validate vector dimensions, time out network calls and avoid retrying requests that would exceed the host's privacy or cost policy.

Treat `space` as an immutable compatibility identifier. Change it whenever the model, dimensions, preprocessing or semantic task changes; do not use moving aliases such as `latest` for persisted embeddings.

## Database

Database definitions are distributed as SQL under `db/migrations`. They are not applied automatically by the package. Review and execute them through the deployment's normal migration process.

## Compatibility

- Node.js: 22 or newer
- Module format: ESM
- TypeScript: strict mode
- Runtime dependencies: none in the initial reference implementation
