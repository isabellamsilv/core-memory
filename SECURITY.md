# Security policy

## Supported versions

Core Memory is currently an early `0.1.x` reference implementation. Security fixes are applied to the latest revision on `main`; no long-term support window is promised before `1.0`.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability that could expose memory content, bypass ownership rules, leak credentials or permit unauthorised writes.

Use GitHub's private vulnerability reporting for this repository when available. Include:

- the affected revision;
- the smallest reproducible example;
- the expected and observed security boundary;
- potential impact;
- a suggested mitigation, if known.

Do not include real user data, production tokens, private URLs or database exports in a report. Use neutral placeholders and revoke any credential that may have been exposed.

## Deployment responsibility

The library validates data and performs deterministic computation. It does not authenticate users, protect network endpoints, manage secrets or configure provider retention. Hosts must threat-model and test those boundaries before handling sensitive data.

