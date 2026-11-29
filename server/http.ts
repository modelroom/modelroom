// modelroom — the local server
//
// Serves the workspace (dashboard / room), streams changes over SSE, and renders
// the snapshots. It never writes anything and it never runs an agent: the design
// layer is a mock, and the agent is run by the project's own tooling.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { watch, type FSWatcher } from 'node:fs';
import { readFile, mkdir, open } from 'node:fs/promises';
import { dirname, extname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPackageRoot } from '../core/pkg.ts';
import { loadConfig, loadState, saveState, type Config, type State } from '../core/config.ts';
import {
  listRoomNames,
  roomInfo,
  publicRoom,
  isRoomName,
  snapshotName,
  type RoomInfo,
} from '../core/rooms.ts';
import { buildFacets, searchRooms } from '../core/facets.ts';
import { isDeviceName, listDevices } from '../core/device.ts';
import {
  applyRename,
  createRoom,
  planRename,
  referencingRooms,
  removeRoom,
} from '../core/roomops.ts';
import { collidingRoom, isNewRoomName } from '../core/roomrefs.ts';
import { projectCommands, type ProjectCommands } from '../core/project.ts';
import { checkForUpdate, updateCheckDisabled, type UpdateCheck } from '../core/update.ts';
import {
  renderArtifact,
  playwrightAvailable,
  closeBrowser,
  type RenderResult,
} from './artifact.ts';
import { createThumbnailer } from './thumbs.ts';
import { t, type MessageKey } from '../i18n/catalog.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The paths modelroom will look at — serve, and watch: ordinary project files
 * only, no dotfiles (secrets, `.git`, `.modelroom`) and no `node_modules`.
 *
 * The watcher asks this too, which is the point: the tool's own writes are dot
 * paths, and a scratch file that read as a room edit would have `serve` render
 * the room it just finished rendering.
 */
export function visiblePath(relativePath: string): boolean {
  return relativePath
    .split(sep)
    .every((part) => part && !part.startsWith('.') && part !== 'node_modules');
}

const pkgDir = findPackageRoot(dirname(fileURLToPath(import.meta.url)));
const webDir = join(pkgDir, 'web');
const templatesDir = join(pkgDir, 'templates');

