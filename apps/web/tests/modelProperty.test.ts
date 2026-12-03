// modelProperty.test.ts: one model based property for V1, V2 and the tick rules together
// (T-W27, V3). Action sequences of every action type, valid or not, in any order, are
// run through the reducer over small documents. After every action a small separate model
// (below, written apart from the reducer) says what may be true:
//   (a) a run that completes was made when every step of the parsed revision was reviewed
//       and every confirmed dependency of every step was ticked, and the stored text
//       parses to the stored revision id (this holds for every stored run, completed or not);
//   (b) a tick is true only for a name and kind that was toggled since it was last dropped,
//       by a toggle that was eligible in the state before the action (the scenario stage
//       and a confirmed dependency of a reviewed step, T-W28 W7), or seeded for an
//       unchanged fixture text;
//   (c) a run is made only from a state whose editor text is the parsed text, and the
//       editor text changes only on the import stage (T-W28, W7).
// No DOM, no React.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "@graveyard-drill/engine";
import type { Scenario } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import { cacheFlushRaw, dbFailoverRaw, CACHE_FLUSH_SCENARIO, DB_FAILOVER_SCENARIO } from "../src/fixtures.js";
import type { Action, FixtureId, SessionState } from "../src/session/types.js";

// The documents: a few headings and Required lines, a list item fence layout, a nameless
// heading, and the two fixture texts. SET_RAW_TEXT chooses among them.
const CACHE_TEXT = cacheFlushRaw.replace(/\r\n?/g, "\n");
const DB_TEXT = dbFailoverRaw.replace(/\r\n?/g, "\n");
const DOCS: string[] = [
  "## A",
  "## A\n## B",
  "## Deploy\nRequired: `gate` (resource)",
  "## Prepare\n## Deploy\nRequired: `gate` (resource)",
  "## A\nRequired: `x` (assumption)\n## B\nRequired: `x` (resource), `gate` (resource)",
  "- Example\n  ~~~text\n~~~\n~~~\n## Release\nRequired: `gate` (resource)",
  " ##  \nRequired: `gate` (resource)\n## Deploy",
  CACHE_TEXT,
  DB_TEXT,
];

const NAMES: string[] = Array.from(
  new Set([
    "gate",
    "x",
    ...CACHE_FLUSH_SCENARIO.availableResources,
    ...CACHE_FLUSH_SCENARIO.confirmedAssumptions,
    "cache-flush-permission",
    ...DB_FAILOVER_SCENARIO.availableResources,
    ...DB_FAILOVER_SCENARIO.confirmedAssumptions,
  ])
);

// Step ids that exist in some document, so that the dependency actions often hit a step.
const STEP_IDS: string[] = Array.from(
  new Set(["step-1", "step-2", "step-3", ...DOCS.flatMap((d) => parseRunbook(d).steps.map((s) => s.id))])
);

const arbDoc = fc.constantFrom(...DOCS);
const arbName = fc.constantFrom(...NAMES);
const arbKind = fc.constantFrom<"resource" | "assumption">("resource", "assumption");
const arbStepId = fc.constantFrom(...STEP_IDS);
const arbDep = fc.record({ name: arbName, kind: arbKind });

function weighted(weight: number, arbitrary: fc.Arbitrary<Action>): { weight: number; arbitrary: fc.Arbitrary<Action> } {
  return { weight, arbitrary };
}

function plain(action: Action): fc.Arbitrary<Action> {
  return fc.constant(action);
}

