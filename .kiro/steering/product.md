# Product: Graveyard Drill

Find the dead step before the real outage.

Graveyard Drill lets one person rehearse a written runbook before they need it at 3 AM. You paste a Markdown runbook, confirm the steps and what each one depends on, then run a rehearsal. When a dependency is missing, the rehearsal stops and shows the exact step, the exact line in the document, and the assumption that failed. You fix the document, replay the same scenario, and export a short report.

## Who it is for

A solo maintainer or a small team with a runbook nobody has tried in months.

## What it must do

1. Import a Markdown runbook and show it with stable line references. Commands stay inert text. Nothing is ever executed.
2. Let the person review proposed steps and dependencies. Every accepted step points at source lines.
3. Rehearse with a typed, deterministic engine. Same document, scenario and assumptions always give the same trace.
4. Expose the dead step: the blocked transition, the source passage, the missing assumption.
5. Keep four labels apart everywhere: Observed, Assumed, Simulated, Unresolved.
6. Correct and replay: edit the runbook, replay the same scenario against the new revision, keep the old trace under the old revision.
7. Export a local rehearsal report.

## What it must never do

- Run shell commands, call infrastructure, or read credentials.
- Let a language model decide a transition, invent a prerequisite or grant a permission.
- Claim that a passing rehearsal means production is safe.

## Hackathon category

Kiroween 2026, Costume Contest: a polished, haunting interface. Ghost nodes are missing dependencies, a broken thread is a blocked transition, a lantern marks the next supported action. Every visual carries state and has a text equivalent. No decoration that hides meaning.

## Voice

Plain and a little dry. Short sentences. Talk like a tired, kind on-call engineer, not like a product page. No exclamation marks.