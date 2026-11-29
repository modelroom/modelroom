# AGENTS.md — working on modelroom itself

This repository is both the **npm package** (`modelroom`, a local server + workspace) and the
**home of the convention**. Two audiences have documentation; keep them apart:

| Audience | Lives in |
|---|---|
| People/AI **using** modelroom | `README.md`, `docs/` |
| People/AI **changing** modelroom | this file |

## Layout

Five directories say where code runs. `bin/` and `server/` are Node, `client/` is the
browser, `core/` is the model the CLI and the server share, and `shared/` is the vocabulary
both sides of the wire agree on — safe to import from anywhere, so it may not touch `node:`
or the DOM. `test/unit/boundaries.test.mjs` holds the layers to that; it is the rule, not
just a picture of it.

```
bin/modelroom.ts        CLI: serve | init | add | rename | remove | check | doctor
bin/lint.ts             the convention checks behind `check`
bin/prompt.ts           the one interactive prompt: `init`'s language question
bin/langchoice.ts       flag · config · environment → the language `init` uses, and why
server/http.ts          HTTP + SSE + static + the room-operation API
server/artifact.ts      HTML → PNG (Playwright, dynamically imported; scratch in stateDir)
server/thumbs.ts        keeps every room's snapshot current (serial, idempotent)
core/config.ts          config and state: modelroom.json + .modelroom/state.json
core/device.ts          devices: the built-ins, the project's names, per-room resolution, the frame
core/behaviour.ts       the BEHAVIOUR.md parser: a promise, its `part` and its callout
core/manifest.ts        the consumer's package.json, edited minimally (`npm run modelroom`)
core/project.ts         how this project runs modelroom: its command, and how it updates
core/update.ts          is there a newer modelroom? one cached registry GET, never a write
core/rooms.ts           room discovery, status parsing, the snapshot staleness rule
core/facets.ts          facets, filters, search built from the records
core/frontmatter.ts     frontmatter read/write, reserved keys
core/locale.ts          environment/OS language detection
core/pkg.ts             where the package lives (source or dist)
core/templates.ts       what `init` and `add` write: template lookup, English fallback
core/roomrefs.ts        what a room reference is: the pure rename rules
core/roomops.ts         create, rename and remove a room — shared by CLI and server
i18n/lang.ts            Lang = 'en' | 'ja' (browser-safe)
i18n/catalog.ts         the one catalog, shared by CLI, server and UI
client/                 the tool's UI source (React + Mantine)
  theme.ts              the Mantine theme: colour ramps, radii, fonts
  components/           shared panels and pieces
    RoomSurface.tsx     the room's one surface: framed preview + rail
    PreviewStage.tsx    device toolbar + iframe host + overlay wiring
    DeviceFrame.tsx     the CSS browser / phone / tablet chrome
    BehaviourOverlay.tsx  numbered markers + speech bubbles
    BehaviourList.tsx   the rail's promise list
    SpecBox.tsx         a compact, scrollable rendered doc
    RoomRail.tsx        brief · spec · behaviour, stacked
    RoomPreview.tsx     the dashboard's right-hand preview drawer
    AddRoomDialog.tsx   create a room (dashboard) — name field with ✓/✘
    RenameRoomDialog.tsx  rename a room (room header)
    DeleteRoomDialog.tsx  the GitHub-style delete confirm (type the name)
    UpdateNotice.tsx    a newer modelroom: the dashboard badge
  dashboard/            the room list and its facet filters
    FacetFilter.tsx     the filter control (MultiSelect, or Combobox + virtualizer)
  room/                 the room app
    RoomApp.tsx         the room: its header, and the surface
    RoomActions.tsx     the room header's pencil and ⋯ menu (rename · delete)
  kit.tsx               the component workshop (`web/kit.html`)
  main.tsx              the one entry: the apps, picked from the shell's `data-app`
  lib/api.ts            everything the UI asks of the server, typed once
  lib/roomname.ts       the browser's copy of the name rule (dashboards' ✓/✘)
  modelroom.css         Mantine's stylesheet + the tool's own extras → web/modelroom.css
scripts/build-client.mjs  esbuild → web/assets/app.js (generated)
scripts/verify-ui.mjs   browser pass: console, axe, the filter, screenshots
scripts/readme-shots.mjs  the README's pictures, driven by the UI pass → docs/images/
web/                     the tool's UI, as served (shells committed; bundle and css generated)
web/assets/app.js        the built bundle; never edited by hand
web/*.html               the three shells: `data-app` + the bundle, nothing else
templates/<lang>/       what `modelroom init` writes (en, ja)
templates/<lang>/AGENTS.md  the layer's agent instructions (design layer)
templates/<lang>/DESIGN.md  the layer's design rules; project-owned, never refreshed by `update`
templates/<lang>/skills/ the three skills `init` drops into `.agents/skills/`
templates/<lang>/example/rooms/  the demo room, per language (this repo serves the en one)
templates/modelroom.json  shared config template with {{rooms}}/{{state}}/{{lang}}
test/                   vitest: unit + one end-to-end pass over the server
docs/                   the convention, the CLI, agents
docs/images/            the README's screenshots, committed (generated by the UI pass)
```

