# Contributing

Thank you for helping improve Core Memory. Focused issues and pull requests are welcome while the `0.1` surface is taking shape.

## Development

Requirements: Node.js 22 or newer.

```bash
npm install
npm run check
```

Keep changes small, document any new trust boundary and add deterministic tests for behaviour changes.

## Privacy requirements

Never submit:

- real conversations, memories or identity prompts;
- production database rows or embeddings;
- credentials, private endpoints or environment files;
- screenshots and logs containing personal data;
- fixtures derived from another person's content.

Test data should be brief, neutral and written specifically for the test. A test fixture is not a demonstration dataset.

## Design expectations

- preserve user ownership and explicit write authority;
- keep provider-specific code behind an interface;
- keep source provenance distinguishable from derived memory;
- make ordering, ranking and budgeting deterministic;
- fail closed when a required anchor or integrity check is missing;
- avoid adding runtime dependencies without a clear need.

## Pull requests

Describe what changed, why it belongs in the core, which tests cover it and whether it changes the public API or database schema. Database changes should be additive and include a migration; do not edit a migration that may already have been applied.

