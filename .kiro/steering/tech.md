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

## Hooks

- `.kiro/hooks/verify-on-stop.json` runs `node tools/verify-on-stop.mjs` when a session stops.
- The script runs `npm run typecheck` and then `npm test`. It does not run the build.
- If a check is red, it blocks the stop and returns the failing check and the last 60 lines of its output. It does this at most twice per session. The third time it lets the session end and records `gave-up`.
- Every run adds one line to `docs/hook-runs.jsonl`: time, session id, both exit codes, the vitest test counts, duration and decision. The file is committed. It is the record that the hook fired.
- A red check at the end of a session is fixed in that session. Do not list it as unverified.

## House rules hook

- `.kiro/hooks/house-rules.json` runs `node scripts/house-rules.mjs` after every write tool call (PostToolUse, matcher `write`). `npm run rules` runs the same script by hand.
- The script checks every text file under `apps`, `packages`, `fixtures`, `docs`, `.kiro` and `scripts`, plus `README.md`. It skips `node_modules`, `dist`, `coverage` and `.git`.
- Rule one: the em dash character appears nowhere.
- Rule two: a double hyphen with a space on each side does not appear in `.md`, `.ts`, `.tsx`, `.css`, `.mjs` or `.json` files. Command line flags are not matched.
- Each hit is printed to stderr as path, line number and rule, and the script exits with code 2. With no hits it exits 0.
- Every run appends one line to `graveyard-drill-hook.log` in the OS temp directory: time, event, tool, files checked, hits.
- A failing check is fixed in the file that caused it. Do not change the script to make a hit go away.