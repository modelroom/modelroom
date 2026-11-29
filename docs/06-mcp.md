# MCP

An agent working in this layer otherwise reads `BRIEF.md`, `SPEC.md`, `BEHAVIOUR.md` and
`DESIGN.md` and re-derives the convention every time: which promise a `data-part` element
keeps, what the layer's tokens are, which rooms exist. That is work the tool already did —
it is what the room's UI draws. `modelroom mcp` exposes it as a **tool call**.

`element ↔ promise ↔ style` is the fact this unlocks. `data-part="submit"` and
`@sign-in-1 part=submit` are two halves of one link; markdown cannot answer "which element
does this promise point at, and what does it look like?" — a tool can.

## What it is

`modelroom mcp` is a **JSON-RPC 2.0 server over stdin/stdout** — what MCP calls the *stdio*
transport. One JSON message per line, no embedded newlines, nothing else on stdout. It opens
no port and needs no `modelroom serve`: it reads the layer's files directly.

- **No new runtime dependency.** The protocol is carried by Node's built-ins (`readline`
  for framing, `JSON` for the payload). `dependencies` stays empty.
- **Read-only.** It never writes a room — not the docs, not the artifact, not the snapshot.
- **Derived, never a second store.** Every answer comes from the same parsers the room UI
  uses — `core/behaviour.ts`, `core/rooms.ts`, `core/facets.ts`. A room changes both views
  at once because both read the same files.

The code is `core/mcp.ts` (the model: resources, tools, JSON-RPC dispatch), `core/mcp-parts.ts`
(the artifact read as text: the `data-part` scanner and the stylesheet/token reader), and
`server/mcp.ts` (the stdin/stdout transport).

## Register it

An MCP server is configured by the client, not by modelroom. The layer's `opencode.json`
names it in one line:

```json
{ "mcp": { "modelroom": { "type": "local", "command": ["modelroom", "mcp"] } } }
```

Claude Code uses `.mcp.json`; there is no portable MCP file across agents (see
`04-agents.md`). Run it from the layer root — that is where the config is found
(`modelroom.json`, or `modelroom/modelroom.json`), and it is where `rooms/` is.

This is **not** the design system's own MCP server. That one is the vendor's, named in
`DESIGN.md`; `get_design` returns what the *layer records*, not a proxy to it.

## Resources

Read-only documents, addressed by URI. `resources/templates/list` describes the two
templated ones; `resources/list` lists the concrete set (the layer's items, then one pair per
room).

| URI | What it is |
|---|---|
| `modelroom://rooms` | every room and its record |
| `modelroom://rooms/{room}` | one room: record, docs, promises, marked parts |
| `modelroom://rooms/{room}/behaviour` | the promises, each with its `part` and callout |
| `modelroom://design` | `DESIGN.md`: its text, its tokens, the design system it names |

## Tools

| Tool | Arguments | Returns |
|---|---|---|
| `list_rooms` | — | every room's record, thinned: title, status, tags, kind, device, promise count |
| `get_room` | `room` | the record, the docs it has, its promises, and the `data-part` elements |
| `list_behaviours` | `room` | each promise's `id`, `part`, callout and scenario |
| `resolve_part` | `room`, `part` | the marked element's markup, and the styles contract (below) |
| `get_doc` | `room`, `name` | one doc's text, with its frontmatter split out |
| `get_design` | — | `DESIGN.md`, its tokens, and the vendored system's version |
| `render_room` | `room` | whether the snapshot is current, and the command that would render it |

A tool failure an agent can act on — an unknown room, a doc that is not one of the layer's —
comes back as a tool result with `isError: true`, not as a protocol error. A malformed
request, or a tool name that does not exist, is a JSON-RPC error.

### `resolve_part`, and the styles decision

Computed styles need a layout engine, and this server has none — it must work without
Playwright, in a stdio process that never opens a browser. **The contract is therefore
static.** `resolve_part` returns:

- the **element** the `data-part` marks — its tag, a selector, its opening tag, its
  `outerHTML`, its text, its attributes, and the line it is on;
- the **layer's tokens** — the custom properties from `design.css` at the layer root, or
  from the `css` fence in `DESIGN.md` when there is no `design.css`;
- the **stylesheets the room links** — each `href` resolved against the room, with its path
  in the layer, whether it exists, its `media`, and the tokens found in it;
- the **inline `<style>` blocks** in the artifact itself.

That is exactly the set of sources a layout engine would read, and it is the honest answer
for a *design* layer: the tokens are the decisions, and a browser's computed value would be a
snapshot of one render at one viewport, not the layer's truth. No `serve`, no dependency, no
browser — and the same answer on any machine.

### A room with no `data-part`

Say so plainly. `get_room` carries a note — `This room's index.html marks no data-part, so
no promise is anchored to an element.` — and `resolve_part` returns `found: false` with the
note and the list of parts that *do* exist (usually empty). A promise with no `part` is still
listed by `list_behaviours`; it just draws no marker.

## Example

A client's first call is the handshake, then the tools it wants:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"resolve_part","arguments":{"room":"sign-in","part":"submit"}}}
```

The result's `structuredContent` is the payload (the same object, as text, is in `content`):

```json
{
  "room": "sign-in",
  "part": "submit",
  "found": true,
  "element": {
    "tag": "button",
    "selector": "button[data-part=\"submit\"]",
    "outerHTML": "<button data-part=\"submit\">Sign in</button>",
    "text": "Sign in",
    "line": 52
  },
  "styles": {
    "mode": "static",
    "computed": false,
    "layer": { "source": "design.css", "tokens": { "--color-accent": "#2563eb" } },
    "stylesheets": [{ "href": "../../design.css", "path": "design.css", "exists": true }]
  }
}
```

## Boundaries

- **The files are canonical.** MCP is a rendering, never a store. Editing a room updates
  both the UI and this server, because both derive from the same parsers.
- **Local and quiet.** A stdio process that reaches nothing on its own. The design layer
  never reads the application code — the same rule as everywhere else.
- **No `serve`.** It runs beside the tool, not through it. `render_room` reports staleness
  with the CLI's own rule (`core/rooms.ts`) and names the command; it does not render, because
  the server is read-only.
