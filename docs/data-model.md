# Data model

Core Memory stores durable context as a tenant-isolated, revisioned graph. The
database contains no built-in memories or prompts. An installation starts empty
and is populated only by its owner.

## Relationship map

```mermaid
erDiagram
    PROFILES ||--o{ SOURCE_DOCUMENTS : owns
    PROFILES ||--o{ MEMORY_ITEMS : owns
    MEMORY_ITEMS ||--|{ MEMORY_REVISIONS : versions
    MEMORY_REVISIONS ||--o{ MEMORY_EVIDENCE : cites
    SOURCE_DOCUMENTS ||--o{ MEMORY_EVIDENCE : supports
    MEMORY_ITEMS ||--o{ MEMORY_LINKS : source
    MEMORY_ITEMS ||--o{ MEMORY_LINKS : target
    MEMORY_REVISIONS ||--o{ MEMORY_EMBEDDINGS : represents
    PROFILES ||--o{ PRESENCE_BUNDLES : owns
    PRESENCE_BUNDLES ||--|{ PRESENCE_SECTIONS : contains
```

## Tables

| Table | Responsibility |
| --- | --- |
| `profiles` | Top-level memory space owned by one authenticated actor. |
| `source_documents` | Provenance metadata and a content hash for imported material. It does not require the source text to be copied into the database. |
| `memory_items` | Stable identity for a memory across revisions. `memory_key` is unique within a profile. |
| `memory_revisions` | Immutable content snapshots with truth status, topics, validity windows, and a SHA-256 digest. |
| `memory_evidence` | Typed links from a revision to the source that supports, contradicts, supersedes, or produced it. |
| `memory_links` | Weighted, typed relationships between memory items. Links are directed so applications can model asymmetric relations. |
| `memory_embeddings` | Provider-neutral embedding records, keyed by revision and embedding space. The base representation is `real[]`. |
| `presence_bundles` | Versioned manifests for context that must be managed as a coherent bundle. Only one bundle may be active per profile. |
| `presence_sections` | Ordered bundle sections with `always` or `on_demand` loading policy and content hashes. |

## Why items and revisions are separate

A memory item provides a stable address, such as `preferences/writing-style`.
Its revisions preserve how the content changed over time. Updating a revision is
blocked by a database trigger: corrections create a new revision and then move
`memory_items.current_revision_id` inside the same transaction.

This separation provides:

- an auditable history without duplicating stable identifiers;
- explicit supersession instead of silent overwrites;
- retrieval against the current revision while retaining older evidence;
- deletion at the item level when the owner chooses to remove the full history.

The foreign key from `current_revision_id` is deferred, so an application can
insert the new revision and designate it current in either order within one
transaction.

## Provenance

`source_documents` stores where material came from, when it was captured, and a
digest of its content. The original text can remain in an external system.
`memory_evidence` connects a specific revision to that source. This makes it
possible to explain why a memory exists without treating retrieval output or a
model-generated category as authority.

## Tenant isolation

Every tenant table carries `profile_id` and `owner_id`. Composite foreign keys
prevent a child row from pointing across profiles or owners. Row-level security
then uses the direct `owner_id`, keeping each policy short and auditable.

The active actor is resolved in this order:

1. `auth.uid()` when the schema runs in Supabase;
2. the transaction-local PostgreSQL setting `app.user_id` in other deployments.

For a non-Supabase transaction:

```sql
begin;
select set_config('app.user_id', '00000000-0000-0000-0000-000000000000', true);
-- Queries in this transaction are now evaluated for that actor.
commit;
```

Replace the placeholder with the authenticated user's UUID. Set it only from a
trusted server-side authentication layer. Never accept an arbitrary UUID from a
client and pass it through unchanged.

RLS is enabled on every tenant table. The migrations intentionally do not grant
database roles: deployments should grant only the operations required by their
API. PostgreSQL table owners and roles with `BYPASSRLS` remain administrative
boundaries and must not be used for ordinary client queries.

## Embeddings and pgvector

The base migration stores vectors as `real[]`, together with their dimensions,
model, embedding-space identifier, and digest. This keeps the schema portable
and prevents vectors from different semantic spaces from being compared by
accident.

`0002_optional_pgvector_1536.sql` adds:

- a synchronized `vector(1536)` column;
- an HNSW cosine index;
- an RLS-aware similarity function limited to the active owner and requested
  embedding space.

Run it only when pgvector 0.5 or newer is available and the chosen embedding
model produces exactly 1536 dimensions. Other dimensions should receive a
separate, explicitly dimensioned migration rather than weakening the type.

## Presence bundles

Presence bundles separate coherent, versioned context from ordinary semantic
retrieval. Sections marked `always` are candidates for every context build;
`on_demand` sections remain available without consuming every prompt. The
application layer validates hashes, required keys, ordering, and context budget
before compiling a bundle.

Bundle activation should be transactional:

1. validate the complete draft and all section hashes;
2. retire the currently active bundle for the profile;
3. activate the validated bundle and record `activated_at`;
4. commit both state changes together.

The partial unique index `presence_bundles_one_active_per_profile` prevents two
active bundles from coexisting.

## Installation order

1. Run `db/migrations/0001_core_memory.sql`.
2. Optionally run `db/migrations/0002_optional_pgvector_1536.sql`.
3. Grant schema/table/function privileges to the roles used by the application.
4. Configure the authenticated actor boundary before performing user queries.

Neither migration creates a profile, source document, memory, embedding, or
presence bundle.