/** modelroom's own version — what a newer one would replace. */
async function packageVersion(): Promise<string> {
  try {
    const text = await readFile(join(pkgDir, 'package.json'), 'utf8');
    const json = JSON.parse(text) as { version?: unknown };
    return typeof json.version === 'string' ? json.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

export interface ModelroomStatus {
  phase: string;
  message: string;
  since: number;
  lastEvent: { file: string; at: number } | null;
  log: string[];
}

/**
 * What the UI and the CLI hear about a newer modelroom. It is a notice and
 * nothing more — modelroom never installs anything for you — so the most this
 * carries is the command that would, in the project's own package manager.
 */
export interface UpdateInfo extends UpdateCheck {
  /** The check is on. When it is off, nothing is asked and nothing is claimed. */
  enabled: boolean;
  /** `npm install --save-dev modelroom@latest && npm run modelroom update`, or the like. */
  command: string;
}

export interface App {
  cfg: Config;
  server: ReturnType<typeof createServer>;
  status: ModelroomStatus;
  /**
   * The update check: the answer as soon as it is known (`get`), and how to wait
   * for it (`ready`). It never rejects — a check that fails says nothing.
   */
  update: { get: () => UpdateInfo; ready: Promise<UpdateInfo> };
  startWatching: () => void;
  listen: () => Promise<{ url: string; cfg: Config }>;
  close: () => Promise<void>;
}

export interface CreateOptions {
  cwd?: string;
  port?: number | string;
  host?: string;
  /** Override the committed language for this run (e.g. `serve --lang ja`). */
  lang?: string;
  /**
   * Ask the registry whether a newer modelroom exists — on by default, and off
   * in the tests and the browser pass, so nothing there reaches the network.
   */
  checkForUpdates?: boolean;
}

export async function createModelroom(opts: CreateOptions = {}): Promise<App> {
  const cfg = await loadConfig(opts.cwd || process.cwd());
  if (opts.port) cfg.port = Number(opts.port);
  if (opts.host) cfg.host = String(opts.host);
  if (opts.lang === 'ja' || opts.lang === 'en') cfg.lang = opts.lang;
  const tr = (key: MessageKey, params?: Record<string, string | number>): string =>
    t(cfg.lang, key, params);

  await mkdir(cfg.stateDir, { recursive: true }); // keep state local, never in git
  const state: State = await loadState(cfg);
  // The render record is local state the whole server reads: a room drawn from
  // its current sources is not stale, even though its png was not rewritten.
  cfg.renders = state.renders;
  const version = await packageVersion();
  // How this project runs modelroom — the same commands the CLI's `next:` lines
  // and the layer's AGENTS.md name. Read once, so the notice and the routes
  // never disagree about what to tell someone to type.
  const commands: ProjectCommands = await projectCommands(cfg);
  const checkEnabled = opts.checkForUpdates ?? !updateCheckDisabled();
  /** The last answer. `null` means "not known" — off, or not asked yet. */
  let updateCheck: UpdateCheck | null = null;
  const updateInfo = (): UpdateInfo => ({
    current: version,
    latest: updateCheck?.latest ?? null,
    available: updateCheck?.available ?? false,
    checkedAt: updateCheck?.checkedAt ?? 0,
    enabled: checkEnabled,
    command: commands.update,
  });
  // `serve` prints the notice when this settles rather than waiting for it. It
  // settles once, whether or not the registry was ever asked.
  let announce: (info: UpdateInfo) => void = () => {};
  const updateReady = new Promise<UpdateInfo>((resolve) => {
    announce = resolve;
  });
  const clients = new Set<ServerResponse>();
  let rendering = false;
  const status: ModelroomStatus = {
    phase: 'idle',
    message: tr('common.ready'),
    since: Date.now(),
    lastEvent: null,
    log: [],
  };

  const persist = () => saveState(cfg, state).catch(() => {});

  const broadcast = (event: string, data: unknown) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        /* cleaned on close */
      }
    }
  };
  const setStatus = (phase: string, message: string) => {
    status.phase = phase;
    status.message = message;
    status.since = Date.now();
    broadcast('status', { phase, message, since: status.since });
  };
  /**
   * The one request to the outside world, made once per day at most — and only
   * once `serve` is actually listening. Nothing waits for it: the answer is a
   * note, and a note that cannot be fetched changes nothing. An answer that
   * arrived is kept in local state so the next start does not ask again.
   */
  const startUpdateCheck = (): void => {
    if (!checkEnabled) return announce(updateInfo());
    void (async () => {
      try {
        const { check, fetched } = await checkForUpdate({
          current: version,
          cached: state.update,
          disabled: false,
        });
        updateCheck = check;
        if (fetched && check.latest) {
          state.update = { latest: check.latest, checkedAt: check.checkedAt };
          void persist();
        }
        broadcast('update', updateInfo());
      } finally {
        // Whatever happened, `serve` hears once — and `checkForUpdate` already
        // answers `null` rather than throwing, so this is only belt and braces.
        announce(updateInfo());
      }
    })();
  };
  // Every room's snapshot is kept current in the background: on `serve`, when
  // the artifact changes, and whenever the dashboard asks for the list. It is
  // idempotent — an unchanged render writes nothing — so the committed png only
  // moves when the picture does.
  const thumbnails = createThumbnailer(cfg, state, (room, result) => {
    if (result.ok) {
      setStatus(
        'ok',
        tr('server.rendered', { room, file: snapshotName(cfg.artifact) }) +
          (result.changed ? '' : tr('server.renderUnchanged')),
      );
    } else {
      setStatus('error', result.error);
    }
    broadcast('render-done', { room, ...result, at: Date.now() });
  });
  /** The room a root-relative path belongs to, if it is that room's artifact. */
  const artifactRoom = (file: string): string | null => {
    const prefix = `${cfg.rooms}/`;
    if (!file.startsWith(prefix)) return null;
    const rest = file.slice(prefix.length);
    const cut = rest.indexOf('/');
    if (cut <= 0) return null;
    const room = rest.slice(0, cut);
    return rest.slice(cut + 1) === cfg.artifact && isRoomName(room) ? room : null;
  };
  /** The room a root-relative path belongs to, if it is one of its docs. */
  const docRoom = (file: string): string | null => {
    const prefix = `${cfg.rooms}/`;
    if (!file.startsWith(prefix)) return null;
    const rest = file.slice(prefix.length);
    const cut = rest.indexOf('/');
    if (cut <= 0) return null;
    const room = rest.slice(0, cut);
    return cfg.docs.includes(rest.slice(cut + 1)) && isRoomName(room) ? room : null;
  };

  // ── files ─────────────────────────────────────────────────────────────────
  const send = (res: ServerResponse, code: number, type: string, body: string | Buffer) => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  const sendJson = (res: ServerResponse, code: number, obj: unknown) =>
    send(res, code, MIME['.json'] as string, JSON.stringify(obj));

  function withinRoot(target: string): boolean {
    if (target !== cfg.rootDir && !target.startsWith(cfg.rootDir + sep)) return false;
    return visiblePath(relative(cfg.rootDir, target));
  }

  async function serveFile(res: ServerResponse, urlPath: string) {
    const rel = decodeURIComponent(urlPath.replace(/^\/files\/?/, ''));
    const target = normalize(join(cfg.rootDir, rel));
    if (!withinRoot(target)) return send(res, 403, 'text/plain; charset=utf-8', 'forbidden');
    try {
      const body = await readFile(target);
      res.writeHead(200, {
        'content-type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body); // byte-identical: no injection
    } catch {
      send(res, 404, 'text/plain; charset=utf-8', `not found: ${rel}`);
    }
  }

  async function serveUi(res: ServerResponse, page: string) {
    try {
      return send(res, 200, MIME['.html'] as string, await readFile(join(webDir, page)));
    } catch (err) {
      // Log locally; the browser gets no path or stack information.
      process.stderr.write(
        `modelroom: cannot serve ${page}: ${err instanceof Error ? err.message : String(err)}\n`,
      );
      return send(res, 500, 'text/plain; charset=utf-8', tr('server.internal'));
    }
  }

  /** Static assets of the tool itself (the built stylesheet and friends). */
  async function serveUiAsset(res: ServerResponse, urlPath: string) {
    const rel = decodeURIComponent(urlPath.replace(/^\/web\/?/, ''));
    const target = normalize(join(webDir, rel));
    if (target !== webDir && !target.startsWith(webDir + sep)) {
      return send(res, 403, 'text/plain; charset=utf-8', 'forbidden');
    }
    try {
      const body = await readFile(target);
      res.writeHead(200, {
        'content-type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      send(res, 404, 'text/plain; charset=utf-8', `not found: /web/${rel}`);
    }
  }

  // ── watching ──────────────────────────────────────────────────────────────
  const watchers: FSWatcher[] = [];
  function startWatching() {
    for (const dir of [cfg.roomsDir]) {
      try {
        watchers.push(
          watch(dir, { recursive: true }, (_e, name) => {
            const file = name
              ? relative(cfg.rootDir, join(dir, String(name)))
              : relative(cfg.rootDir, dir);
            // What is not served is not watched either: a dot path is the tool's
            // own scratch (or something git ignores), never a room that changed.
            if (!visiblePath(file)) return;
            const at = Date.now();
            status.lastEvent = { file, at };
            status.phase = 'change';
            status.message = tr('server.changed', { file });
            status.since = at;
            broadcast('change', { file, at });
            broadcast('status', { phase: 'change', message: status.message, since: at });
            // The artifact moved: its snapshot is now out of date. A doc may name
            // the device, so a doc edit can move the picture too.
            const touched = artifactRoom(file) ?? docRoom(file);
            if (touched) void thumbnails.ensure([touched]);
          }),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        process.stderr.write(`modelroom: cannot watch ${dir}: ${message}\n`);
      }
    }
  }

  // ── artifact render (optional) ────────────────────────────────────────────
  async function render(room: string, device?: string): Promise<RenderResult> {
    if (rendering) return { ok: false, error: tr('server.alreadyRendering') };
    const png = snapshotName(cfg.artifact);
    rendering = true;
    setStatus('rendering', tr('server.rendering', { room, file: png }));
    broadcast('render-start', { room, device: device ?? null, at: Date.now() });
    try {
      // A requested device wins; otherwise the room's own, then the project's.
      const result = await renderArtifact({ cfg, room, device, scale: cfg.thumbnail.scale });
      if (result.ok) {
        setStatus('ok', tr('server.rendered', { room, file: png }));
      } else {
        setStatus('error', result.error);
      }
      broadcast('render-done', { room, ...result, at: Date.now() });
      return result;
    } finally {
      rendering = false;
    }
  }

  /** Read text and its mtime through one handle, so they describe one file. */
  async function readDoc(path: string): Promise<{ text: string; mtime: number }> {
    const fh = await open(path, 'r');
    try {
      const s = await fh.stat();
      return { text: await fh.readFile('utf8'), mtime: s.mtimeMs };
    } finally {
      await fh.close();
    }
  }

  /**
   * The version of a doc's content. Two writes can be a millisecond apart, so the
   * mtime is not a reliable "did this change" token; the hash is.
   */
  const hashOf = (text: string): string =>
    createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);

  async function readBody(req: IncomingMessage, limit = 400_000): Promise<string> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      const buf = chunk as Buffer;
      size += buf.length;
      if (size > limit) throw new Error('payload too large');
      chunks.push(buf);
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  /** Parse a JSON body; answers 400 itself and returns null when it is malformed. */
  async function jsonBody(
    req: IncomingMessage,
    res: ServerResponse,
    optional = false,
  ): Promise<Record<string, unknown> | null> {
    let raw: string;
    try {
      raw = await readBody(req);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      process.stderr.write(`modelroom: cannot read request body: ${detail}\n`);
      sendJson(res, 400, { error: tr('server.badBodyRead') });
      return null;
    }
    if (!raw.trim() && optional) return {};
    try {
      const parsed: unknown = JSON.parse(raw || '{}');
      if (!isRecord(parsed)) {
        sendJson(res, 400, { error: tr('server.bodyObject') });
        return null;
      }
      return parsed;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      process.stderr.write(`modelroom: invalid JSON body: ${detail}\n`);
      sendJson(res, 400, { error: tr('server.bodyJson') });
      return null;
    }
  }

  // ── routing ───────────────────────────────────────────────────────────────
  /** The create/rename name check: a lowercase slug, then uniqueness. */
  function roomNameError(
    name: string,
    taken: readonly string[],
  ): { status: number; body: Record<string, unknown> } | null {
    if (!isNewRoomName(name)) {
      return { status: 400, body: { error: tr('server.room.invalidName') } };
    }
    const collide = collidingRoom(taken, name);
    if (collide) {
      return {
        status: 409,
        body: {
          error: tr(collide === name ? 'server.room.exists' : 'server.room.caseExists', {
            name: collide,
          }),
          collide,
        },
      };
    }
    return null;
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host || 'localhost'}`);
      const path = url.pathname;
      const names = await listRoomNames(cfg);
      const param = url.searchParams.get('room') || '';
      const room = isRoomName(param) && names.includes(param) ? param : (names[0] ?? null);

      if (path === '/health') return send(res, 200, 'text/plain; charset=utf-8', 'ok');
      // The UI asks this once before its first paint: which language to speak.
      if (path === '/api/meta') {
        return sendJson(res, 200, {
          lang: cfg.lang,
          config: publicConfig(cfg),
          update: updateInfo(),
        });
      }
      if (path === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }

      if (path === '/events') {
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-store',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        });
        res.write('retry: 1000\n\n');
        res.write(
          `event: hello\ndata: ${JSON.stringify({ config: publicConfig(cfg), status })}\n\n`,
        );
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }

      if (path === '/api/rooms' && req.method === 'GET') {
        const rooms = await Promise.all(names.map((n) => roomInfo(cfg, n)));
        void thumbnails.ensure(names); // the browser is here: make sure it can see them
        return sendJson(res, 200, {
          count: rooms.length,
          rooms: rooms.map((info) => publicRoom(info)),
          facets: buildFacets(rooms),
          config: publicConfig(cfg),
          update: updateInfo(),
        });
      }

      // ── room operations ─────────────────────────────────────────────────────
      // The UI adds, renames and removes a room with the same code the CLI runs
      // (`core/roomops.ts`), so a room made in the browser is byte-identical to
      // one made with `modelroom add`. This is the one write surface beyond the
      // docs, and the reason `serve` is local only — see AGENTS.md.
      if (path === '/api/rooms' && req.method === 'POST') {
        const body = await jsonBody(req, res);
        if (!body) return;
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const invalid = roomNameError(name, names);
        if (invalid) return sendJson(res, invalid.status, invalid.body);
        const title =
          typeof body.title === 'string' && body.title.trim() ? body.title.trim() : undefined;
        await createRoom(cfg, templatesDir, cfg.lang, name, title);
        broadcast('change', { file: `${cfg.rooms}/${name}`, at: Date.now() });
        void thumbnails.ensure([name]);
        return sendJson(res, 201, { room: name, url: `/rooms/${encodeURIComponent(name)}` });
      }

      if (path === '/api/rooms/rename' && req.method === 'POST') {
        const body = await jsonBody(req, res);
        if (!body) return;
        const from = typeof body.from === 'string' ? body.from : '';
        const to = typeof body.to === 'string' ? body.to.trim() : '';
        if (!names.includes(from)) return sendJson(res, 404, { error: tr('server.noRooms') });
        if (from === to) return sendJson(res, 400, { error: tr('server.room.sameName') });
        const invalid = roomNameError(to, names);
        if (invalid) return sendJson(res, invalid.status, invalid.body);
        const plans = await planRename(cfg, names, from, to);
        await applyRename(cfg, from, to, plans);
        // The render record follows the directory: the png moved with the room,
        // and it is still the picture of these sources.
        const rendered = state.renders[from];
        if (rendered !== undefined) {
          state.renders[to] = rendered;
          delete state.renders[from];
          await persist();
        }
        broadcast('change', { file: `${cfg.rooms}/${to}`, at: Date.now() });
        void thumbnails.ensure([to]);
        return sendJson(res, 200, {
          from,
          to,
          url: `/rooms/${encodeURIComponent(to)}`,
          rewrites: plans.map((plan) => ({
            file: relative(cfg.rootDir, plan.file),
            count: plan.count,
            mentions: plan.mentions,
          })),
        });
      }

      if (path === '/api/rooms/refs' && req.method === 'GET') {
        const target = url.searchParams.get('room') || '';
        if (!isRoomName(target) || !names.includes(target)) {
          return sendJson(res, 404, { error: tr('server.noRooms') });
        }
        const referencing = await referencingRooms(cfg, target, names);
        return sendJson(res, 200, { room: target, referencing });
      }

      if (path === '/api/rooms/remove' && req.method === 'POST') {
        const body = await jsonBody(req, res);
        if (!body) return;
        const name = typeof body.name === 'string' ? body.name : '';
        const force = body.force === true;
        if (!names.includes(name)) return sendJson(res, 404, { error: tr('server.noRooms') });
        const refs = await referencingRooms(cfg, name, names);
        if (refs.length && !force) {
          return sendJson(res, 409, {
            error: tr('server.room.referenced', { rooms: refs.join(', ') }),
            referencing: refs,
          });
        }
        await removeRoom(cfg, name);
        if (state.renders[name] !== undefined) {
          delete state.renders[name];
          await persist();
        }
        broadcast('change', { file: `${cfg.rooms}/${name}`, at: Date.now() });
        return sendJson(res, 200, { room: name, forced: refs.length > 0 });
      }

      // Full-text search happens here, over the derived index in memory: the
      // browser never downloads every body just to filter the list.
      if (path === '/api/search') {
        const q = url.searchParams.get('q') || '';
        const rooms = await Promise.all(names.map((n) => roomInfo(cfg, n)));
        return sendJson(res, 200, { q, hits: searchRooms(rooms, q) });
      }

      if (path === '/api/room') {
        if (!room) return sendJson(res, 404, { error: tr('server.noRooms') });
        const info = await roomInfo(cfg, room);
        return sendJson(res, 200, {
          room: publicRoom(info),
          names,
          status,
          config: publicConfig(cfg),
        });
      }

      if (path === '/api/doc' && req.method === 'GET') {
        const name = url.searchParams.get('name') || '';
        if (!cfg.docs.includes(name)) {
          return sendJson(res, 400, { error: tr('server.docName', { docs: cfg.docs.join(', ') }) });
        }
        if (!room) return sendJson(res, 404, { error: tr('server.noRooms') });
        try {
          const p = join(cfg.roomsDir, room, name);
          const { text, mtime } = await readDoc(p);
          return sendJson(res, 200, { room, name, text, mtime, hash: hashOf(text) });
        } catch {
          return sendJson(res, 200, {
            room,
            name,
            text: '',
            mtime: 0,
            hash: hashOf(''),
            missing: true,
          });
        }
      }

      if (path === '/api/artifact' && req.method === 'POST') {
        const body = await jsonBody(req, res, true);
        if (!body) return; // malformed JSON: jsonBody already answered 400
        const target = isRoomName(body.room) && names.includes(body.room) ? body.room : room;
        if (!target) return sendJson(res, 404, { error: tr('server.noRooms') });
        // No device means "the room's own" — the same resolution `render --check`
        // and the background pass use.
        const requested = typeof body.device === 'string' && body.device ? body.device : undefined;
        if (requested && !isDeviceName(cfg.devices, requested)) {
          return sendJson(res, 400, {
            error: tr('server.unknownDevice', {
              device: requested,
              devices: listDevices(cfg.devices)
                .map((d) => d.name)
                .join(', '),
            }),
          });
        }
        const result = await render(target, requested);
        return sendJson(res, result.ok ? 200 : 501, result);
      }

      if (path.startsWith('/files/')) return await serveFile(res, path);
      if (path.startsWith('/web/')) return await serveUiAsset(res, path);

      // The room address is `/rooms/<name>` — plural, like `/api/rooms` and the
      // `rooms/` directory it reads. `/room/<name>` was the old one; it still
      // lands on the room rather than a 404.
      if (path.startsWith('/room/')) {
        res.writeHead(302, { location: `/rooms/${path.slice('/room/'.length)}${url.search}` });
        return res.end();
      }

      const page =
        path === '/' ? 'dashboard.html' : path.startsWith('/rooms/') ? 'room.html' : null;
      if (page) return await serveUi(res, page);

      send(res, 404, 'text/plain; charset=utf-8', 'not found');
    } catch (err) {
      if (res.headersSent) {
        try {
          res.end();
        } catch {
          /* already closed */
        }
        return;
      }
      const code = err instanceof URIError ? 400 : 500;
      if (code === 500) {
        // The detail stays in the terminal; the browser gets nothing to probe with.
        const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
        process.stderr.write(`modelroom: ${detail}\n`);
      }
      try {
        send(
          res,
          code,
          'text/plain; charset=utf-8',
          code === 400 ? tr('server.badRequest') : tr('server.internal'),
        );
      } catch {
        /* nothing we can do */
      }
    }
  });

  const heartbeat = setInterval(() => {
    for (const res of clients) {
      try {
        res.write(': ping\n\n');
      } catch {
        clients.delete(res);
      }
    }
  }, 15000);
  heartbeat.unref();

  return {
    cfg,
    server,
    status,
    update: { get: updateInfo, ready: updateReady },
    startWatching,
    listen: () =>
      new Promise((resolveListen, reject) => {
        server.once('error', reject);
        server.listen(cfg.port, cfg.host, () => {
          // After listening, so anything the caller prints first still prints first.
          void (async () => thumbnails.ensure(await listRoomNames(cfg)))();
          startUpdateCheck();
          resolveListen({ url: `http://${cfg.host}:${cfg.port}`, cfg });
        });
      }),
    close: () =>
      new Promise((r) => {
        clearInterval(heartbeat);
        for (const w of watchers) w.close();
        void thumbnails.close();
        void closeBrowser();
        // A local tool must not hang on the way out: an SSE stream or a kept-alive
        // socket would otherwise keep `server.close` waiting for the callback.
        server.close(() => r());
        server.closeAllConnections?.();
      }),
  };
}

export function publicConfig(cfg: Config) {
  return {
    root: cfg.root,
    rooms: cfg.rooms,
    artifact: cfg.artifact,
    docs: cfg.docs,
    lang: cfg.lang,
    kind: cfg.kind,
    thumbnail: cfg.thumbnail,
    devices: listDevices(cfg.devices),
  };
}

export { playwrightAvailable };
export type { RoomInfo };
