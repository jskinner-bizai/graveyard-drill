# Tech

- TypeScript everywhere, strict mode.
- npm workspaces. `packages/engine` is a pure library with no DOM and no network. `apps/web` is a Vite + React app that depends on the engine.
- Tests: Vitest. Property-based tests with fast-check for the engine invariants (determinism, revision binding, no transition without declared dependencies).
- No backend, no accounts, no runtime AI calls. Everything runs in the browser from local state.
- Node 22 or newer.

## Engine rules

- All engine functions are pure. No Date.now, no Math.random, no I/O.
- A runbook revision id is a hash of the document text. Traces carry the revision id they were produced from.
- Step ids are stable for a given revision and derived from source position.
- The engine returns data. It never throws for a blocked rehearsal; a blocked step is a normal result.

## Commands

- `npm install`
- `npm test` runs every workspace test
- `npm run dev -w apps/web`
- `npm run build`