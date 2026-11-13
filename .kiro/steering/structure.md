# Structure

```
.kiro/            specs, steering and hooks (committed, never gitignored)
packages/engine/  parser, model, rehearsal engine, report
apps/web/         the interface
fixtures/         fictional runbooks used in tests and the demo
docs/             decisions and the Kiro usage log
```

- Fixtures are fictional. No real hostnames, people or companies.
- One spec per feature under `.kiro/specs/<feature>/` with requirements.md, design.md and tasks.md.
- Record what Kiro actually did in `docs/kiro-log.md`: date, surface, prompt summary, files changed, what was verified. Do not write entries for work that did not happen.