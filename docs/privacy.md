# Privacy

Core Memory is designed around user-controlled storage, but code alone cannot make a deployment private. Privacy depends on the host application's authentication, database policies, provider contracts, logging and operational practices.

## Data minimisation

Store the smallest useful representation of a source. A memory revision should not silently become a copy of an entire conversation. Keep source content separate from the shorter claim used for retrieval and context assembly.

Before persisting anything, the host should establish:

- whose data it is;
- why it is being stored;
- whether the person approved the write;
- which providers will receive any part of it;
- how it can be corrected, exported and deleted;
- how long source material and operational logs remain available.

## Model access

Treat every external model or embedding API as a separate data recipient. Send only the fields needed for the operation. Do not send credentials, access tokens, internal identifiers or unrelated sources in embedding or generation requests.

Core Memory does not make network requests. Provider calls are implemented by the host so that deployments can choose local models, external APIs or no semantic retrieval at all.

## Database isolation

The reference schema uses per-profile ownership and row-level security. Before production use:

1. map `auth.uid()` or its replacement to the real authenticated principal;
2. test every table and function as anonymous, authenticated and administrative roles;
3. keep service credentials out of browsers and mobile clients;
4. deny public access by default;
5. verify that cascading deletion matches the user's expectations;
6. back up and restore only within the same privacy boundary.

## Logs and observability

Avoid logging source text, memory content, embeddings, prompts or generated responses. Prefer event names, bounded error codes and correlation identifiers that cannot be used to reconstruct the data.

## Repository hygiene

This public repository must contain no:

- real conversation or memory corpus;
- production database export;
- embedding vector derived from personal data;
- prompt containing personal identity or relationship material;
- API key, token, private URL or environment file;
- screenshot or log containing user data.

Tests use short neutral fixtures created solely to exercise deterministic behaviour. They are not a sample memory dataset or a demonstration persona.

## Deletion and correction

A host should expose correction and deletion as first-class operations. When a user deletes a memory, remove its revisions, evidence links, semantic index entries and cached context according to the published retention policy. If an immutable audit record is legally required, store only the minimum event metadata and disclose that retention before the deletion occurs.

