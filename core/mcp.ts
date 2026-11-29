// modelroom — the layer, exposed as tools
//
// One model, two renderings: the room UI for a person, and this for an agent.
// The files stay canonical — every answer here is derived from the same parsers
// the UI uses (`core/behaviour.ts`, `core/rooms.ts`, `core/facets.ts`), so a room
// changes both views at once and there is no second store to keep in sync.
//
// This module is the whole server minus the wire: it answers JSON-RPC 2.0 method
// calls and knows nothing about stdin or stdout. `server/mcp.ts` is the transport.
// It is read-only: it never writes a room, and the one thing it puts on disk is
// the local state it reads for staleness (`core/rooms.ts`), which it also never
// writes.

import { readFile, readdir, stat } from 'node:fs/promises';
import { join, normalize, relative, sep } from 'node:path';
import { loadConfig, type Config } from './config.ts';
import { listRoomNames, needsRender, roomInfo, snapshotName, type RoomInfo } from './rooms.ts';
import { parseFrontmatter } from './frontmatter.ts';
import { projectCommands } from './project.ts';
import {
  cssFences,
  cssTokens,
  findPartElement,
  inlineStyles,
  linkedStylesheets,
  listParts,
} from './mcp-parts.ts';
import { t } from '../i18n/catalog.ts';
import type { Lang } from '../i18n/lang.ts';

/** The MCP protocol version this server speaks, when the client does not name one. */
export const MCP_PROTOCOL_VERSION = '2025-06-18';

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpServer {
  cfg: Config;
  /** Handle one JSON-RPC message. `null` means a notification: no reply is owed. */
  handle(message: unknown): Promise<JsonRpcResponse | null>;
}

export interface McpOptions {
  cwd: string;
  /** Override the committed language for tool descriptions and messages. */
  lang?: Lang;
  /** This build's version, reported in `initialize`. */
  version?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const TOOL_NAMES = new Set([
  'list_rooms',
  'get_room',
  'list_behaviours',
  'resolve_part',
  'get_doc',
  'get_design',
  'render_room',
]);

export async function createMcpServer(opts: McpOptions): Promise<McpServer> {
  const cfg = await loadConfig(opts.cwd);
  if (opts.lang) cfg.lang = opts.lang;
  const lang: Lang = cfg.lang;
  const version = opts.version ?? '0.0.0';
  const tr = (key: Parameters<typeof t>[1], params?: Record<string, string | number>): string =>
    t(lang, key, params);

  // ── reading the layer ──────────────────────────────────────────────────────
  const readArtifact = (room: string): Promise<string | null> =>
    readFile(join(cfg.roomsDir, room, cfg.artifact), 'utf8').catch(() => null);
  const readDesign = (): Promise<string | null> =>
    readFile(join(cfg.rootDir, 'DESIGN.md'), 'utf8').catch(() => null);
  const exists = (path: string): Promise<boolean> =>
    stat(path)
      .then(() => true)
      .catch(() => false);

  const iso = (ms: number): string | null => (ms > 0 ? new Date(ms).toISOString() : null);

  /** A room's record, thinned to what an agent needs and nothing it cannot use. */
  const summary = (info: RoomInfo) => ({
    name: info.name,
    title: info.title,
    status: info.status,
    summary: info.summary,
    tags: info.tags,
    version: info.version,
    deprecated: info.deprecated,
    supersededBy: info.supersededBy,
    kind: cfg.kind,
    device: info.device,
    hasArtifact: info.hasArtifact,
    hasThumb: info.hasThumb,
    thumbStale: info.thumbStale,
    behaviours: info.behaviours.length,
    behaviourIds: info.behaviourIds,
    artifact: info.artifactUrl,
    snapshot: info.thumbUrl,
    updatedAt: iso(info.updatedAt),
  });

  async function lookupRoom(name: string): Promise<RoomInfo> {
    const names = await listRoomNames(cfg);
    if (!names.includes(name)) throw new Error(tr('mcp.error.unknownRoom', { room: name }));
    return roomInfo(cfg, name);
  }

  async function listRooms(): Promise<unknown> {
    const names = await listRoomNames(cfg);
    const rooms = await Promise.all(names.map((name) => roomInfo(cfg, name)));
    return { count: rooms.length, kind: cfg.kind, rooms: rooms.map(summary) };
  }

  const behavioursOf = (info: RoomInfo) => ({
    room: info.name,
    count: info.behaviours.length,
    behaviours: info.behaviours,
    note: info.behaviours.length ? undefined : tr('mcp.behaviour.empty'),
  });

  async function roomDetail(info: RoomInfo): Promise<unknown> {
    const artifact = await readArtifact(info.name);
    const parts = artifact ? listParts(artifact) : [];
    const notes: string[] = [];
    if (!artifact) notes.push(tr('mcp.resolve.noArtifact', { artifact: cfg.artifact }));
    else if (!parts.length) notes.push(tr('mcp.resolve.noParts', { artifact: cfg.artifact }));
    if (!info.behaviours.length) notes.push(tr('mcp.behaviour.empty'));
    return {
      ...summary(info),
      docs: info.files
        .filter((f) => cfg.docs.includes(f.name))
        .map((f) => ({ name: f.name, exists: f.exists, size: f.size })),
      behaviours: info.behaviours,
      parts,
      notes,
    };
  }

  /** The layer's tokens: `design.css` at the layer root, else DESIGN.md's fence. */
  async function layerTokens(): Promise<{ source: string | null; tokens: Record<string, string> }> {
    const cssPath = join(cfg.rootDir, 'design.css');
    const css = await readFile(cssPath, 'utf8').catch(() => null);
    if (css !== null) return { source: 'design.css', tokens: cssTokens(css) };
    const design = await readDesign();
    if (design !== null) {
      return { source: 'DESIGN.md', tokens: cssTokens(cssFences(design).join('\n')) };
    }
    return { source: null, tokens: {} };
  }

  /** One linked stylesheet, resolved against the room and read for its tokens. */
  async function resolveStylesheet(
    room: string,
    href: string,
    media: string | null,
  ): Promise<Record<string, unknown>> {
    const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href);
    if (external) return { href, media, external: true, tokens: {} };
    const abs = normalize(join(cfg.roomsDir, room, href));
    const inside = abs === cfg.rootDir || abs.startsWith(cfg.rootDir + sep);
    const present = inside ? await exists(abs) : false;
    const tokens = present ? cssTokens(await readFile(abs, 'utf8').catch(() => '')) : {};
    return {
      href,
      media,
      path: inside ? relative(cfg.rootDir, abs) : null,
      exists: present,
      tokens,
    };
  }

