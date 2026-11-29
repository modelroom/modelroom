// modelroom — the text, in every language it ships.
//
// One catalog for the CLI, the server and the tool UI: a phrase lives in one
// place, and a missing translation is a type error. The catalogs are plain data
// so the browser bundle can import them without pulling Node into the UI.

import type { Lang } from './lang.ts';

export type { Lang };

export const en = {
  // ── CLI ────────────────────────────────────────────────────────────────────
  'cli.usage': `modelroom {version} — a full-scale model room for UI

usage
  modelroom [serve] [--port 4321] [--host 127.0.0.1] [--open] [--lang en|ja]
  modelroom mcp
  modelroom init [<room>] [--dir rooms] [--lang en|ja] [--force] [--skip-install] [--no-script]
  modelroom add <room> [--title "Sign in"]
  modelroom rename <old> <new> [--dry-run] [--force]
  modelroom remove <room> [--yes] [--dry-run] [--force]
  modelroom update [--dry-run]
  modelroom check [--json] [--strict]
  modelroom doctor
  modelroom render [<room>] [--all] [--check] [--force] [--device <name>]
  modelroom pr-body <room> [--image-url <url>]
  modelroom --version | --help

A room is one screen: modelroom/rooms/<name>/ with BRIEF.md, SPEC.md,
BEHAVIOUR.md and an artifact. The artifact's png is the room's snapshot: it is
rendered next to it and committed, so a reviewer reads the picture.
Config lives in modelroom/modelroom.json; local state in .modelroom/state.json
(git-ignore it).
\`init\` asks which language when it runs at a terminal; \`--lang en|ja\` answers it
without asking.`,
  'cli.error.unknownCommand': 'unknown command: {cmd}',
  'cli.error.invalidLang': 'unsupported language: {lang} (use en or ja)',
  'cli.serve.rooms': '  rooms    {rooms}',
  'cli.serve.roomsNone': '(none yet — try: {cli} init hello)',
  'cli.serve.artifacts': '  Artifacts are served unmodified — the design layer is read-only.',
  'cli.serve.ctrlC': '  Ctrl+C to stop',
  'cli.serve.update': '  update   modelroom {latest} is available — {command}',
  'cli.doctor.update': 'update available: modelroom {latest} (you have {current}) — {command}',
  'cli.doctor.updateCurrent': 'modelroom {current} is the latest',
  'cli.doctor.updateUnknown': 'update check: could not reach the registry',
  'cli.doctor.updateOff': 'update check: off ({env})',
  'cli.serve.noUi': 'the built UI is missing — run npm install, or npm run build:client',
  'cli.doctor.ui': 'built UI: web/assets/app.js',
  'cli.doctor.uiMissing': 'built UI: missing (run: npm install, or npm run build:client)',
  'cli.serve.portInUse': 'port {port} is in use — pass --port <n>',
  'cli.init.skip': 'skip  {label} (exists)',
  'cli.init.created': 'created in {dir}:',
  'cli.init.next': 'next',
  'cli.init.nextCmd': '  {cli}',
  'cli.init.nextOpen': '  open http://127.0.0.1:{port}/rooms/{room}',
  'cli.init.gitignore': '.gitignore (+ {path})',
  'cli.init.script': 'package.json (+ scripts.{name} = "{value}")',
  'cli.init.scriptInvalid': 'package.json could not be read as JSON — leaving it alone',
  'cli.init.scriptBadScripts': 'package.json "scripts" is not an object — leaving it alone',
  'cli.init.deps': 'dependencies  {spec} ({pm})',
  'cli.init.depsSkipped': 'dependencies  skipped (--skip-install)',
  'cli.init.depsFailed':
    'could not install {spec} with {pm} — "{script}" falls back to the remote command until you run: {command}',
  'cli.init.language': 'language  {lang} ({source})',
  'cli.init.languageSource.flag': '--lang',
  'cli.init.languageSource.config': 'modelroom.json',
  'cli.init.languageSource.prompt': 'chosen',
  'cli.init.languageSource.env': 'environment',
  'cli.init.languageSource.default': 'default',
  'cli.init.languageAuto': 'detected automatically — pass --lang en|ja to pin it',
  'cli.init.promptLang': 'language',
  'cli.init.promptKeep': 'keep automatic',
  'cli.init.legacy': 'existing config at {path}; keeping the old layout',
  'cli.check.issue': '{level}  {where}  {code}  {message}',
  'cli.check.summary': '{rooms} room(s), {errors} error(s), {warnings} warning(s)',
  'cli.check.level.error': 'FAIL',
  'cli.check.level.warn': 'warn',
  'cli.doctor.node': 'node {version} (needs >= 22.18)',
  'cli.doctor.root': 'root exists: {path}',
  'cli.doctor.roomsDir': 'rooms dir exists: {path}',
  'cli.doctor.rooms': 'rooms found: {rooms}',
  'cli.doctor.roomsNone': 'rooms found: none',
  'cli.doctor.config': 'config: {path}',
  'cli.doctor.configDefaults': 'config: modelroom.json (defaults in use)',
  'cli.doctor.state': 'state: {path}',
  'cli.doctor.lang': 'language: {lang}',
  'cli.doctor.agents': 'agent instructions: {path}',
  'cli.doctor.agentsMissing': 'agent instructions: missing ({path})',
  'cli.doctor.design': 'design rules: {path}',
  'cli.doctor.designMissing': 'design rules: missing ({path})',
  'cli.doctor.playwright': 'png rendering (playwright): available',
  'cli.doctor.playwrightMissing': 'png rendering (playwright): not installed (optional)',
  'cli.doctor.room': 'room {room}: {detail}',
  'cli.doctor.roomDocsOk': 'docs ok',
  'cli.doctor.roomMissing': 'missing {docs}',
  'cli.doctor.noArtifact': ', no {artifact}',
  'cli.doctor.bothConfigs':
    'both modelroom.json and modelroom/modelroom.json exist; the root one wins',
  'cli.doctor.agentBlock':
    'config {path}: the "agent" block is ignored — modelroom no longer runs an agent, so the key can be removed',
  'cli.doctor.allGood': 'all good',
  'cli.doctor.problems': '{count} problem(s)',
  'cli.doctor.optional': ' (optional)',
  'cli.doctor.snapshot': 'room {room}: snapshot {png}',
  'cli.doctor.snapshotStale':
    'room {room}: snapshot {png} is older than the artifact (run: {cli} render)',
  'cli.render.updated': 'render  {room}  {file}  ({device})',
  'cli.render.unchanged': 'ok      {room}  (unchanged, {device})',
  'cli.render.same': 'ok      {room}  (snapshot matches, {device})',
  'cli.render.differs': 'stale   {room}  (snapshot no longer matches {artifact}, {device})',
  'cli.render.error': 'error   {room}  {message}',
  'cli.render.noRoom': 'no such room: {room}',
  'cli.render.unknownDevice': 'unknown device: {device} — use one of {devices}',
  'cli.render.summary': '{rooms} room(s): {written} written, {same} unchanged',
  'cli.render.checkSummary': '{count} snapshot(s) out of date',
  'cli.render.upToDate': 'snapshots are up to date',
  'cli.render.needsTarget': 'name a room, or pass --all',
  'cli.pr.snapshot':
    '**Snapshot:** `{path}` — review the picture under Files changed (the png diff).',
  'cli.pr.behaviour': '## Behaviour',

  // ── rooms ──────────────────────────────────────────────────────────────────
  'cli.room.noConfig': 'no modelroom config here — run: {cli} init',
  'cli.room.needsName': 'name a room: {cli} {verb} <room>',
  'cli.room.needsRename': 'name two rooms: {cli} rename <old> <new>',
  'cli.room.invalidName':
    'invalid room name: {room} — use lowercase letters, digits, dot, dash or underscore',
  'cli.room.exists': 'a room named {room} already exists',
  'cli.room.caseExists': 'a room named {name} already exists (differs only by case)',
  'cli.room.sameName': '{room} is already that name',
  'cli.room.created': 'created room {room}:',
  'cli.room.next': 'next: {cli} (or open http://127.0.0.1:{port}/rooms/{room})',
  'cli.room.renamed': 'renamed {from} → {to}',
  'cli.room.rewrite': 'rewrite  {file}  ({count} reference(s))',
  'cli.room.dryRun': '(dry run — nothing was written)',
  'cli.room.serveRunning': 'modelroom serve is running (pid {pid}) — stop it, or pass --force',
  'cli.room.referenced': 'room {room} is referenced by {rooms} — pass --force to remove it anyway',
  'cli.room.wouldRemove': 'would remove room {room}',
  'cli.room.confirm': 'removing a room cannot be undone (git is the only way back) — pass --yes',
  'cli.room.removed': 'removed room {room}',
  'cli.room.forcedRefs': 'these rooms still reference it: {rooms} — fix them',
  'cli.update.same': 'ok       {file}  (unchanged)',
  'cli.update.changed': 'update   {file}',
  'cli.update.dry': 'update?  {file}',
  'cli.update.summary': '{changed} file(s) refreshed, {same} already current',

  // ── lint / frontmatter ─────────────────────────────────────────────────────
  'lint.reserved-type': '{key} must be {allowed}, got {got}',
  'lint.or': 'or',
  'lint.tags-shape': 'tags must be a flat list of strings',
  'lint.synonym': '{key} duplicates {canonical} — keep one',
  'lint.no-frontmatter': 'no frontmatter — add title, summary and tags',
  'lint.h1-title': 'H1 "{h1}" differs from title "{title}"',
  'lint.variant': '{key}: {values} — same value, different spelling',
  'lint.superseded-missing': 'superseded_by points to a room that does not exist: {target}',
  'lint.nested': 'nested values are not supported — keep frontmatter flat',
  'lint.syntax': 'not a key: value line — {line}',
  'lint.duplicate-key': 'duplicate key: {key}',
  'lint.unterminated': 'unterminated frontmatter',
  'lint.unknown-device': 'device "{device}" is not defined — use one of {devices}',
  'lint.next-missing': 'next points to a room that does not exist: {target}',
  'lint.next-cross-app': 'next crosses apps: {target} is in "{targetApp}", not "{app}"',
  'lint.part-missing': 'promise {id} names part "{part}", which no data-part marks in the artifact',
  'lint.part-duplicate': 'two elements share data-part "{part}"',
  'lint.part-name': 'data-part "{part}" is not a lowercase slug (a-z, 0-9, -)',

  // ── server ─────────────────────────────────────────────────────────────────
  'server.noRooms': 'no rooms',
  'server.docName': 'name must be one of {docs}',
  'server.room.invalidName': 'a room name is a lowercase slug (a-z, 0-9, ., -, _)',
  'server.room.exists': 'room {name} already exists',
  'server.room.caseExists': 'room {name} differs only by case',
  'server.room.sameName': 'the new name is the same as the old',
  'server.room.referenced': 'referenced by {rooms}',
  'server.alreadyRendering': 'already rendering',
  'server.unknownDevice': 'unknown device: {device} — use one of {devices}',
  'server.badBodyRead': 'request body could not be read',
  'server.bodyObject': 'body must be a JSON object',
  'server.bodyJson': 'body must be valid JSON',
  'server.badRequest': 'bad request',
  'server.internal': 'internal error',
  'server.artifactNotFound': 'artifact not found: {path}',
  'server.changed': 'changed: {file}',
  'server.rendering': '{room}: rendering {file}…',
  'server.rendered': '{room}: {file} updated',
  'server.renderUnchanged': ' (unchanged)',
  'server.renderFailed': 'could not render the artifact',
  'server.installHint':
    'PNG rendering needs Playwright:\n  npm install --include=dev playwright && npx playwright install chromium\n(modelroom works without it — the room just has no thumbnail.)',

  // ── common UI ──────────────────────────────────────────────────────────────
  'common.rooms': 'Rooms',
  'common.refresh': 'refresh',
  'common.copied': 'copied',
  'common.cancel': 'cancel',
  'common.ready': 'ready',
  'common.reconnecting': 'reconnecting…',
  'common.preview': 'Preview',
  'common.filter': '{name} filter',
  'common.themeLight': 'Light theme',
  'common.themeDark': 'Dark theme',

  // ── the mock room: preview · brief · spec · behaviour ──────────────────────
  'room.mock': 'mock',
  'room.prototype': 'prototype',
  'room.wireframe': 'wireframe',
  'brief.title': 'Brief',
  'brief.keyPoints': 'Key points',
  'brief.tags': 'Tags',
  'brief.updated': 'Updated',
  'spec.title': 'Spec',
  'behaviour.title': 'Behaviour',
  'behaviour.empty': 'No promises yet.',
  'behaviour.noPart': 'no part',
  'preview.device': 'Device',
  'preview.frame': 'Frame',
  'preview.fit': 'Fit',
  'preview.openRaw': 'Open raw',
  'preview.makePng': 'Make png',
  'preview.maximize': 'Maximize',
  'preview.minimize': 'Minimize',
  'preview.noArtifact': 'No artifact yet — {artifact}.',
  'mode.label': 'View',
  'mode.mock': 'Mock',
  'mode.spec': 'Spec',

  // ── dashboard ──────────────────────────────────────────────────────────────
  'dashboard.search': 'Search rooms, docs, tags…  ( / )',
  'dashboard.searchLabel': 'Search rooms',
  'dashboard.reload': 'Reload the room list',
  'dashboard.archived': 'archived ({count})',
  'dashboard.nothingMatches': 'Nothing matches',
  'dashboard.noRooms': 'No rooms yet',
  'dashboard.noRoomsHint':
    'A room is one screen: rooms/<name>/ with BRIEF.md, SPEC.md, BEHAVIOUR.md and an artifact.',
  'dashboard.noThumb': 'no thumbnail yet',
  'dashboard.noArtifact': 'no artifact yet',
  'dashboard.openRoom': 'Open room',
  'dashboard.thumbStale': 'snapshot out of date',
  'dashboard.roomsCount': 'rooms {total}',
  'dashboard.roomsFiltered': '{visible} / {total}',
  'dashboard.archivedBadge': 'archived',
  'dashboard.behavioursOne': '{count} behaviour',
  'dashboard.behavioursOther': '{count} behaviours',
  'dashboard.searchBadge': 'search: {query}',
  'dashboard.clearAll': 'clear all',
  'dashboard.clearSearch': 'Clear search and filters',
  'dashboard.loosen': 'Loosen a filter, or search for something else.',
  'dashboard.sort': 'Sort',
  'dashboard.sortUpdated': 'Updated',
  'dashboard.sortName': 'Name',
  'dashboard.view': 'View',
  'dashboard.viewGrid': 'Grid',
  'dashboard.viewFlow': 'Flow',
  'dashboard.appAll': 'All',
  'dashboard.appNone': 'unassigned',
  'dashboard.flowEmpty': 'No transitions yet — add next: <room> to a room’s frontmatter.',
  'dashboard.flowHint': 'The main flow — each arrow is a room’s next.',

  // ── room operations — add, rename, remove ──────────────────────────────────
  'dashboard.addRoom': 'Add room',
  'dashboard.addRoomHint':
    'A room is one screen. The name becomes the directory: {prefix}/<name>/.',
  'dashboard.roomName': 'Room name',
  'dashboard.roomTitle': 'Title (optional)',
  'dashboard.roomNamePlaceholder': 'sign-in',
  'dashboard.roomTitlePlaceholder': 'Sign in',
  'dashboard.roomNameInvalid':
    'Lowercase letters, digits, dot, dash or underscore, starting with a letter or digit.',
  'dashboard.roomNameOk': 'Available',
  'dashboard.roomNameTaken': 'room {name} already exists',
  'dashboard.roomNameCase': 'room {name} differs only by case',
  'dashboard.create': 'Create',
  'dashboard.creating': 'Creating…',
  'dashboard.createFailed': 'Could not create the room.',
  'room.rename': 'Rename room',
  'room.renameHint': 'The directory name is the room. Every reference to it moves too.',
  'room.renameName': 'New name',
  'room.renameSame': 'the new name is the same as the old',
  'room.renameAction': 'Rename',
  'room.renaming': 'Renaming…',
  'room.renameFailed': 'Could not rename the room.',
  'room.menu': 'Room actions',
  'room.remove': 'Delete room',
  'room.removeHint': 'This deletes {prefix}/{name}/. It cannot be undone except from git.',
  'room.removeReferenced': 'Other rooms still point at this one: {rooms}.',
  'room.removeForce': 'Delete anyway — those references will be left broken.',
  'room.removeConfirm': 'Type {name} to confirm',
  'room.removeAction': 'Delete this room',
  'room.removing': 'Deleting…',
  'room.removeFailed': 'Could not delete the room.',
  'room.removeCreated': 'Created',
  'room.removeUpdated': 'Updated',
  'room.removeStatus': 'Status',
  'room.removeTitle': 'Title',
  'room.removeSnapshot': 'Snapshot',
  'room.removeNoSnapshot': 'none yet',

  // ── room ───────────────────────────────────────────────────────────────────
  'room.loading': 'loading room…',
  'room.cannotOpen': 'Cannot open this room',
  'room.cannotLoad': 'cannot load this room',

  // ── chat / composer ────────────────────────────────────────────────────────

  // ── docs ───────────────────────────────────────────────────────────────────
  'docs.missing': 'No {name} yet — ask the agent to write it.',

  // ── artifact ───────────────────────────────────────────────────────────────
  'artifact.title': 'Artifact',
  'artifact.backToArtifact': 'Back to this room',

  // ── the walk ───────────────────────────────────────────────────────────────
  'nav.walk': 'Walk',
  'nav.next': 'Next: {room}',

  // ── session ────────────────────────────────────────────────────────────────

  // ── parts / status ─────────────────────────────────────────────────────────

  // ── the agent's question ───────────────────────────────────────────────────

  // ── settings ───────────────────────────────────────────────────────────────

  // ── a newer modelroom ──────────────────────────────────────────────────────
  'update.title': 'Update available',
  'update.badge': 'v{latest} available',
  'update.available': 'modelroom {latest} is available — you have {current}',
  'update.command': 'Update with:',
  'update.copyCommand': 'Copy command',
  'update.hint':
    'Updating also refreshes what modelroom generated (AGENTS.md and the skills); restart the server afterwards. Your rooms and modelroom.json are left alone.',

  // ── facet ──────────────────────────────────────────────────────────────────
  'facet.any': 'any',
  'facet.noMatch': 'No value matches',
  'facet.more': '+{count} more',
  'facet.searchValues': 'search {count} values',
  'facet.searchOrPick': 'search or pick',

  // ── workshop ───────────────────────────────────────────────────────────────
  'kit.frames': 'Device frames',
  'kit.framesHint': 'The four frames, drawn in CSS: browser, tablet, phone, and the plain border.',
  'kit.callouts': 'Callouts',
  'kit.calloutsHint':
    'The numbered marker and the leader line that ties it to its row in the rail, as the room draws them over the artifact.',
  'kit.rail': 'Rail',
  'kit.railHint': 'The behaviour list and the compact spec box, side by side.',
  'kit.filter': 'Filter — the facet control',
  'kit.icons': 'Icons',
  'kit.segmented': 'SegmentedControl',
  'kit.buttons': 'Button · Badge · ActionIcon · CopyButton · Loader',
  'kit.markdownChat': 'Markdown — chat',
  'kit.markdownDoc': 'Markdown — doc preview',
  'kit.formControls': 'Form controls',
  'kit.card': 'Card / surfaces',
  'kit.split': 'Split (react-resizable-panels)',
  'kit.divider': 'Divider',
  'kit.noRooms': 'No rooms yet',
  'kit.noRoomsHint': 'A room is one screen: rooms/<name>/.',
  'kit.filterHint':
    "Mantine's provided parts: MultiSelect / Select under 500 candidates, Combobox + useVirtualizedCombobox above.",
  'kit.iconsHint':
    "lucide-react behind a name — the tool's own set, drawn at the size the caller asks for.",
  'kit.segmentedHint': 'The doc view switch: preview or diff.',
  'kit.markdownHint':
    "markdown-it with raw HTML disabled; code fences get a copy button; the rhythm is Mantine's Typography.",
  'kit.docHint': 'Frontmatter is split out by the panel, not here.',
  'kit.formHint': 'TextInput, Checkbox, Select, MultiSelect — the settings form and the facets.',
  'kit.cardHint': "The dashboard's room cards and the settings sections.",
  'kit.dialogs': 'Room dialogs — add / rename / delete',
  'kit.dialogsHint':
    'The add and rename dialogs, and the delete confirm: type the name to enable the button.',
  'kit.update': 'Update notice',
  'kit.updateHint':
    'The two states of the notice: the dashboard badge (click it) and the settings card. Nothing is installed — the command is the whole feature.',
  'kit.splitHint':
    "Mantine has no split pane; the room's columns and the docs split use this one library.",

  // ── mcp — the layer as tools, not markdown ─────────────────────────────────
  'mcp.server.title': 'modelroom — the design layer, as tools',
  'mcp.instructions':
    'The files are canonical. list_rooms, get_room and list_behaviours read the same records the room UI does; resolve_part ties a promise to the element it anchors and to the layer’s styles. Read-only: nothing here writes a room.',
  'mcp.tool.listRooms':
    'List every room with its record — title, status, tags, kind, device — and how many promises it carries.',
  'mcp.tool.getRoom':
    'One room: its record, the docs it has, its promises, and the data-part elements its artifact marks.',
  'mcp.tool.listBehaviours':
    'The promises in a room’s BEHAVIOUR.md, each with its data-part anchor, callout and scenario.',
  'mcp.tool.resolvePart':
    'Resolve a data-part to the artifact element it marks: the element’s markup, the layer’s tokens, and the stylesheets the room links.',
  'mcp.tool.getDoc':
    'Read one of a room’s docs (BRIEF.md, SPEC.md, BEHAVIOUR.md) as text, with its frontmatter split out.',
  'mcp.tool.getDesign':
    'The layer’s DESIGN.md: its text, its tokens, and the design system it names.',
  'mcp.tool.renderRoom':
    'Report whether a room’s snapshot is current, and the command that would render it. Read-only — it never writes the png.',
  'mcp.arg.room': 'The room name — a directory under the layer’s rooms directory.',
  'mcp.arg.part': 'The data-part name to resolve to an element.',
  'mcp.arg.name': 'The doc name: one of the layer’s docs (BRIEF.md, SPEC.md, BEHAVIOUR.md).',
  'mcp.resource.rooms': 'Every room and its record',
  'mcp.resource.design': 'The layer’s design rules and tokens',
  'mcp.resource.room': 'One room: record, docs, promises and marked parts',
  'mcp.resource.behaviour': 'A room’s promises and their data-part anchors',
  'mcp.resolve.note':
    'Computed styles need a layout engine and this server has none. What is returned is the element’s own markup, the layer’s tokens, and the stylesheets the room links — the sources a layout engine would read.',
  'mcp.resolve.notFound': 'No data-part="{part}" in {artifact}.',
  'mcp.resolve.noParts':
    'This room’s {artifact} marks no data-part, so no promise is anchored to an element.',
  'mcp.resolve.noArtifact': 'This room has no {artifact}, so there is no element to resolve.',
  'mcp.behaviour.empty': 'BEHAVIOUR.md declares no promises.',
  'mcp.design.missing': 'No DESIGN.md in the layer — no tokens are recorded.',
  'mcp.render.readOnly': 'modelroom mcp is read-only; it never writes the snapshot.',
  'mcp.render.stale': 'The snapshot is older than the artifact.',
  'mcp.render.current': 'The snapshot is current.',
  'mcp.error.unknownRoom': 'no such room: {room}',
  'mcp.error.unknownDoc': 'unknown doc: {name} — use one of {docs}',
  'mcp.error.unknownTool': 'unknown tool: {tool}',
  'mcp.error.missingParam': 'missing required parameter: {param}',
  'mcp.error.badRequest': 'not a JSON-RPC 2.0 request',
  'mcp.error.unknownMethod': 'method not found: {method}',
  'mcp.error.unknownResource': 'unrecognized resource: {uri}',
  'mcp.error.internal': 'internal error',
  'mcp.error.parse': 'invalid JSON',
} as const;