// Every action type appears.
const arbAction: fc.Arbitrary<Action> = fc.oneof(
  weighted(3, arbDoc.map((text): Action => ({ type: "SET_RAW_TEXT", text }))),
  weighted(
    1,
    fc
      .constantFrom<FixtureId>("cache-flush-drill", "db-failover-drill")
      .map((fixtureId): Action => ({ type: "LOAD_FIXTURE", fixtureId }))
  ),
  weighted(3, plain({ type: "SUBMIT_IMPORT" })),
  weighted(3, fc.tuple(arbStepId, arbDep).map(([stepId, dep]): Action => ({ type: "ACCEPT_DEPENDENCY", stepId, dep }))),
  weighted(1, fc.tuple(arbStepId, arbDep).map(([stepId, dep]): Action => ({ type: "REMOVE_DEPENDENCY", stepId, dep }))),
  weighted(
    1,
    fc
      .tuple(arbStepId, arbName, arbDep)
      .map(([stepId, oldName, newDep]): Action => ({ type: "RENAME_DEPENDENCY", stepId, oldName, newDep }))
  ),
  weighted(1, fc.tuple(arbStepId, arbDep).map(([stepId, dep]): Action => ({ type: "ADD_DEPENDENCY", stepId, dep }))),
  weighted(3, arbStepId.map((stepId): Action => ({ type: "MARK_STEP_REVIEWED", stepId }))),
  weighted(2, plain({ type: "ACCEPT_ALL_PROPOSALS" })),
  weighted(4, plain({ type: "ADVANCE_TO_SCENARIO" })),
  weighted(1, arbName.map((name): Action => ({ type: "SET_SCENARIO_NAME", name }))),
  weighted(4, arbName.map((name): Action => ({ type: "TOGGLE_RESOURCE", name }))),
  weighted(3, arbName.map((name): Action => ({ type: "TOGGLE_ASSUMPTION", name }))),
  weighted(4, plain({ type: "RUN_REHEARSAL" })),
  weighted(2, plain({ type: "REPLAY" })),
  weighted(1, fc.integer({ min: 1, max: 4 }).map((runNumber): Action => ({ type: "SELECT_HISTORY_ENTRY", runNumber }))),
  weighted(2, plain({ type: "RETURN_TO_IMPORT" })),
  weighted(2, plain({ type: "RETURN_TO_REVIEW" }))
);

// A sequence starts with zero to five steps of the way a user goes, so that runs happen
// often, and goes on with actions of every type in any order.
const arbSequence: fc.Arbitrary<Action[]> = fc
  .tuple(arbDoc, fc.integer({ min: 0, max: 5 }), fc.array(arbAction, { maxLength: 40 }))
  .map(([text, n, tail]) => {
    const way: Action[] = [
      { type: "SET_RAW_TEXT", text },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" },
    ];
    return [...way.slice(0, n), ...tail];
  });

// The model. It knows the two fixture texts and their sample scenarios, the stage names,
// and what a tick is. It does not call the reducer or read how the reducer drops ticks.

interface Model {
  /** Keys "kind:name" that were toggled on the scenario stage or seeded, and not dropped since. */
  earned: Set<string>;
  /** Fixture texts whose sample scenario was already applied. */
  seededTexts: Set<string>;
}

function newModel(): Model {
  return { earned: new Set(), seededTexts: new Set() };
}

function sampleOf(text: string): Scenario | null {
  if (text === CACHE_TEXT) return CACHE_FLUSH_SCENARIO;
  if (text === DB_TEXT) return DB_FAILOVER_SCENARIO;
  return null;
}

function ownTrue(map: Record<string, boolean>, name: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, name) && map[name] === true;
}

function trueKeys(state: SessionState): Set<string> {
  const keys = new Set<string>();
  for (const name of Object.keys(state.scenarioResources)) {
    if (ownTrue(state.scenarioResources, name)) keys.add(`resource:${name}`);
  }
  for (const name of Object.keys(state.scenarioAssumptions)) {
    if (ownTrue(state.scenarioAssumptions, name)) keys.add(`assumption:${name}`);
  }
  return keys;
}

const RESULT_STAGES = ["rehearsal", "dead-step", "history"];

/** True when the name with that kind is confirmed on a reviewed step and the stage is the scenario stage. */
function toggleEligible(state: SessionState, name: string, kind: "resource" | "assumption"): boolean {
  if (state.stage !== "scenario") return false;
  return state.reviewedSteps.some(
    (rs) => rs.reviewed && rs.confirmed.some((d) => d.name === name && d.kind === kind)
  );
}