  /**
   * Resolve a `data-part` to its element and its styles. The contract is *static*:
   * computed values need a layout engine, and this server has none — so it returns
   * the element's markup, the layer's tokens, and the stylesheets the room links,
   * which are exactly the sources a layout engine would read. No browser, no
   * dependency, no `serve`.
   */
  async function resolvePart(info: RoomInfo, part: string): Promise<unknown> {
    const artifact = await readArtifact(info.name);
    const styles = {
      mode: 'static',
      computed: false,
      note: tr('mcp.resolve.note'),
      layer: await layerTokens(),
      stylesheets: artifact
        ? await Promise.all(
            linkedStylesheets(artifact).map((link) =>
              resolveStylesheet(info.name, link.href, link.media),
            ),
          )
        : [],
      inline: artifact ? inlineStyles(artifact) : [],
    };
    const element = artifact ? findPartElement(artifact, part) : null;
    const available = artifact ? listParts(artifact).map((p) => p.part) : [];
    return {
      room: info.name,
      part,
      found: element !== null,
      element,
      styles,
      note: element ? undefined : tr('mcp.resolve.notFound', { part, artifact: cfg.artifact }),
      availableParts: element ? undefined : available,
    };
  }

  async function getDoc(name: string, docName: string): Promise<unknown> {
    if (!cfg.docs.includes(docName)) {
      throw new Error(tr('mcp.error.unknownDoc', { name: docName, docs: cfg.docs.join(', ') }));
    }
    const text = await readFile(join(cfg.roomsDir, name, docName), 'utf8').catch(() => null);
    if (text === null) {
      return { room: name, name: docName, exists: false, frontmatter: null, body: '', text: '' };
    }
    const parsed = parseFrontmatter(text);
    return {
      room: name,
      name: docName,
      exists: true,
      frontmatter: parsed.data,
      body: parsed.body,
      text,
    };
  }

