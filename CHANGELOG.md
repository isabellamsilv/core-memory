# Changelog

All notable changes to Core Memory are documented here.

## [0.1.1] - 2026-12-09

### Added

- structured embedding metadata for space, model and dimensions;
- compatibility checks before semantic comparison;
- Unicode-aware lexical tokenization for Latin, Greek, Cyrillic and CJK text.

### Changed

- hybrid retrieval now renormalizes scores over the signals available for each candidate;
- memories without a usable embedding can rank fully through lexical evidence;
- persisted embedding spaces are documented as immutable compatibility identifiers.

### Fixed

- incompatible or mixed-dimension candidate embeddings now fall back to lexical retrieval instead of failing the whole query;
- malformed candidate embeddings are isolated from otherwise valid results;
- lexical-only queries and memories awaiting embeddings are no longer capped by the semantic weight.

## [0.1.0] - 2026-12-08

### Added

- versioned memory records with source provenance and explicit ownership;
- provider-agnostic embedding contracts and hybrid retrieval;
- bounded context assembly with protected anchors;
- validated, hashed presence bundles;
- a PostgreSQL/Supabase reference schema with row-level security;
- documentation, privacy guidance, automated tests and continuous integration.
