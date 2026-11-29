// modelroom — behaviour
//
// A promise is a tag line in `BEHAVIOUR.md`, anchored to the artifact by a
// `part` name the artifact carries as `data-part="<name>"`:
//
//   @<id>[ part=<name>][ "<callout>"]
//
// `<id>` is the existing promise id (`[a-z][a-z0-9-]*-\d+`, e.g. `save-1`);
// `part=` names the artifact element the promise is about, and the quoted
// sentence is the short callout the UI draws in a speech bubble. Both are
// optional. The `Scenario:` line that follows is the promise's title.
//
// Pure and dependency-free: this is the one piece of the callout feature that is
// logic rather than drawing, so it is tested on its own and never throws.

export interface BehaviourPromise {
  /** The `@id`, without the `@` — e.g. "sign-in-1". */
  id: string;
  /** The `data-part` name this promise is about, when it names one. */
  part: string | null;
  /** The short sentence for the callout bubble, when the tag carries one. */
  callout: string | null;
  /** The `Scenario:` line that follows the tag, when there is one. */
  scenario: string | null;
}

/** A tag line: `@<id>` as the first token, then whatever else is on the line. */
const TAG = /^\s*@([a-z][a-z0-9-]*-\d+)(?:\s+(.*))?$/i;
/** `part=<name>` anywhere after the id. */
const PART = /\bpart=([a-z0-9_-]+)/i;
/** A single- or double-quoted callout. */
const QUOTED = /"([^"]*)"|'([^']*)'/;
/** The `Scenario:` line that titles the promise. */
const SCENARIO = /^\s*Scenario:\s*(.+?)\s*$/i;

/**
 * Every promise in a `BEHAVIOUR.md`, in the order they are written. A line that
 * is not a tag is not a promise; a promise with no `part` is still a promise (it
 * is listed in the rail and draws no marker). Never throws.
 */
export function parseBehaviour(text: string | null | undefined): BehaviourPromise[] {
  if (!text) return [];
  const lines = String(text).split(/\r?\n/);
  const out: BehaviourPromise[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = TAG.exec(lines[i] as string);
    if (!match) continue;
    const rest = match[2] ?? '';
    const quoted = QUOTED.exec(rest);
    // The scenario is the next `Scenario:` line, before the next tag line — a
    // tag that is not followed by one has no title.
    let scenario: string | null = null;
    for (let j = i + 1; j < lines.length; j++) {
      if (TAG.test(lines[j] as string)) break;
      const found = SCENARIO.exec(lines[j] as string);
      if (found) {
        scenario = found[1] as string;
        break;
      }
    }
    out.push({
      id: match[1] as string,
      part: PART.exec(rest)?.[1] ?? null,
      callout: quoted ? ((quoted[1] ?? quoted[2]) as string) : null,
      scenario,
    });
  }
  return out;
}
