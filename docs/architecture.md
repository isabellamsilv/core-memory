# Architecture

Core Memory is a reference library, not a hosted memory service. Its boundary is intentionally narrow: it defines how a host can represent, validate, retrieve and assemble durable context while retaining control of storage and providers.

## Layers

### Memory records

A memory item is a stable address. Its content lives in immutable revisions. This makes correction additive: a newer revision can supersede an older interpretation without rewriting history.

A source document records where material came from. Evidence links connect sources to revisions and describe the role a source played. The schema therefore distinguishes a stored claim from the evidence supporting it.

### Presence bundles

A presence bundle is a versioned set of explicit sections. Each section carries a content hash and a load policy:

- `always` sections are verified and compiled into the base context;
- `on_demand` sections remain available to the host but are not included automatically.

Compilation rejects malformed manifests, duplicate keys, mismatched hashes, missing required sections and bundles that exceed their configured budget.

### Retrieval

Retrieval accepts candidate memories from the host and ranks them using deterministic signals. Lexical relevance can be combined with semantic similarity when the host provides embeddings. Scores are normalised over the signals available for each candidate, so a memory that has not been embedded yet can still participate fully through lexical retrieval.

Structured embeddings carry their space, model and dimension metadata into ranking. Semantic similarity is calculated only for compatible vectors; an absent, stale or incompatible candidate embedding falls back to lexical evidence instead of aborting the query. The library does not generate embeddings itself and does not require a particular vector database.

Filtering by ownership, policy and visibility must occur before or alongside ranking. A high similarity score never overrides access control.

### Context assembly

Context assembly has a fixed budget and an explicit ordering policy. Protected anchors are preserved whole; optional memories are selected deterministically until the remaining budget is exhausted. The result is plain context plus selection metadata identifying the included and excluded blocks. Source provenance remains attached to the memory records supplied by the host.

### Provider boundary

Embedding and generation providers remain outside the core. The host implements the embedding interface, stores vectors in its chosen representation and sends the assembled context to its chosen model.

## Reference flow

```mermaid
sequenceDiagram
    participant U as User
    participant H as Host application
    participant S as Memory store
    participant E as Embedding provider
    participant M as Generation model

    U->>H: Send a message or approve a memory
    H->>S: Write reviewed revision and provenance
    H->>E: Embed query when enabled
    H->>S: Read eligible candidates
    H->>H: Rank and assemble bounded context
    H->>M: Prompt with verified context
    M-->>H: Generated response
    H-->>U: Response and optional provenance
```

## Trust boundaries

The reference implementation assumes four distinct authorities:

1. **The user** may approve, correct, export or delete their data.
2. **The host application** authenticates the user and enforces policy.
3. **The core library** validates data shapes and performs deterministic computation.
4. **A model** proposes text but has no inherent write authority.

The included SQL demonstrates row-level ownership rules, but every deployment must adapt them to its identity system and test them independently.

## Deliberate non-goals for v0.1

- automatic extraction of memories from complete chat histories;
- autonomous promotion of model interpretations to canonical facts;
- cross-user or shared-tenant memory;
- a hosted API, interface or background worker;
- a benchmark claiming general retrieval quality;
- production certification for health, legal, financial or other sensitive domains.
