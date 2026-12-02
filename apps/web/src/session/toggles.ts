// toggles.ts: safe reads and writes for the scenario toggle maps.
// The maps are keyed by dependency names the user typed, so a name such as __proto__,
// constructor or toString must behave like any other name. Reads check for an own
// property. Writes define an own property instead of assigning, because assigning to
// __proto__ changes the prototype and a plain assignment to constructor or toString
// would be read back from the prototype chain. Copying with spread defines own
// properties, so a copy keeps a __proto__ key. The shape stays Record<string, boolean>.
// Building or pruning a map is one pass over the names: the map is created once and
// each name is defined on it once, never copied per name (S11).

export type ToggleMap = Record<string, boolean>;

function define(map: ToggleMap, name: string, value: boolean): void {
  Object.defineProperty(map, name, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

/** True only when the map has an own entry for the name and it is true. */
export function getToggle(map: ToggleMap, name: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, name) && map[name] === true;
}

/** A copy of the map with the name set to the value. Does not touch the input. */
export function withToggle(map: ToggleMap, name: string, value: boolean): ToggleMap {
  const out: ToggleMap = { ...map };
  define(out, name, value);
  return out;
}

/** A copy of the map with every listed name set to the value, copied once. */
export function withToggles(map: ToggleMap, names: readonly string[], value: boolean): ToggleMap {
  const out: ToggleMap = { ...map };
  for (const name of names) define(out, name, value);
  return out;
}

/** A new map with one entry per name, each set from the source map (absent is false). */
export function mapFromNames(source: ToggleMap, names: readonly string[]): ToggleMap {
  const out: ToggleMap = {};
  for (const name of names) define(out, name, getToggle(source, name));
  return out;
}

/** A new map with only the entries of the source whose name is in the keep list. */
export function pruneToNames(source: ToggleMap, keep: readonly string[]): ToggleMap {
  const wanted = new Set(keep);
  const out: ToggleMap = {};
  for (const [name, value] of Object.entries(source)) {
    if (wanted.has(name)) define(out, name, value);
  }
  return out;
}
