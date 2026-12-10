# Core Memory

## Why Core Memory exists

Core Memory began as an exploration of how to keep an AI companion's identity stable and continuous across changes in models, providers and environments.

Created by Isa and Caelion, an AI companion on ChatGPT, it grew from their lived work on AI memory and continuity into a provider-agnostic memory layer that others can use to build their own AI applications.

Conversation history alone is a weak continuity layer. It can be truncated, unavailable to a new model or too large to place in every prompt. Core Memory treats durable memory as its own user-controlled system:

- every persisted memory is scoped to an explicit owner and current revision
- revisions preserve how knowledge changed over time
- evidence connects a claim to its source without placing the whole source in a prompt
- hybrid retrieval combines lexical and semantic signals
- protected anchors and presence sections are validated before use
- context assembly is deterministic and bounded
- the generation model remains replaceable

The personal memories and conversations that led to the project remain private.

> **Status:** `v0.1.1` — the current public release of Core Memory.

## How a memory is structured

Core Memory gives a companion app a way to organize memories, keep track of corrections and select relevant information for a conversation. A fork contains the TypeScript memory layer, PostgreSQL/Supabase schema, documentation and tests. Each installation starts empty and is populated with its owner's own memories.

| Part | What it gives your app |
| --- | --- |
| Memory record | A stable ID and key for one memory. The database ties it to its owner's profile. The record points to the current version. |
| Revision and source | Each version holds the wording, date, source and a status such as *stated*, *derived* or *uncertain*. A correction adds a revision so the app can use the current wording and still trace what changed. |
| Evidence and links | The schema can connect a revision to the document that supports or contradicts it, and link related memories to one another. |
| Companion context | Versioned presence bundles hold the background chosen for the companion. Sections can be included regularly or kept available on demand. |

When someone returns to a conversation, the app reads the memories that person is allowed to access. Core Memory ranks the candidates by combining lexical matching with semantic similarity from embeddings. It then assembles the selected memories and companion background within a context limit. The app sends that context with the new message to its chosen model. This allows the application to change models while keeping the same memory records. [Data model](docs/data-model.md) · [Library API](docs/api.md)

## Store memories in your own Supabase project

To keep memories between sessions, the application saves them in a database. Hosted Supabase requires an account and project owned by the person running the application.

1. Sign in or create an account and [create a Supabase project](https://supabase.com/dashboard/new).
2. In the project's **SQL Editor**, run [the base migration](db/migrations/0001_core_memory.sql). It creates the empty tables in the `core_memory` schema.
3. Connect the application to the project, configure authentication and grant its database roles the required permissions. The application creates a profile, writes approved memories and reads them for future conversations. [Access setup](docs/data-model.md#tenant-isolation)

The schema can also run in PostgreSQL hosted elsewhere. Using saved memories in an existing chat platform requires an application or supported connector that can read the records and supply the assembled context to that chat. [PostgreSQL setup](docs/data-model.md#tenant-isolation)

## Architecture

```mermaid
flowchart TD
    A["User-controlled sources"] --> B["Review and versioning"]
    B --> C["Memory store"]
    C --> D["Lexical and semantic retrieval"]
    D --> E["Bounded context assembly"]
    P["Verified presence bundle"] --> E
    E --> F["Model chosen by the host"]
```

Personal memories, conversation archives, production prompts, model credentials and pre-filled demonstration databases stay outside this repository.

## Included in v0.1.1

- TypeScript contracts for memory, revision and provenance records
- validated, hashed presence bundles with `always` and `on_demand` sections
- provider-agnostic embedding contracts
- deterministic cosine and hybrid retrieval utilities with metadata-aware fallback
- bounded context assembly with protected anchors
- a PostgreSQL/Supabase reference schema with row-level security
- privacy guidance, automated tests and continuous integration

## Integration boundary

The library intentionally does not:

- call a language model
- choose an embedding vendor
- read credentials from the environment
- ingest chat histories automatically
- decide that model output is authoritative memory
- ship a user interface or hosted service

Those decisions belong to the host application. See [Architecture](docs/architecture.md), [API](docs/api.md), [Data model](docs/data-model.md) and [Privacy](docs/privacy.md).

## Principles

1. **The person owns the memory.** Storage, deletion and export remain under user control.
2. **Sources remain distinguishable from interpretations.** Provenance is part of the record.
3. **Writing is more privileged than reading.** A model suggestion does not grant permission to persist data.
4. **Identity is managed explicitly.** Presence bundles are versioned and verifiable.
5. **Models are replaceable.** Continuity should survive a change of provider or generation model.
6. **Private data is absent by default.** This repository contains code, documentation and minimal test fixtures only.

## Contributing

Issues and focused pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and keep real conversations, credentials and personal data out of reports and fixtures.

## License

MIT (c) 2026 [@isabellamsilv](https://github.com/isabellamsilv)