## Commands

```bash
npm test                 # unit + e2e (the e2e starts the server on a free port)
npm start                # = node bin/modelroom.ts serve
npm run build            # server (tsc) + UI bundle + CSS
npm run build:client     # rebuild web/assets/app.js after touching client/**
npm run dev:client       # the same, watching
npm run build:css        # rebuild web/modelroom.css after touching web/*.html or client/modelroom.css
npm run dev:css          # the same, watching
npm run typecheck        # bin · server · core · i18n · api + client
npm run verify:ui        # Chromium pass: console, axe, the filter, screenshots — and docs/images/
npm run doctor           # (via bin) check the local setup
```

There is **no build step for users**: `npm run prepare` builds `web/modelroom.css` and
`web/assets/app.js` on `npm install`, and the published tarball ships them prebuilt, so
`npx modelroom` needs no build. They are **not committed** — a change to the markup, the
components or the styles rebuilds them (`npm run build`), and the source is what a review
reads. `serve` and `doctor` say so when a checkout was never installed.

## Rules

1. **No new runtime dependencies.** `dependencies` stays empty. The tool's libraries
   (React, Mantine, @tanstack/react-virtual, markdown-it, lucide) are
   devDependencies bundled into `web/assets/app.js`; anything optional
   (Playwright) is dynamically imported and degrades.
2. **The shipped artifacts stay plain.** Every `index.html` under `templates/` — the blank
   `templates/<lang>/room/` and the example rooms in `templates/<lang>/example/rooms/` —
   uses plain HTML and CSS: no framework, no CDN, no web fonts, no build step. They are the
   start of a new layer and must render with no network. A project that adopts a design system
   may vendor it once at the layer root and link it from its rooms — that is part of the
   convention (`docs/02-convention.md`, "The design system, shared once"), and it is *not*
   how the templates ship: they show the plain case on purpose.
3. **The tool UI is React + Mantine, and nothing else.** Use the component Mantine ships;
   style it with props, the Styles API or a class in `client/modelroom.css`. Do not add a
   second component library, a utility-class layer, or a bespoke control where Mantine has
   one. Every page is a shell that loads the same bundle; the CSS and bundle are build
   output, not committed.
4. **Server-rendered HTML is never modified.** `/files/...` must stay byte-identical to disk.
   Never inject scripts into served content; the tool's own UI lives in `web/`.
5. **The design layer never reads the application.** Do not add features that read code
   outside `root`/`rooms`. `withinRoot()` in `server/http.ts` is the guard; keep it strict.
6. **The HTTP API writes the rooms the UI asks for, and nothing else.** `POST /api/rooms`,
   `/api/rooms/rename` and `/api/rooms/remove` create, rename and delete a room with
   `core/roomops.ts` — the same code `add`/`rename`/`remove` run — so a room made in the
   browser is byte-identical to one made with the CLI. `GET /api/doc` reads a doc; there is
   no write route (the browser never writes a room). Everything else answers 403 or 404. The
   server is local only (`127.0.0.1`), and that is what makes the room writes safe; nothing
   else widens the surface. The one other file the server puts on disk is a room's snapshot
   (`<artifact>.png`), written by the renderer next to the artifact it belongs to — never by
   a request.
7. **Docs are English.** Keep the tone plain: what it is, what it is not, how to run it.
8. **User-facing text goes through `t()`.** The catalog is `i18n/catalog.ts`; `en` is the
   source of truth and `ja` must satisfy its type, so a missing translation is a type
   error. Templates live in `templates/<lang>/`; generated frontmatter keys, `status`
   values, promise ids and `data-part` names stay in English whatever the prose language. The
   workshop (`/web/kit.html`) uses the same catalog, not a second one.
9. **A layer imports only its neighbours.** `i18n/` touches neither `node:` nor any package;
   `client/` imports only `i18n/` and itself, never `server/` or `core/`; `server/` and
   `bin/` never import `client/`. `test/unit/boundaries.test.mjs` fails when an import
   crosses a line.

## The tool UI (`client/`)

- **One entry, one bundle.** `client/main.tsx` renders the app the shell asks for
  (`data-app` = room | dashboard | kit), so nothing is shipped twice and a page is a shell
  plus one script. `scripts/build-client.mjs` is the only build; it writes
  `web/assets/app.js`.
- **One design system: Mantine, and its tokens are in `client/theme.ts`.** The theme is
  installed once in `client/main.tsx` (`MantineProvider` + `theme` +
  `cssVariablesResolver`). The switch is `data-mantine-color-scheme` on `<html>`, set
  before paint by a script in each shell. `client/modelroom.css` holds what is not a
  component: scrollbars, the panel handles, the device frames and callouts, and the
  highlight.js palette. A new surface uses Mantine's components and CSS variables — there is
  no second component library and no utility-class layer.