  async function vendorInfo(): Promise<Array<{ name: string; version: string | null }>> {
    const dir = join(cfg.rootDir, 'vendor');
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    const out: Array<{ name: string; version: string | null }> = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const text = await readFile(join(dir, entry.name, 'MANIFEST.json'), 'utf8').catch(() => null);
      let found: string | null = null;
      if (text !== null) {
        try {
          const json = JSON.parse(text) as { version?: unknown };
          if (typeof json.version === 'string') found = json.version;
        } catch {
          /* a manifest we cannot read names no version */
        }
      }
      out.push({ name: entry.name, version: found });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  async function getDesign(): Promise<unknown> {
    const text = await readDesign();
    const { source, tokens } = await layerTokens();
    return {
      path: 'DESIGN.md',
      exists: text !== null,
      text: text ?? '',
      tokens,
      tokenSource: source,
      vendor: await vendorInfo(),
      note: text === null ? tr('mcp.design.missing') : undefined,
    };
  }

  /** Read-only: report staleness with the CLI's own rule; never render. */
  async function renderRoom(name: string): Promise<unknown> {
    const stale = await needsRender(cfg, name);
    const png = snapshotName(cfg.artifact);
    const { cli } = await projectCommands(cfg);
    return {
      room: name,
      stale,
      artifact: {
        path: `${cfg.rooms}/${name}/${cfg.artifact}`,
        exists: await exists(join(cfg.roomsDir, name, cfg.artifact)),
      },
      snapshot: {
        path: `${cfg.rooms}/${name}/${png}`,
        exists: await exists(join(cfg.roomsDir, name, png)),
      },
      command: `${cli} render ${name}`,
      note: `${tr('mcp.render.readOnly')} ${tr(stale ? 'mcp.render.stale' : 'mcp.render.current')}`,
    };
  }

  // ── tools ──────────────────────────────────────────────────────────────────
  const roomProp = (): Record<string, unknown> => ({
    type: 'string',
    description: tr('mcp.arg.room'),
  });

  function tools(): McpTool[] {
    return [
      {
        name: 'list_rooms',
        description: tr('mcp.tool.listRooms'),
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'get_room',
        description: tr('mcp.tool.getRoom'),
        inputSchema: {
          type: 'object',
          properties: { room: roomProp() },
          required: ['room'],
          additionalProperties: false,
        },
      },
      {
        name: 'list_behaviours',
        description: tr('mcp.tool.listBehaviours'),
        inputSchema: {
          type: 'object',
          properties: { room: roomProp() },
          required: ['room'],
          additionalProperties: false,
        },
      },
      {
        name: 'resolve_part',
        description: tr('mcp.tool.resolvePart'),
        inputSchema: {
          type: 'object',
          properties: {
            room: roomProp(),
            part: { type: 'string', description: tr('mcp.arg.part') },
          },
          required: ['room', 'part'],
          additionalProperties: false,
        },
      },
      {
        name: 'get_doc',
        description: tr('mcp.tool.getDoc'),
        inputSchema: {
          type: 'object',
          properties: {
            room: roomProp(),
            name: { type: 'string', description: tr('mcp.arg.name') },
          },
          required: ['room', 'name'],
          additionalProperties: false,
        },
      },
      {
        name: 'get_design',
        description: tr('mcp.tool.getDesign'),
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'render_room',
        description: tr('mcp.tool.renderRoom'),
        inputSchema: {
          type: 'object',
          properties: { room: roomProp() },
          required: ['room'],
          additionalProperties: false,
        },
      },
    ];
  }

  const asString = (args: Record<string, unknown>, key: string): string => {
    const value = args[key];
    return typeof value === 'string' ? value : '';
  };

  async function requireRoom(args: Record<string, unknown>): Promise<RoomInfo> {
    const name = asString(args, 'room');
    if (!name) throw new Error(tr('mcp.error.missingParam', { param: 'room' }));
    return lookupRoom(name);
  }

  async function runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case 'list_rooms':
        return listRooms();
      case 'get_room':
        return roomDetail(await requireRoom(args));
      case 'list_behaviours':
        return behavioursOf(await requireRoom(args));
      case 'resolve_part': {
        const info = await requireRoom(args);
        const part = asString(args, 'part');
        if (!part) throw new Error(tr('mcp.error.missingParam', { param: 'part' }));
        return resolvePart(info, part);
      }
      case 'get_doc': {
        const info = await requireRoom(args);
        const docName = asString(args, 'name');
        if (!docName) throw new Error(tr('mcp.error.missingParam', { param: 'name' }));
        return getDoc(info.name, docName);
      }
      case 'get_design':
        return getDesign();
      case 'render_room': {
        const info = await requireRoom(args);
        return renderRoom(info.name);
      }
      default:
        throw new Error(tr('mcp.error.unknownTool', { tool: name }));
    }
  }

  // ── resources ──────────────────────────────────────────────────────────────
  async function resourceList(): Promise<unknown[]> {
    const names = await listRoomNames(cfg);
    return [
      {
        uri: 'modelroom://rooms',
        name: 'rooms',
        title: tr('mcp.resource.rooms'),
        mimeType: 'application/json',
      },
      {
        uri: 'modelroom://design',
        name: 'design',
        title: tr('mcp.resource.design'),
        mimeType: 'application/json',
      },
      ...names.flatMap((name) => [
        { uri: `modelroom://rooms/${name}`, name, title: name, mimeType: 'application/json' },
        {
          uri: `modelroom://rooms/${name}/behaviour`,
          name: `${name}/behaviour`,
          title: `${name} — behaviour`,
          mimeType: 'application/json',
        },
      ]),
    ];
  }

  function templates(): unknown[] {
    return [
      {
        uriTemplate: 'modelroom://rooms/{room}',
        name: 'room',
        title: tr('mcp.resource.room'),
        mimeType: 'application/json',
      },
      {
        uriTemplate: 'modelroom://rooms/{room}/behaviour',
        name: 'behaviour',
        title: tr('mcp.resource.behaviour'),
        mimeType: 'application/json',
      },
    ];
  }

  async function readResource(uri: string): Promise<unknown> {
    const rest = uri.replace(/^modelroom:\/\//i, '');
    if (rest === 'rooms') return listRooms();
    if (rest === 'design') return getDesign();
    const match = /^rooms\/([^/]+)(?:\/(behaviour))?$/.exec(rest);
    if (!match) throw new Error(tr('mcp.error.unknownResource', { uri }));
    const name = decodeURIComponent(match[1] as string);
    const info = await lookupRoom(name);
    return match[2] ? behavioursOf(info) : roomDetail(info);
  }

  // ── JSON-RPC ───────────────────────────────────────────────────────────────
  const idOf = (id: unknown): string | number | null =>
    typeof id === 'string' || typeof id === 'number' ? id : null;
  const ok = (id: unknown, result: unknown): JsonRpcResponse => ({
    jsonrpc: '2.0',
    id: idOf(id),
    result,
  });
  const fail = (id: unknown, code: number, message: string): JsonRpcResponse => ({
    jsonrpc: '2.0',
    id: idOf(id),
    error: { code, message },
  });

  function initializeResult(params: Record<string, unknown>): unknown {
    const requested = params.protocolVersion;
    return {
      protocolVersion: typeof requested === 'string' ? requested : MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      serverInfo: { name: 'modelroom', title: tr('mcp.server.title'), version },
      instructions: tr('mcp.instructions'),
    };
  }

  async function callTool(
    id: unknown,
    params: unknown,
    notification: boolean,
  ): Promise<JsonRpcResponse | null> {
    const p = isRecord(params) ? params : {};
    const name = typeof p.name === 'string' ? p.name : '';
    if (!name || !TOOL_NAMES.has(name)) {
      return notification ? null : fail(id, -32602, tr('mcp.error.unknownTool', { tool: name }));
    }
    const args = isRecord(p.arguments) ? p.arguments : {};
    try {
      const data = await runTool(name, args);
      if (notification) return null;
      return ok(id, {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        structuredContent: data,
        isError: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (notification) return null;
      return ok(id, { content: [{ type: 'text', text: message }], isError: true });
    }
  }

  async function readResourceCall(
    id: unknown,
    params: unknown,
    notification: boolean,
  ): Promise<JsonRpcResponse | null> {
    const p = isRecord(params) ? params : {};
    const uri = typeof p.uri === 'string' ? p.uri : '';
    if (!uri) {
      return notification ? null : fail(id, -32602, tr('mcp.error.missingParam', { param: 'uri' }));
    }
    try {
      const data = await readResource(uri);
      if (notification) return null;
      return ok(id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return notification ? null : fail(id, -32602, message);
    }
  }

  async function handle(message: unknown): Promise<JsonRpcResponse | null> {
    if (!isRecord(message)) return fail(null, -32600, tr('mcp.error.badRequest'));
    const id = message.id;
    const isNotification = id === undefined;
    const method = typeof message.method === 'string' ? message.method : '';
    if (!method) return isNotification ? null : fail(id, -32600, tr('mcp.error.badRequest'));
    const params = isRecord(message.params) ? message.params : {};

    try {
      switch (method) {
        case 'initialize':
          return isNotification ? null : ok(id, initializeResult(params));
        case 'notifications/initialized':
        case 'notifications/cancelled':
          return null;
        case 'ping':
          return isNotification ? null : ok(id, {});
        case 'tools/list':
          return isNotification ? null : ok(id, { tools: tools() });
        case 'tools/call':
          return callTool(id, message.params, isNotification);
        case 'resources/list':
          return isNotification ? null : ok(id, { resources: await resourceList() });
        case 'resources/templates/list':
          return isNotification ? null : ok(id, { resourceTemplates: templates() });
        case 'resources/read':
          return readResourceCall(id, message.params, isNotification);
        case 'prompts/list':
          return isNotification ? null : ok(id, { prompts: [] });
        default:
          return isNotification
            ? null
            : fail(id, -32601, tr('mcp.error.unknownMethod', { method }));
      }
    } catch (err) {
      // A tool failure is a result; a failure outside one is the server's own
      // bug and is reported as such, without leaking anything to the client.
      const detail = err instanceof Error ? err.message : String(err);
      process.stderr.write(`modelroom: mcp: ${detail}\n`);
      return isNotification ? null : fail(id, -32603, tr('mcp.error.internal'));
    }
  }

  return { cfg, handle };
}
