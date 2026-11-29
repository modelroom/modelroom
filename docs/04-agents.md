# Working with your agent

modelroom does not bundle a model and does not own a chat product. It is the **design layer**
and the viewer: you run the agent you already use — OpenCode, Claude Code, Codex, or any CLI
— against the layer's files, and modelroom shows the result as a framed mock with callouts.

The agent edits the room's files. The browser never writes one. That is the whole division:
the tool renders and prints; the agent owns the branch, the commit and the pull request.

## What the agent needs to know

The layer ships three skills, and `init` writes them to `modelroom/.agents/skills/` — the
portable location OpenCode and Claude Code both read (OpenCode also reads its own
`.opencode/skills/`):

| Skill | When | What it does |
|---|---|---|
| `read-modelroom` | before changing or implementing a room | `render` (idempotent), then read the docs **and the picture** |
| `create-modelroom-pr` | when a change is ready to review | `render`, commit the room's files together, open a PR with the image, the context and the BEHAVIOUR |
| `manage-modelroom-rooms` | a room is added, renamed or removed | use the CLI so the unique name and its references move together |

They lean on two commands:

```
modelroom render <room>            # bring the snapshot up to date
modelroom render <room> --check    # prove the pixels did not move (CI gate)
modelroom pr-body <room>           # the description's material, as markdown
```

`modelroom update` refreshes the skills and `AGENTS.md` — the files modelroom generated —
and never `DESIGN.md`, a room or `modelroom.json`. Upgrading is a person's decision: when
`serve`, the dashboard or `doctor` says a newer modelroom exists, name the command and leave
it there — modelroom does not install anything, and neither should an agent.

## Behaviour, anchored to the artifact

The one convention an agent writing a room has to hold is the callout. A promise may name an
element, and the element carries the hook:

```gherkin
# rooms/sign-in/BEHAVIOUR.md
@sign-in-1 part=submit "Checks the details and signs in"
Scenario: correct credentials
```

```html
<!-- rooms/sign-in/index.html -->
<button data-part="submit">Sign in</button>
```

The tool draws a numbered marker on the element and the callout in a bubble; hovering either
the marker or its row in the rail lights the other. `part` and the callout are optional, and
`modelroom check` warns when a `part` has no matching `data-part`, when two elements share
one, and fails on a name that is not a lowercase slug. `docs/02-convention.md` has the
grammar.

## Scoping the agent

The layer's `AGENTS.md` tells the agent what it may write: the room's four files, and nothing
outside `rooms/`. An agent that can be scoped on its side should be — for example with
OpenCode `permissions`:

```yaml
# modelroom/.opencode/agents/design.md
permissions:
  - { action: "*", resource: "*", effect: deny }
  - { action: read, resource: "rooms/*", effect: allow }
  - { action: edit, resource: "rooms/*", effect: allow }
  - { action: glob, resource: "*", effect: allow }
  - { action: grep, resource: "*", effect: allow }
  - { action: external_directory, resource: "*", effect: deny }
```

That is what makes "the design layer never reads the application" enforceable rather than
aspirational: the agent runs with its working directory at the layer root (`modelroom/`), and
the tool serves only that tree under `/files/...`.

## The design system, and MCP

A room is drawn from the project's design system, and an agent often reads that design system
through its **MCP server** — component and token lookups instead of guessing. The layer keeps
the two halves apart:

- `DESIGN.md` names the design system, where its truth lives, and the MCP server that carries
  it. It is the project's file; `update` never touches it.
- When the rooms are drawn *with* that system, the layer keeps one copy of it — `vendor/` for
  third-party files and the layer's own shared CSS beside it — and a room links the copy by
  relative path, so it renders offline and travels with the layer. `DESIGN.md` names the copy
  and the version it was taken from; `docs/02-convention.md` ("The design system, shared
  once") has the rules. A room never installs a framework of its own.
- The server itself is configured in the agent's own config — `opencode.json` for OpenCode,
  `.mcp.json` for Claude Code, and so on. There is no portable MCP file across agents. Keep
  secrets in the environment and out of the committed file.

The shipped `read-modelroom` skill carries the *how*: read `DESIGN.md`, use the design
system's MCP tools before writing markup, and read the vendored copy the room links when
there is one.

## The snapshot and the pull request

A room's reviewable output is the docs and the snapshot `index.png`, not the markup. An agent
that only reads `index.html` is reading half the room. Bring the snapshot up to date, commit
the room's files together, and open the PR with the image, the context and the BEHAVIOUR.
Merge with **Squash and Merge**: the snapshot is a binary under a fixed name, so the branch
holds one per revision, and squashing leaves main with a single current image. The full
reasoning is in `05-preview-images.md`.

**modelroom never touches git or `gh`.** It renders and prints; the agent owns the branch,
the commit and the pull request. That is the same line the rest of the design layer holds:
the tool stays inside `rooms/` and hands the rest over.