- **A room is one surface.** `client/components/RoomSurface.tsx` is the framed preview
  (`PreviewStage`) beside the rail (`RoomRail`); the dashboard's preview drawer
  (`RoomPreview.tsx`) shows the same surface `compact`. `PreviewStage` hosts the artifact in
  an iframe wrapped by `DeviceFrame` (the CSS chrome), and overlays `BehaviourOverlay`. The
  device picker, the frame and fit toggles live in the stage's toolbar.
- **The callouts are anchored by name.** `core/behaviour.ts` parses `BEHAVIOUR.md`; a promise
  with a `part` is drawn as a numbered marker on the artifact's `data-part` element, with the
  callout in a speech bubble. `RoomSurface` lifts the active/hovered promise so a marker and
  its rail row light each other up. The overlay never touches the iframe's document — it
  reads `getBoundingClientRect()` and guards every `contentDocument` access.
- **The docs are read-only.** The agent edits the room's files; the UI renders them in small
  scrollable boxes (`SpecBox`, the brief, the behaviour list). There is no editor, no
  autosave, no diff, and no write route: the browser never writes a room.
- **Panels are panels.** The room surface uses `react-resizable-panels`
  (`client/components/Split.tsx`). Mantine ships no split pane; the library is on the 4.x
  line — the components are `Group`, `Panel` and `Separator`, the orientation prop is
  `orientation`, and panel sizes with no unit are percentages.
- **The filter earns its two paths.** `client/dashboard/FacetFilter.tsx` renders Mantine's
  `MultiSelect`/`Select` up to 500 candidates, and a `Combobox` +
  `useVirtualizedCombobox` + `@tanstack/react-virtual` past that. The count gate lives in
  `SYNC_LIMIT`; the matching rule is `client/dashboard/filter.ts` and is unit-tested.
- **The server's shapes are written twice.** `client/lib/api.ts` types every call by hand and
  nothing checks it against the server — only the e2e pass holds a few fields.
  `BehaviourPromise` is re-declared there because `client/` may not import `core/`.
- **The markdown is escaped.** markdown-it runs with `html: false`, so a doc or a reply can
  never inject markup into the tool; links get `target="_blank"` and `rel="noopener"`.
- **Rooms are made through the CLI's own code, not a second path.** The add button on the
  dashboard and the pencil/⋯ menu in a room header (`client/room/RoomActions.tsx`) open the
  dialogs in `client/components/`; those call `/api/rooms*`, and the server runs
  `core/roomops.ts` — the same code `modelroom add|rename|remove` run. The name rule is
  written twice: `core/roomrefs.ts` decides, `client/lib/roomname.ts` mirrors it so the field
  can show ✓/✘ while you type, and the server still refuses on submit. The delete dialog is
  the GitHub-style confirm — it shows the room, warns about the rooms that still point at it,
  and only enables the button once the name is typed back (`--force` becomes "delete anyway").
- **The workshop is the review surface.** A change to a primitive or a panel state should be
  visible at `/web/kit.html` without opening a room — the device frames, a callout, the spec
  box and the behaviour list all have a section. That is the Storybook, without the
  dependency tree.

## Decisions that must not drift

- `SPEC.md` holds only what the artifact cannot show. Visible things belong to the artifact.
- A statement lives in one file; other files reference it by id.
- A behaviour callout is anchored by name — a promise's `part` and the artifact's
  `data-part` — never by coordinates. The png is the screen alone; the tool draws the
  callouts from `BEHAVIOUR.md`.
- The layer declares what it makes with `kind` (`mock` | `prototype` | `wireframe`), and
  `mock` is the default. A room reads as a mock, not as a production screen.
- Files are named for what they are (`BRIEF`, `SPEC`, `BEHAVIOUR`) — no prefixes, no
  role names, no tool names.
- Scope is expressed by the directory (product → flow → room), not by the filename.
- `Status:` in a room's brief drives the badge. `adopted` is a human decision.
- A room's snapshot (`<artifact>.png`, so `index.png`) is a deliverable, not a cache: a
  fixed name, overwritten in place, committed next to the artifact, and reviewed on the
  pull request. Rendering is idempotent: a room renders when its artifact (or a doc that
  names its device) moved after the last render, an unchanged render writes nothing, and
  that render is recorded in local state — never in the png's mtime, which is the promise
  the state protects. The how and the why are in `docs/05-preview-images.md`.
- The update notice is a note, never an update. One GET to the registry, at most once a day
  (cached in local state), two seconds to give up, silent when it fails, and off with
  `MODELROOM_NO_UPDATE_CHECK`. It never blocks a start, never fails a command, and never
  writes the consumer's `package.json` or lockfile — it prints the command and stops there.

## Commits

Small, one purpose each. Say what changed and why in the body; behaviour changes deserve a
line in the PR/commit body about the trade-off.
