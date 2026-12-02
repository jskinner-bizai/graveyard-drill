# Graveyard Drill

Find the dead step before the real outage.

Try it in the browser: https://jskinner-bizai.github.io/graveyard-drill/

Three minute demo: https://youtu.be/TGRzztcF7w4

Most runbooks get written once and read properly for the first time during the incident. Graveyard Drill lets you walk one on a quiet afternoon. Paste in a Markdown runbook, confirm what each step needs, say what is true tonight, and it shows you the step where you would have got stuck, with the lines it came from.

It never runs a command, never connects to anything and never calls a model. The rehearsal is a small deterministic engine. The same runbook and the same scenario give the same trace every time.

This is my entry for Kiroween 2026 in the Costume Contest category, so it is a graveyard at night. A ghost is a missing dependency. A snapped thread is a blocked step. A lantern marks the next thing you can do. Everything spooky on screen also says what it means in words.

## Try it

You need Node 22 or newer.

```
npm install
npm run dev -w @graveyard-drill/web
```

Open the address Vite prints, then:

1. Click Load cache-flush-drill. It is a made-up runbook for a made-up service.
2. Click Review steps, then Accept all proposed, then Start scenario.
3. Click Run rehearsal. It stops at step three, because tonight nobody can give flush permission.
4. Click Edit runbook and change step three so it asks for something you can actually get. Run it again.
5. Click Export report for a plain text file you can put in a ticket.

`npm run build` writes the static site to `apps/web/dist`. It is one page with no backend and it makes no network calls, so it can be hosted anywhere.

## Writing a runbook it can read

A step is a second or third level heading, or a top-level list item. A step says what it needs on a line like this:

```
Required: `cache-host-reachable` (resource), `ops-team-notified` (assumption)
```

A resource is something that has to exist or be reachable. An assumption is something you are taking on trust. The app only proposes dependencies that are written in the document, each one points back at its line, and nothing is used in a rehearsal until you have confirmed it. Anything inside a code block is left alone.

A `Required:` line starts the line, or is indented with spaces or tabs when it sits under a list item. If `Required:` comes after a list marker or a quote marker, the line is not read as a declaration and the review screen says so. A line that starts with `Required:` and is not a valid declaration gets a note too, so a typing mistake cannot hide a requirement. A `Required:` line before the first step, or inside a code block, is not read either, and review names it with its line number. If a code fence is never closed, review says which line opened it and that everything after it was read as code.

A `Required:` line that starts a line counts even when it sits inside an inline code span that runs over several lines. That errs on the side of blocking. Put examples in a fenced code block.

The two runbooks in `fixtures` are fictional. Use them as a pattern.

## What a passing run means

Not much, and the app says so. A passing rehearsal means the document is consistent with what you said was true tonight. It does not mean production is safe. Entries you only vouched for are labelled Assumed, and the report ends with a disclaimer you cannot switch off.

## What is in the repo

- `packages/engine`: the parser, the rehearsal engine and the report. No interface and no I/O.
- `apps/web`: the React app.
- `fixtures`: the two sample runbooks.
- `.kiro`: the steering files and the two specs the code was written from.
- `docs/kiro-log.md`: every Kiro session in order, with what was asked and what changed.

## Checks

```
npm run typecheck
npm test
npm run build
```

The tests include fast-check property tests for the engine and the session logic, and a contrast test for every colour pair that carries text.

## How it was built

Spec first, with Kiro. Kiro wrote both specs, then the code and the tests from them. The checks were run outside Kiro and real failures were fed back with the exact error text. When a bug turned up, the rule went into the spec before the fix went into the code. `docs/kiro-log.md` has the whole build in order, including the parts that went wrong.

## Licence

MIT. See `LICENSE`.