export type MessageKey = keyof typeof en;
export type Messages = { readonly [K in MessageKey]: string };

export const ja: Messages = {
  // ── CLI ────────────────────────────────────────────────────────────────────
  'cli.usage': `modelroom {version} — UI のためのフルスケール・モデルルーム

使い方
  modelroom [serve] [--port 4321] [--host 127.0.0.1] [--open] [--lang en|ja]
  modelroom mcp
  modelroom init [<room>] [--dir rooms] [--lang en|ja] [--force] [--skip-install] [--no-script]
  modelroom add <room> [--title "Sign in"]
  modelroom rename <old> <new> [--dry-run] [--force]
  modelroom remove <room> [--yes] [--dry-run] [--force]
  modelroom update [--dry-run]
  modelroom check [--json] [--strict]
  modelroom doctor
  modelroom render [<room>] [--all] [--check] [--force] [--device <name>]
  modelroom pr-body <room> [--image-url <url>]
  modelroom --version | --help

room は1画面です: modelroom/rooms/<name>/ に BRIEF.md、SPEC.md、
BEHAVIOUR.md、そして artifact を置きます。artifact の png は room の
スナップショットです — artifact の隣に生成・コミットし、レビュアーは
その画像を読みます。
設定は modelroom/modelroom.json、ローカル状態は .modelroom/state.json
（git-ignore してください）。
\`init\` は端末で実行すると言語を尋ねます（\`--lang en|ja\` を渡せば尋ねません）。`,
  'cli.error.unknownCommand': '不明なコマンド: {cmd}',
  'cli.error.invalidLang': '未対応の言語です: {lang}（en または ja）',
  'cli.serve.rooms': '  rooms    {rooms}',
  'cli.serve.roomsNone': '(まだありません — {cli} init hello を試してください)',
  'cli.serve.artifacts': '  artifact は無改変で配信されます — デザインレイヤーは読み取り専用です。',
  'cli.serve.ctrlC': '  停止するには Ctrl+C',
  'cli.serve.update': '  update   modelroom {latest} が利用可能です — {command}',
  'cli.doctor.update': '更新があります: modelroom {latest}（現在 {current}） — {command}',
  'cli.doctor.updateCurrent': 'modelroom {current} が最新です',
  'cli.doctor.updateUnknown': '更新チェック: registry に接続できませんでした',
  'cli.doctor.updateOff': '更新チェック: オフ（{env}）',
  'cli.serve.noUi':
    'ビルド済み UI がありません — npm install、または npm run build:client を実行してください',
  'cli.doctor.ui': 'ビルド済み UI: web/assets/app.js',
  'cli.doctor.uiMissing': 'ビルド済み UI: なし（npm install、または npm run build:client を実行）',
  'cli.serve.portInUse': 'ポート {port} は使用中です — --port <n> を指定してください',
  'cli.init.skip': 'skip  {label}（既存）',
  'cli.init.created': '{dir} に作成しました:',
  'cli.init.next': '次に',
  'cli.init.nextCmd': '  {cli}',
  'cli.init.nextOpen': '  open http://127.0.0.1:{port}/rooms/{room}',
  'cli.init.gitignore': '.gitignore（+ {path}）',
  'cli.init.script': 'package.json（+ scripts.{name} = "{value}"）',
  'cli.init.scriptInvalid': 'package.json を JSON として読めないため、そのままにしました',
  'cli.init.scriptBadScripts':
    'package.json の "scripts" がオブジェクトでないため、そのままにしました',
  'cli.init.deps': '依存      {spec}（{pm}）',
  'cli.init.depsSkipped': '依存      スキップ（--skip-install）',
  'cli.init.depsFailed':
    '{pm} で {spec} をインストールできませんでした — 自分で実行するまで「{script}」はリモートのコマンドを使います: {command}',
  'cli.init.language': '言語      {lang}（{source}）',
  'cli.init.languageSource.flag': '--lang',
  'cli.init.languageSource.config': 'modelroom.json',
  'cli.init.languageSource.prompt': '選択',
  'cli.init.languageSource.env': '環境変数',
  'cli.init.languageSource.default': '既定値',
  'cli.init.languageAuto': '自動判定しました — 固定するには --lang en|ja',
  'cli.init.promptLang': '言語',
  'cli.init.promptKeep': '自動のまま',
  'cli.init.legacy': '既存の設定 {path} があるため、旧レイアウトのままにします',
  'cli.check.issue': '{level}  {where}  {code}  {message}',
  'cli.check.summary': '{rooms} room、エラー {errors}、警告 {warnings}',
  'cli.check.level.error': 'FAIL',
  'cli.check.level.warn': 'warn',
  'cli.doctor.node': 'node {version}（>= 22.18 が必要）',
  'cli.doctor.root': 'root が存在: {path}',
  'cli.doctor.roomsDir': 'rooms ディレクトリが存在: {path}',
  'cli.doctor.rooms': 'rooms: {rooms}',
  'cli.doctor.roomsNone': 'rooms: なし',
  'cli.doctor.config': '設定: {path}',
  'cli.doctor.configDefaults': '設定: modelroom.json（既定値を使用）',
  'cli.doctor.state': '状態: {path}',
  'cli.doctor.lang': '言語: {lang}',
  'cli.doctor.agents': 'エージェント指示: {path}',
  'cli.doctor.agentsMissing': 'エージェント指示: なし（{path}）',
  'cli.doctor.design': 'デザインルール: {path}',
  'cli.doctor.designMissing': 'デザインルール: なし（{path}）',
  'cli.doctor.playwright': 'PNG 生成（playwright）: 利用可能',
  'cli.doctor.playwrightMissing': 'PNG 生成（playwright）: 未インストール（任意）',
  'cli.doctor.room': 'room {room}: {detail}',
  'cli.doctor.roomDocsOk': 'docs OK',
  'cli.doctor.roomMissing': '不足 {docs}',
  'cli.doctor.noArtifact': '、{artifact} なし',
  'cli.doctor.bothConfigs':
    'modelroom.json と modelroom/modelroom.json の両方があります。ルート側を使用します',
  'cli.doctor.agentBlock':
    '設定 {path}: "agent" ブロックは無視されます — modelroom はエージェントを実行しなくなったため、このキーは削除できます',
  'cli.doctor.allGood': 'すべて正常です',
  'cli.doctor.problems': '{count} 件の問題',
  'cli.doctor.optional': '（任意）',
  'cli.doctor.snapshot': 'room {room}: スナップショット {png}',
  'cli.doctor.snapshotStale':
    'room {room}: スナップショット {png} が artifact より古い（{cli} render を実行）',
  'cli.render.updated': 'render  {room}  {file}  ({device})',
  'cli.render.unchanged': 'ok      {room}  （変更なし、{device}）',
  'cli.render.same': 'ok      {room}  （スナップショット一致、{device}）',
  'cli.render.differs':
    'stale   {room}  （スナップショットが {artifact} と一致しません、{device}）',
  'cli.render.error': 'error   {room}  {message}',
  'cli.render.noRoom': 'room がありません: {room}',
  'cli.render.unknownDevice':
    '不明なデバイスです: {device} — {devices} のいずれかを指定してください',
  'cli.render.summary': '{rooms} room: {written} 件を書き込み、{same} 件は変更なし',
  'cli.render.checkSummary': '{count} 件のスナップショットが古い',
  'cli.render.upToDate': 'スナップショットは最新です',
  'cli.render.needsTarget': 'room を指定するか --all を付けてください',
  'cli.pr.snapshot':
    '**スナップショット:** `{path}` — 画像の差分は Files changed（png の diff）で確認できます。',
  'cli.pr.behaviour': '## ふるまい',

  // ── rooms ──────────────────────────────────────────────────────────────────
  'cli.room.noConfig': 'modelroom の設定がありません — {cli} init を実行してください',
  'cli.room.needsName': 'room 名を指定してください: {cli} {verb} <room>',
  'cli.room.needsRename': '2つの room 名を指定してください: {cli} rename <old> <new>',
  'cli.room.invalidName':
    'room 名が不正です: {room} — 小文字の英数字・ドット・ハイフン・アンダースコアを使ってください',
  'cli.room.exists': '{room} という room はすでにあります',
  'cli.room.caseExists': '{name} という room がすでにあります（大文字小文字だけの違い）',
  'cli.room.sameName': '{room} はすでにその名前です',
  'cli.room.created': 'room {room} を作成しました:',
  'cli.room.next': '次: {cli}（または http://127.0.0.1:{port}/rooms/{room} を開く）',
  'cli.room.renamed': '{from} → {to} に改名しました',
  'cli.room.rewrite': 'rewrite  {file}（参照 {count} 件）',
  'cli.room.dryRun': '（dry run — 何も書き込んでいません）',
  'cli.room.serveRunning':
    'modelroom serve が実行中です（pid {pid}） — 先に停止するか --force を付けてください',
  'cli.room.referenced': 'room {room} は {rooms} から参照されています — 削除するには --force',
  'cli.room.wouldRemove': 'room {room} を削除します',
  'cli.room.confirm': 'room の削除は元に戻せません（戻せるのは git だけ） — --yes を付けてください',
  'cli.room.removed': 'room {room} を削除しました',
  'cli.room.forcedRefs': '次の room がまだ参照しています: {rooms} — 直してください',
  'cli.update.same': 'ok       {file}（変更なし）',
  'cli.update.changed': 'update   {file}',
  'cli.update.dry': 'update?  {file}',
  'cli.update.summary': '{changed} 件を更新、{same} 件は最新',

  // ── lint / frontmatter ─────────────────────────────────────────────────────
  'lint.reserved-type': '{key} は {allowed} である必要があります（実際は {got}）',
  'lint.or': 'または',
  'lint.tags-shape': 'tags は文字列のフラットなリストである必要があります',
  'lint.synonym': '{key} は {canonical} と重複しています — どちらか1つにしてください',
  'lint.no-frontmatter': 'frontmatter がありません — title、summary、tags を追加してください',
  'lint.h1-title': 'H1「{h1}」が title「{title}」と異なります',
  'lint.variant': '{key}: {values} — 同じ値が別の綴りで書かれています',
  'lint.superseded-missing': 'superseded_by が存在しない room を指しています: {target}',
  'lint.nested': 'ネストした値は未対応です — frontmatter はフラットにしてください',
  'lint.syntax': 'key: value の行ではありません — {line}',
  'lint.duplicate-key': 'キーが重複しています: {key}',
  'lint.unterminated': 'frontmatter が閉じられていません',
  'lint.unknown-device':
    'device「{device}」は定義されていません — {devices} のいずれかを指定してください',
  'lint.next-missing': 'next が存在しない room を指しています: {target}',
  'lint.next-cross-app':
    'next が app を跨いでいます: {target} は「{targetApp}」にあり「{app}」ではありません',
  'lint.part-missing':
    '約束 {id} が part「{part}」を指していますが、artifact にその data-part がありません',
  'lint.part-duplicate': '2つの要素が data-part「{part}」を共有しています',
  'lint.part-name': 'data-part「{part}」は小文字のスラッグではありません（a-z, 0-9, -）',

  // ── server ─────────────────────────────────────────────────────────────────
  'server.noRooms': 'room がありません',
  'server.docName': 'name は {docs} のいずれかである必要があります',
  'server.room.invalidName': 'room 名は小文字のスラッグです（a-z, 0-9, ., -, _）',
  'server.room.exists': 'room {name} はすでに存在します',
  'server.room.caseExists': 'room {name} は大文字小文字だけが違います',
  'server.room.sameName': '新しい名前が元と同じです',
  'server.room.referenced': '{rooms} から参照されています',
  'server.alreadyRendering': 'すでにレンダリング中です',
  'server.unknownDevice': '不明なデバイスです: {device} — {devices} のいずれかを指定してください',
  'server.badBodyRead': 'リクエスト本文を読み取れませんでした',
  'server.bodyObject': '本文は JSON オブジェクトである必要があります',
  'server.bodyJson': '本文は有効な JSON である必要があります',
  'server.badRequest': '不正なリクエスト',
  'server.internal': '内部エラー',
  'server.artifactNotFound': 'artifact が見つかりません: {path}',
  'server.changed': '変更: {file}',
  'server.rendering': '{room}: {file} を描画中…',
  'server.rendered': '{room}: {file} を更新しました',
  'server.renderUnchanged': '（変更なし）',
  'server.renderFailed': 'artifact を描画できませんでした',
  'server.installHint':
    'PNG 生成には Playwright が必要です:\n  npm install --include=dev playwright && npx playwright install chromium\n（なくても modelroom は動きます — room のサムネイルが出ないだけです。）',

  // ── common UI ──────────────────────────────────────────────────────────────
  'common.rooms': 'Rooms',
  'common.refresh': '更新',
  'common.copied': 'コピーしました',
  'common.cancel': 'キャンセル',
  'common.ready': '準備完了',
  'common.reconnecting': '再接続中…',
  'common.preview': 'プレビュー',
  'common.filter': '{name} フィルター',
  'common.themeLight': 'ライトテーマ',
  'common.themeDark': 'ダークテーマ',

  // ── the mock room: preview · brief · spec · behaviour ──────────────────────
  'room.mock': 'モック',
  'room.prototype': 'プロトタイプ',
  'room.wireframe': 'ワイヤーフレーム',
  'brief.title': '概要',
  'brief.keyPoints': '要点',
  'brief.tags': 'タグ',
  'brief.updated': '更新',
  'spec.title': '仕様',
  'behaviour.title': 'ふるまい',
  'behaviour.empty': '約束はまだありません。',
  'behaviour.noPart': 'part なし',
  'preview.device': 'デバイス',
  'preview.frame': 'フレーム',
  'preview.fit': 'フィット',
  'preview.openRaw': '元ファイルを開く',
  'preview.makePng': 'PNG 生成',
  'preview.maximize': '最大化',
  'preview.minimize': '元に戻す',
  'preview.noArtifact': 'artifact はまだありません — {artifact}。',
  'mode.label': '表示',
  'mode.mock': 'モック',
  'mode.spec': '仕様',

  // ── dashboard ──────────────────────────────────────────────────────────────
  'dashboard.search': 'room、docs、tags を検索…（ / ）',
  'dashboard.searchLabel': 'room を検索',
  'dashboard.reload': 'room 一覧を再読み込み',
  'dashboard.archived': 'アーカイブ（{count}）',
  'dashboard.nothingMatches': '一致するものがありません',
  'dashboard.noRooms': 'room がまだありません',
  'dashboard.noRoomsHint':
    'room は1画面です: rooms/<name>/ に BRIEF.md、SPEC.md、BEHAVIOUR.md、artifact を置きます。',
  'dashboard.noThumb': 'サムネイルはまだありません',
  'dashboard.thumbStale': 'スナップショットが古い',
  'dashboard.noArtifact': 'artifact はまだありません',
  'dashboard.openRoom': 'room を開く',
  'dashboard.roomsCount': 'rooms {total}',
  'dashboard.roomsFiltered': '{visible} / {total}',
  'dashboard.archivedBadge': 'アーカイブ',
  'dashboard.behavioursOne': '約束 {count}',
  'dashboard.behavioursOther': '約束 {count}',
  'dashboard.searchBadge': '検索: {query}',
  'dashboard.clearAll': 'すべてクリア',
  'dashboard.clearSearch': '検索とフィルターをクリア',
  'dashboard.loosen': 'フィルターを緩めるか、別の言葉で検索してください。',
  'dashboard.sort': '並び替え',
  'dashboard.sortUpdated': '更新日',
  'dashboard.sortName': '名前',
  'dashboard.view': '表示',
  'dashboard.viewGrid': 'グリッド',
  'dashboard.viewFlow': 'フロー',
  'dashboard.appAll': 'すべて',
  'dashboard.appNone': '未設定',
  'dashboard.flowEmpty':
    '遷移はまだありません — room の frontmatter に next: <room> を追加してください。',
  'dashboard.flowHint': '主要なフロー — 各矢印は room の next です。',

  // ── room 操作 — 追加・改名・削除 ──────────────────────────────────────────
  'dashboard.addRoom': 'room を追加',
  'dashboard.addRoomHint':
    'room は1画面です。名前がそのままディレクトリになります: {prefix}/<name>/。',
  'dashboard.roomName': 'room 名',
  'dashboard.roomTitle': 'タイトル（任意）',
  'dashboard.roomNamePlaceholder': 'sign-in',
  'dashboard.roomTitlePlaceholder': 'Sign in',
  'dashboard.roomNameInvalid': '小文字の英数字と . - _ のみ。先頭は英数字にしてください。',
  'dashboard.roomNameOk': '使用できます',
  'dashboard.roomNameTaken': 'room {name} はすでに存在します',
  'dashboard.roomNameCase': 'room {name} は大文字小文字だけが違います',
  'dashboard.create': '作成',
  'dashboard.creating': '作成中…',
  'dashboard.createFailed': 'room を作成できませんでした。',
  'room.rename': 'room を改名',
  'room.renameHint': 'ディレクトリ名が room です。それを指す参照もすべて移動します。',
  'room.renameName': '新しい名前',
  'room.renameSame': '新しい名前が元と同じです',
  'room.renameAction': '改名',
  'room.renaming': '改名中…',
  'room.renameFailed': 'room を改名できませんでした。',
  'room.menu': 'room の操作',
  'room.remove': 'room を削除',
  'room.removeHint': '{prefix}/{name}/ を削除します。git 以外では元に戻せません。',
  'room.removeReferenced': 'この room を指している room があります: {rooms}。',
  'room.removeForce': 'それでも削除する — それらの参照は壊れたまま残ります。',
  'room.removeConfirm': '確認のため {name} を入力',
  'room.removeAction': 'この room を削除',
  'room.removing': '削除中…',
  'room.removeFailed': 'room を削除できませんでした。',
  'room.removeCreated': '作成',
  'room.removeUpdated': '更新',
  'room.removeStatus': '状態',
  'room.removeTitle': 'タイトル',
  'room.removeSnapshot': 'スナップショット',
  'room.removeNoSnapshot': 'まだありません',

  // ── room ───────────────────────────────────────────────────────────────────
  'room.loading': 'room を読み込み中…',
  'room.cannotOpen': 'この room を開けません',
  'room.cannotLoad': 'この room を読み込めません',

  // ── chat / composer ────────────────────────────────────────────────────────

  // ── docs ───────────────────────────────────────────────────────────────────
  'docs.missing': '{name} はまだありません — エージェントに書いてもらいましょう。',

  // ── artifact ───────────────────────────────────────────────────────────────
  'artifact.title': 'Artifact',
  'artifact.backToArtifact': 'この room に戻る',

  // ── 歩いた道 ───────────────────────────────────────────────────────────────
  'nav.walk': '歩いた道',
  'nav.next': '次へ: {room}',

  // ── session ────────────────────────────────────────────────────────────────

  // ── parts / status ─────────────────────────────────────────────────────────

  // ── the agent's question ───────────────────────────────────────────────────

  // ── settings ───────────────────────────────────────────────────────────────

  // ── 新しい modelroom ───────────────────────────────────────────────────────
  'update.title': '更新があります',
  'update.badge': 'v{latest} が利用可能',
  'update.available': 'modelroom {latest} が利用可能です — 現在は {current}',
  'update.command': '更新するには:',
  'update.copyCommand': 'コマンドをコピー',
  'update.hint':
    '更新すると modelroom が生成したファイル（AGENTS.md と skills）も更新されます。そのあとサーバーを再起動してください。room と modelroom.json には触れません。',

  // ── facet ──────────────────────────────────────────────────────────────────
  'facet.any': 'すべて',
  'facet.noMatch': '一致する値がありません',
  'facet.more': '他 {count} 件',
  'facet.searchValues': '{count} 件の値を検索',
  'facet.searchOrPick': '検索または選択',

  // ── workshop ───────────────────────────────────────────────────────────────
  'kit.frames': 'デバイスフレーム',
  'kit.framesHint':
    'CSS で描く4つのフレーム: ブラウザ、タブレット、スマートフォン、そして枠線のみ。',
  'kit.callouts': 'コールアウト',
  'kit.calloutsHint':
    '番号付きマーカーと、レールの行へ引くリーダー線。ルームが artifact 上に描くものと同じです。',
  'kit.rail': 'レール',
  'kit.railHint': 'ふるまいリストと、小さくスクロールする仕様ボックス。',
  'kit.filter': 'フィルター — facet コントロール',
  'kit.icons': 'アイコン',
  'kit.segmented': 'SegmentedControl',
  'kit.buttons': 'Button · Badge · ActionIcon · CopyButton · Loader',
  'kit.markdownChat': 'Markdown — チャット',
  'kit.markdownDoc': 'Markdown — ドキュメントプレビュー',
  'kit.formControls': 'フォームコントロール',
  'kit.card': 'カード / サーフェス',
  'kit.split': 'Split（react-resizable-panels）',
  'kit.divider': '区切り',
  'kit.noRooms': 'room がまだありません',
  'kit.noRoomsHint': 'room は1画面です: rooms/<name>/。',
  'kit.filterHint':
    'Mantine の部品そのまま: 候補が500以下なら MultiSelect / Select、それ以上なら Combobox + useVirtualizedCombobox。',
  'kit.iconsHint':
    '名前の後ろに lucide-react — ツール自身のアイコン一式を、呼び出し側のサイズで描きます。',
  'kit.segmentedHint': 'ドキュメント表示の切り替え: プレビューか差分。',
  'kit.markdownHint':
    'markdown-it は生の HTML を無効化。コードブロックにはコピーボタン、リズムは Mantine の Typography。',
  'kit.docHint': 'frontmatter はここではなく、パネル側で分離されます。',
  'kit.formHint': 'TextInput、Checkbox、Select、MultiSelect — 設定フォームと facet。',
  'kit.cardHint': 'ダッシュボードの room カードと設定セクション。',
  'kit.dialogs': 'room ダイアログ — 追加 / 改名 / 削除',
  'kit.dialogsHint':
    '追加と改名のダイアログ、そして削除の確認: 名前を入力するとボタンが有効になります。',
  'kit.update': '更新の通知',
  'kit.updateHint':
    '通知の状態: ダッシュボードのバッジ（クリック）と設定カード。インストールはしません — 表示するのはコマンドまでです。',
  'kit.splitHint':
    'Mantine に分割ペインはありません。room の列とドキュメントの分割はこの1つのライブラリを使います。',

  // ── mcp — レイヤーを markdown ではなくツールとして ────────────────────────
  'mcp.server.title': 'modelroom — デザインレイヤーをツールとして',
  'mcp.instructions':
    'ファイルが正です。list_rooms・get_room・list_behaviours は room UI と同じ記録を読み、resolve_part は約束を、それが指す要素とレイヤーのスタイルへ結びつけます。読み取り専用で、ここから room に書き込むことはありません。',
  'mcp.tool.listRooms':
    'すべての room を、記録（タイトル・状態・タグ・kind・デバイス）と約束の数つきで一覧します。',
  'mcp.tool.getRoom':
    'ひとつの room: 記録、持っているドキュメント、約束、そして artifact が印をつけた data-part 要素。',
  'mcp.tool.listBehaviours':
    'room の BEHAVIOUR.md にある約束を、data-part アンカー・コールアウト・シナリオつきで返します。',
  'mcp.tool.resolvePart':
    'data-part を、それが印をつけた artifact 要素へ解決します: 要素のマークアップ、レイヤーのトークン、room がリンクするスタイルシート。',
  'mcp.tool.getDoc':
    'room のドキュメント（BRIEF.md・SPEC.md・BEHAVIOUR.md）を、frontmatter を分けてテキストで読みます。',
  'mcp.tool.getDesign':
    'レイヤーの DESIGN.md: 本文、トークン、そして名指しされたデザインシステム。',
  'mcp.tool.renderRoom':
    'room のスナップショットが最新かを報告し、描画するコマンドを返します。読み取り専用 — png は書き込みません。',
  'mcp.arg.room': 'room 名 — レイヤーの rooms ディレクトリ配下のディレクトリ名です。',
  'mcp.arg.part': '要素へ解決する data-part 名。',
  'mcp.arg.name':
    'ドキュメント名: レイヤーのドキュメント（BRIEF.md・SPEC.md・BEHAVIOUR.md）のいずれか。',
  'mcp.resource.rooms': 'すべての room とその記録',
  'mcp.resource.design': 'レイヤーのデザインルールとトークン',
  'mcp.resource.room': 'ひとつの room: 記録・ドキュメント・約束・印をつけた parts',
  'mcp.resource.behaviour': 'room の約束とその data-part アンカー',
  'mcp.resolve.note':
    '計算済みスタイルにはレイアウトエンジンが必要で、このサーバーは持ちません。返すのは要素自身のマークアップ、レイヤーのトークン、room がリンクするスタイルシート — レイアウトエンジンが読むのと同じ元データです。',
  'mcp.resolve.notFound': '{artifact} に data-part="{part}" はありません。',
  'mcp.resolve.noParts':
    'この room の {artifact} は data-part を1つも印つけていないため、どの約束も要素に固定されていません。',
  'mcp.resolve.noArtifact': 'この room には {artifact} がないため、解決する要素がありません。',
  'mcp.behaviour.empty': 'BEHAVIOUR.md に約束はありません。',
  'mcp.design.missing': 'レイヤーに DESIGN.md がありません — トークンは記録されていません。',
  'mcp.render.readOnly': 'modelroom mcp は読み取り専用です。スナップショットは書き込みません。',
  'mcp.render.stale': 'スナップショットが artifact より古いです。',
  'mcp.render.current': 'スナップショットは最新です。',
  'mcp.error.unknownRoom': 'room がありません: {room}',
  'mcp.error.unknownDoc': '不明なドキュメントです: {name} — {docs} のいずれかを指定してください',
  'mcp.error.unknownTool': '不明なツールです: {tool}',
  'mcp.error.missingParam': '必須パラメータがありません: {param}',
  'mcp.error.badRequest': 'JSON-RPC 2.0 のリクエストではありません',
  'mcp.error.unknownMethod': 'メソッドがありません: {method}',
  'mcp.error.unknownResource': '不明なリソースです: {uri}',
  'mcp.error.internal': '内部エラー',
  'mcp.error.parse': '不正な JSON',
};

export const CATALOGS: Record<Lang, Messages> = { en, ja };

/** The text for one key. Unknown keys fall back to English, then to the key. */
export function t(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  const catalog = CATALOGS[lang] ?? en;
  const template = catalog[key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

/** The same, for values that may be a language string from the outside. */
export function text(
  lang: string | null | undefined,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  return t(lang === 'ja' ? 'ja' : 'en', key, params);
}