/** What the model says is wrong after `action` took `prev` to `next`. Updates the model. */
function check(model: Model, prev: SessionState, action: Action, next: SessionState): string[] {
  const problems: string[] = [];

  // What the action may have granted. A toggle grants a tick only when it was eligible in
  // the state before the action (T-W28, W7): the scenario stage, and the name with that
  // kind confirmed on a reviewed step, the checkboxes the screen shows.
  if (action.type === "TOGGLE_RESOURCE" || action.type === "TOGGLE_ASSUMPTION") {
    const kind = action.type === "TOGGLE_RESOURCE" ? "resource" : "assumption";
    if (toggleEligible(prev, action.name, kind)) model.earned.add(`${kind}:${action.name}`);
  }
  if (action.type === "ADVANCE_TO_SCENARIO" && prev.stage === "review" && next.stage === "scenario") {
    const sample = sampleOf(next.rawText);
    if (sample !== null && !model.seededTexts.has(next.rawText)) {
      model.seededTexts.add(next.rawText);
      for (const name of sample.availableResources) model.earned.add(`resource:${name}`);
      for (const name of sample.confirmedAssumptions) model.earned.add(`assumption:${name}`);
    }
  }

  // (b) every tick that is true was earned.
  const actual = trueKeys(next);
  for (const key of Array.from(actual)) {
    if (!model.earned.has(key)) problems.push(`tick ${key} is true after ${action.type} but was never earned`);
  }
  // A tick that is no longer true is dropped: it has to be earned again.
  model.earned = new Set(Array.from(model.earned).filter((key) => actual.has(key)));

  // The editor text only changes on the import stage (W2).
  if (next.rawText !== prev.rawText && prev.stage !== "import") {
    problems.push(`${action.type} changed the editor text off the import stage`);
  }

  // History: only a run adds an entry, one at a time, and the old ones are untouched.
  if (next.history.length === prev.history.length) {
    if (next.history !== prev.history) problems.push(`${action.type} replaced the history`);
  } else {
    if (next.history.length !== prev.history.length + 1) problems.push(`${action.type} added more than one entry`);
    if (action.type !== "RUN_REHEARSAL" && action.type !== "REPLAY") problems.push(`${action.type} added a run`);
    if (action.type === "RUN_REHEARSAL" && prev.stage !== "scenario") problems.push("a run was made off the scenario stage");
    if (action.type === "REPLAY" && !RESULT_STAGES.includes(prev.stage)) problems.push("a replay was made off a result stage");
    // A run is made only from a state whose editor text is the parsed text (T-W28, W7).
    // The stored text and revision agreeing with each other is not enough.
    if (typeof prev.parsedText !== "string" || prev.rawText !== prev.parsedText) {
      problems.push("a run was made while the editor text was not the parsed text");
    }
    const entry = next.history[next.history.length - 1];
    if (entry === undefined) {
      problems.push("no entry");
      return problems;
    }
    // The stored text parses to the stored revision id, and the trace carries it.
    const reparsed = parseRunbook(entry.rawText);
    if (reparsed.revisionId !== entry.revisionId) problems.push("the entry text does not parse to its revision id");
    if (entry.trace.revisionId !== entry.revisionId) problems.push("the trace has another revision id");
    // (a) a run is made from every step of the revision.
    const parsedIds = reparsed.steps.map((s) => s.id);
    if (entry.steps.map((s) => s.id).join() !== parsedIds.join()) problems.push("the run did not use every parsed step");
    if (entry.trace.outcome === "completed") {
      if (prev.reviewedSteps.length !== parsedIds.length) problems.push("a completed run with steps missing from the review");
      if (!prev.reviewedSteps.every((rs) => rs.reviewed)) problems.push("a completed run with a step not reviewed");
      for (const rs of prev.reviewedSteps) {
        for (const dep of rs.confirmed) {
          const map = dep.kind === "resource" ? prev.scenarioResources : prev.scenarioAssumptions;
          if (!ownTrue(map, dep.name)) problems.push(`a completed run without a tick for ${dep.kind}:${dep.name}`);
        }
      }
    }
  }
  return problems;
}

describe("V3: the reducer against the model, over action sequences of every type", () => {
  it("every action keeps the model's rules for ticks, runs and stored texts", () => {
    fc.assert(
      fc.property(arbSequence, (actions) => {
        let state = initialState;
        const model = newModel();
        for (const action of actions) {
          const prev = state;
          state = reduce(prev, action);
          expect(check(model, prev, action, state), JSON.stringify(action)).toEqual([]);
        }
      }),
      { numRuns: 300 }
    );
  });

  it("the arbitrary produces every action type", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(fc.array(arbAction, { minLength: 300, maxLength: 300 }), (actions) => {
        for (const action of actions) seen.add(action.type);
      }),
      { numRuns: 5 }
    );
    expect(Array.from(seen).sort()).toEqual(
      [
        "ACCEPT_ALL_PROPOSALS",
        "ACCEPT_DEPENDENCY",
        "ADD_DEPENDENCY",
        "ADVANCE_TO_SCENARIO",
        "LOAD_FIXTURE",
        "MARK_STEP_REVIEWED",
        "REMOVE_DEPENDENCY",
        "RENAME_DEPENDENCY",
        "REPLAY",
        "RETURN_TO_IMPORT",
        "RETURN_TO_REVIEW",
        "RUN_REHEARSAL",
        "SELECT_HISTORY_ENTRY",
        "SET_RAW_TEXT",
        "SET_SCENARIO_NAME",
        "SUBMIT_IMPORT",
        "TOGGLE_ASSUMPTION",
        "TOGGLE_RESOURCE",
      ].sort()
    );
  });

  it("the model flags a tick that nobody toggled", () => {
    const next: SessionState = { ...initialState, scenarioResources: { gate: true } };
    const problems = check(newModel(), initialState, { type: "SET_RAW_TEXT", text: "x" }, next);
    expect(problems).toEqual(["tick resource:gate is true after SET_RAW_TEXT but was never earned"]);
  });

  // Changed in T-W28 (W7): the test that expected the checker to accept a tick toggled on
  // a scenario screen with no confirmed dependency is removed. The checker now flags that
  // tick; the case of a tick that comes back after it was dropped is kept below with a
  // toggle that was eligible.
  it("the model flags a tick from a toggle with no confirmed dependency", () => {
    const onScenario: SessionState = { ...initialState, stage: "scenario" };
    const ticked: SessionState = { ...onScenario, scenarioResources: { gate: true } };
    expect(check(newModel(), onScenario, { type: "TOGGLE_RESOURCE", name: "gate" }, ticked)).toEqual([
      "tick resource:gate is true after TOGGLE_RESOURCE but was never earned",
    ]);
  });

  it("the model flags a tick from a toggle off the scenario stage, even for a confirmed name", () => {
    const parsed = parseRunbook("## Deploy\nRequired: `gate` (resource)");
    const step = parsed.steps[0];
    if (step === undefined) throw new Error("test setup");
    const onReview: SessionState = {
      ...initialState,
      stage: "review",
      parsed,
      parsedText: "## Deploy\nRequired: `gate` (resource)",
      rawText: "## Deploy\nRequired: `gate` (resource)",
      reviewedSteps: [{ parsed: step, proposals: [], confirmed: [{ name: "gate", kind: "resource" }], reviewed: true }],
    };
    const ticked: SessionState = { ...onReview, scenarioResources: { gate: true } };
    expect(check(newModel(), onReview, { type: "TOGGLE_RESOURCE", name: "gate" }, ticked)).toHaveLength(1);
  });

  it("the model flags a tick that comes back after it was dropped", () => {
    const text = "## Deploy\nRequired: `gate` (resource)";
    const parsed = parseRunbook(text);
    const step = parsed.steps[0];
    if (step === undefined) throw new Error("test setup");
    const model = newModel();
    const onScenario: SessionState = {
      ...initialState,
      stage: "scenario",
      parsed,
      parsedText: text,
      rawText: text,
      reviewedSteps: [{ parsed: step, proposals: [], confirmed: [{ name: "gate", kind: "resource" }], reviewed: true }],
    };
    const ticked: SessionState = { ...onScenario, scenarioResources: { gate: true } };
    expect(check(model, onScenario, { type: "TOGGLE_RESOURCE", name: "gate" }, ticked)).toEqual([]);
    // The tick is gone after the next action...
    expect(check(model, ticked, { type: "RETURN_TO_IMPORT" }, onScenario)).toEqual([]);
    // ...so a state that has it again, with no toggle, is flagged.
    expect(check(model, onScenario, { type: "RETURN_TO_IMPORT" }, ticked)).toHaveLength(1);
  });

  it("the model flags a run made while the editor text was not the parsed text", () => {
    // The stored text and revision agree with each other, and still the run is flagged,
    // because the editor text before the action was another text.
    const text = "## One";
    const parsed = parseRunbook(text);
    const step = parsed.steps[0];
    if (step === undefined) throw new Error("test setup");
    const prev: SessionState = {
      ...initialState,
      stage: "scenario",
      parsed,
      parsedText: text,
      rawText: "## One\n## Two",
      reviewedSteps: [{ parsed: step, proposals: [], confirmed: [], reviewed: true }],
    };
    const trace = {
      revisionId: parsed.revisionId,
      scenarioName: "s",
      outcome: "completed" as const,
      entries: [],
      blockedAt: null,
    };
    const entry = {
      runNumber: 1,
      rawText: text,
      revisionId: parsed.revisionId,
      steps: [{ id: step.id, title: step.title, sourceLines: step.sourceLines, requiredDependencies: [] }],
      scenario: { name: "s", availableResources: [], confirmedAssumptions: [] },
      trace,
      meta: { runbookTitle: "Untitled runbook", scenarioName: "s", totalSteps: 1 },
    };
    const next: SessionState = { ...prev, stage: "rehearsal", history: [entry] };
    expect(check(newModel(), prev, { type: "RUN_REHEARSAL" }, next)).toEqual([
      "a run was made while the editor text was not the parsed text",
    ]);
    // The same run from a state of the older shape, with a parse and no parsed text.
    const oldShape = { ...prev, rawText: text } as Partial<SessionState> as SessionState;
    delete (oldShape as { parsedText?: unknown }).parsedText;
    expect(check(newModel(), oldShape, { type: "RUN_REHEARSAL" }, { ...next, rawText: text })).toEqual([
      "a run was made while the editor text was not the parsed text",
    ]);
  });

  it("the model flags an editor text changed off the import stage", () => {
    const onReview: SessionState = { ...initialState, stage: "review" };
    expect(check(newModel(), onReview, { type: "SET_RAW_TEXT", text: "## B" }, { ...onReview, rawText: "## B" })).toEqual([
      "SET_RAW_TEXT changed the editor text off the import stage",
    ]);
  });

  it("the model flags a completed run that was made with a step not reviewed", () => {
    const parsed = parseRunbook("## One\n## Two");
    const steps = parsed.steps.map((p) => ({
      id: p.id,
      title: p.title,
      sourceLines: p.sourceLines,
      requiredDependencies: [],
    }));
    const prev: SessionState = {
      ...initialState,
      stage: "scenario",
      parsed,
      parsedText: "## One\n## Two",
      rawText: "## One\n## Two",
      reviewedSteps: parsed.steps.map((p, i) => ({ parsed: p, proposals: [], confirmed: [], reviewed: i === 0 })),
    };
    const entry = {
      runNumber: 1,
      rawText: "## One\n## Two",
      revisionId: parsed.revisionId,
      steps,
      scenario: { name: "s", availableResources: [], confirmedAssumptions: [] },
      trace: {
        revisionId: parsed.revisionId,
        scenarioName: "s",
        outcome: "completed" as const,
        entries: [],
        blockedAt: null,
      },
      meta: { runbookTitle: "Untitled runbook", scenarioName: "s", totalSteps: 2 },
    };
    const next: SessionState = { ...prev, stage: "rehearsal", history: [entry] };
    expect(check(newModel(), prev, { type: "RUN_REHEARSAL" }, next)).toEqual(["a completed run with a step not reviewed"]);
  });
});
