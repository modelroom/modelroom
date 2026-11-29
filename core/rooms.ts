// modelroom — rooms
//
// A room is one screen: `rooms/<name>/` with an artifact and a small set of
// single-purpose docs. Nothing here decides anything about the application layer.
//
// The frontmatter of the docs is the record. The dashboard's list, facets and
// search are derived from it on every request; nothing is stored separately, so
// there is no second place to keep in sync.

import { open, stat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  parseFrontmatter,
  type Frontmatter,
  type FrontmatterIssue,
  type FrontmatterValue,
} from './frontmatter.ts';
import {
  resolveDevice,
  resolveDeviceName,
  resolveFrame,
  type DeviceRegistry,
  type FrameKind,
} from './device.ts';
import { parseBehaviour, type BehaviourPromise } from './behaviour.ts';

const isRoomName = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-z0-9][a-z0-9._-]*$/i.test(s) && !s.startsWith('.');

export { isRoomName };

/** The png that belongs to an artifact: `index.html` → `index.png`. */
export const snapshotName = (artifact: string): string => artifact.replace(/\.html?$/i, '.png');

export interface FileInfo {
  name: string;
  exists: boolean;
  size: number;
  mtime: number;
}

export interface RoomDoc {
  name: string;
  text: string;
  body: string;
  frontmatter: Frontmatter;
  issues: FrontmatterIssue[];
  hasFrontmatter: boolean;
  mtime: number;
  size: number;
}

export interface RoomInfo {
  name: string;
  title: string;
  status: string | null;
  summary: string | null;
  tags: string[];
  keyPoints: string[];
  version: string | number | null;
  deprecated: boolean;
  supersededBy: string | null;
  fields: Frontmatter;
  files: FileInfo[];
  updatedAt: number;
  /**
   * What "updated" sorting reads: the frontmatter `updated_at`, when it parses,
   * else the file mtime. It is deliberately separate from `updatedAt` — that one
   * stays the file's own mtime, so the card's cache-buster and shown time still
   * describe the file rather than a declared date.
   */
  sortAt: number;
  /** The oldest file's mtime: when the room was first written. */
  createdAt: number;
  /** The device this room's snapshot renders at: its own, else the project's. */
  device: string;
  /**
   * The frame the room draws at that device: the device's own frame when it
   * names one, else the room's frontmatter `frame`, else the width.
   */
  frame: FrameKind;
  hasArtifact: boolean;
  hasThumb: boolean;
  /** The artifact changed after its snapshot: the committed png is out of date. */
  thumbStale: boolean;
  artifactUrl: string;
  thumbUrl: string | null;
  /** The promises `BEHAVIOUR.md` declares, parsed once. */
  behaviours: BehaviourPromise[];
  behaviourIds: string[];
  bodyText: string;
}

export interface RoomsConfig {
  roomsDir: string;
  docs: string[];
  artifact: string;
  rooms: string;
  /** Devices and the default a room falls back to; `core/device.ts` owns them. */
  devices?: DeviceRegistry;
  thumbnail?: { device: string };
  /** What each room was last rendered from; `core/config.ts#State.renders` owns it. */
  renders?: Record<string, number>;
}

// Parsed docs, keyed by path and invalidated by mtime+size. A change to one file
// never re-reads the others.
const docCache = new Map<string, { key: string; value: RoomDoc }>();
export function clearDocCache(): void {
  docCache.clear();
}

async function readDoc(path: string): Promise<RoomDoc | null> {
  // One handle for stat + read: the cache key and the text always describe the
  // same file, even if the file is replaced while we read it.
  let fh;
  try {
    fh = await open(path, 'r');
  } catch {
    return null;
  }
  try {
    const s = await fh.stat();
    const key = `${s.mtimeMs}:${s.size}`;
    const hit = docCache.get(path);
    if (hit && hit.key === key) return hit.value;
    const text = await fh.readFile('utf8');
    const parsed = parseFrontmatter(text);
    const value: RoomDoc = {
      name: '',
      text,
      body: parsed.body,
      frontmatter: parsed.data,
      issues: parsed.issues,
      hasFrontmatter: parsed.hasFrontmatter,
      mtime: s.mtimeMs,
      size: s.size,
    };
    docCache.set(path, { key, value });
    return value;
  } finally {
    await fh.close();
  }
}

export async function listRoomNames(cfg: { roomsDir: string }): Promise<string[]> {
  try {
    const entries = await readdir(cfg.roomsDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && isRoomName(e.name))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

async function fileInfo(path: string, name: string): Promise<FileInfo> {
  try {
    const s = await stat(path);
    return { name, exists: true, size: s.size, mtime: s.mtimeMs };
  } catch {
    return { name, exists: false, size: 0, mtime: 0 };
  }
}

/** Optional `Status:` line, or frontmatter `status:`, read from the brief. */
export function parseStatus(text: string | null | undefined): string | null {
  if (!text) return null;
  const fm = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (fm) {
    const m = /^status\s*:\s*(.+)$/im.exec(fm[1] as string);
    if (m) return (m[1] as string).trim().replace(/^["']|["']$/g, '');
  }
  const m = /^\s*status\s*:\s*(.+)$/im.exec(text);
  return m ? (m[1] as string).trim() : null;
}

function parseTitle(text: string | null, fallback: string): string {
  const m = text ? /^#\s+(.+)$/m.exec(text) : null;
  return m ? (m[1] as string).trim() : fallback;
}

/**
 * The frontmatter `updated_at` as a timestamp, or `null` when it is absent or
 * unreadable. A number is taken as epoch milliseconds; a string goes through
 * `Date.parse`, so `2026-10-22` and an ISO stamp both work.
 */
export function parseUpdatedAt(value: FrontmatterValue | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value.trim());
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

const asStrings = (value: FrontmatterValue | undefined): string[] => {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== null && typeof v !== 'object').map(String);
  }
  if (value === null || value === undefined || typeof value === 'object') return [];
  return [String(value)];
};

/**
 * Merge the docs' frontmatter. Lists are unioned (tags across docs), scalars keep
 * the first value — BRIEF wins, then SPEC, then BEHAVIOUR.
 */
export function mergeFrontmatter(
  docs: Array<{ frontmatter?: Frontmatter } | null | undefined>,
): Frontmatter {
  const out: Frontmatter = {};
  for (const doc of docs) {
    for (const [key, value] of Object.entries(doc?.frontmatter ?? {})) {
      if (Array.isArray(value)) {
        const prev = asStrings(out[key]);
        out[key] = [...new Set([...prev, ...asStrings(value)])];
      } else if (out[key] === undefined) {
        out[key] = value;
      }
    }
  }
  return out;
}

export async function roomInfo(cfg: RoomsConfig, name: string): Promise<RoomInfo> {
  const dir = join(cfg.roomsDir, name);
  const files: FileInfo[] = [];
  for (const d of cfg.docs) files.push(await fileInfo(join(dir, d), d));
  files.push(await fileInfo(join(dir, cfg.artifact), cfg.artifact));
  const png = snapshotName(cfg.artifact);
  files.push(await fileInfo(join(dir, png), png));

  const docs: RoomDoc[] = [];
  for (const d of cfg.docs) {
    const doc = await readDoc(join(dir, d));
    if (doc) docs.push({ ...doc, name: d });
  }

  const brief = docs.find((d) => d.name === cfg.docs[0])?.text ?? null;
  // The behaviour text is the doc named `BEHAVIOUR.md`; the parser is
  // `core/behaviour.ts`, and the callouts the room UI draws come from it.
  const behaviour = docs.find((d) => d.name === 'BEHAVIOUR.md')?.text ?? null;
  const behaviours = parseBehaviour(behaviour);

  const fields = mergeFrontmatter(docs);
  const title =
    typeof fields.title === 'string' && fields.title ? fields.title : parseTitle(brief, name);
  const artifact = files.find((f) => f.name === cfg.artifact);
  const thumb = files.find((f) => f.name === png);
  const hasThumb = Boolean(thumb?.exists);
  const hasArtifact = Boolean(artifact?.exists);
  const born = files.filter((f) => f.exists && f.mtime > 0).map((f) => f.mtime);
  const updatedAt = Math.max(0, ...files.map((f) => f.mtime));
  // A doc that names the device dates the snapshot: changing it means re-rendering.
  const deviceAt = docs.reduce(
    (newest, doc) => (doc.frontmatter.device !== undefined ? Math.max(newest, doc.mtime) : newest),
    0,
  );
  // The device's own frame is the explicit term: a device that names a frame
  // wins over the room's, and the room's wins over the width. The frame and the
  // device are resolved together, so the preview and the renderer agree.
  const deviceName = resolveDeviceName(
    cfg.devices,
    typeof fields.device === 'string' ? fields.device : null,
    cfg.thumbnail?.device,
  );
  const device = resolveDevice(cfg.devices, deviceName);

  return {
    name,
    title,
    status: typeof fields.status === 'string' ? fields.status : parseStatus(brief),
    summary: typeof fields.summary === 'string' ? fields.summary : null,
    tags: asStrings(fields.tags),
    keyPoints: asStrings(fields.key_points),
    version:
      typeof fields.version === 'string' || typeof fields.version === 'number'
        ? fields.version
        : null,
    deprecated: fields.deprecated === true,
    supersededBy: typeof fields.superseded_by === 'string' ? fields.superseded_by : null,
    fields,
    files,
    updatedAt,
    sortAt: parseUpdatedAt(fields.updated_at) ?? updatedAt,
    createdAt: born.length ? Math.min(...born) : 0,
    device: deviceName,
    frame: resolveFrame(cfg.devices?.[deviceName]?.frame, fields.frame, device.width),
    hasArtifact,
    hasThumb,
    // The artifact is the source of the snapshot: when it moved, or a doc that
    // names the device did, the committed png is out of date — unless a render
    // has already recorded drawing from exactly these sources.
    thumbStale:
      hasArtifact &&
      !snapshotCurrent(
        Math.max(artifact?.mtime ?? 0, deviceAt),
        thumb?.mtime ?? 0,
        cfg.renders?.[name],
      ),
    artifactUrl: `/files/${cfg.rooms}/${name}/${cfg.artifact}`,
    thumbUrl: thumb?.exists ? `/files/${cfg.rooms}/${name}/${png}` : null,
    behaviours,
    behaviourIds: behaviours.map((b) => b.id),
    bodyText: docs.map((d) => d.body).join('\n\n'),
  };
}

/** A room's merged frontmatter, without deriving the rest of its record. */
export async function roomFields(
  cfg: Pick<RoomsConfig, 'roomsDir' | 'docs'>,
  name: string,
): Promise<Frontmatter> {
  const dir = join(cfg.roomsDir, name);
  const docs: RoomDoc[] = [];
  for (const d of cfg.docs) {
    const doc = await readDoc(join(dir, d));
    if (doc) docs.push(doc);
  }
  return mergeFrontmatter(docs);
}

/**
 * When the room last said which device it uses. The background pass compares it
 * with the png, so a frontmatter edit re-renders even when `index.html` did not
 * move. `0` when no doc names a device.
 */
export async function deviceStamp(
  cfg: Pick<RoomsConfig, 'roomsDir' | 'docs'>,
  name: string,
): Promise<number> {
  const dir = join(cfg.roomsDir, name);
  let newest = 0;
  for (const d of cfg.docs) {
    const doc = await readDoc(join(dir, d));
    if (doc?.frontmatter.device !== undefined) newest = Math.max(newest, doc.mtime);
  }
  return newest;
}

/**
 * What a render is drawn from, as one timestamp: the artifact's mtime, or a doc
 * that names the device, whichever moved last. `0` when the room has no artifact
 * — there is nothing to draw. This is the value a render records, so `serve` and
 * `render` agree about what "up to date" means.
 */
export async function sourceStamp(
  cfg: Pick<RoomsConfig, 'roomsDir' | 'docs' | 'artifact'>,
  name: string,
): Promise<number> {
  const artifact = await stat(join(cfg.roomsDir, name, cfg.artifact)).catch(() => null);
  if (!artifact) return 0;
  return Math.max(artifact.mtimeMs, await deviceStamp(cfg, name));
}

/**
 * Is a snapshot current for these sources? A record naming exactly this stamp
 * says yes: the png was drawn from them and an identical render writes nothing,
 * so the file's own mtime is the wrong question to ask afterwards. Without a
 * record — a fresh checkout, or a state file someone deleted — it is the only
 * question there is.
 */
export function snapshotCurrent(source: number, pngMtime: number, rendered?: number): boolean {
  return rendered === source || source <= pngMtime;
}

/**
 * Does this room need rendering? A missing snapshot, or one drawn from older
 * sources: the artifact moved, or a doc named the device after the picture was
 * made. The one rule behind `serve`'s background pass and `doctor`.
 */
export async function needsRender(
  cfg: Pick<RoomsConfig, 'roomsDir' | 'docs' | 'artifact' | 'renders'>,
  name: string,
): Promise<boolean> {
  const source = await sourceStamp(cfg, name);
  if (!source) return false; // no artifact: nothing to render
  const png = await stat(join(cfg.roomsDir, name, snapshotName(cfg.artifact))).catch(() => null);
  return !png || !snapshotCurrent(source, png.mtimeMs, cfg.renders?.[name]);
}

/**
 * Note that a room's snapshot now stands for these sources. Returns whether the
 * record moved, so a caller only writes the state file when it has news.
 */
export function recordRender(
  renders: Record<string, number>,
  room: string,
  stamp: number,
): boolean {
  if (renders[room] === stamp) return false;
  renders[room] = stamp;
  return true;
}

/** The room as the browser sees it: no body, no internal cache fields. */
export function publicRoom(room: RoomInfo): Omit<RoomInfo, 'bodyText'> {
  const { bodyText: _bodyText, ...rest } = room;
  return rest;
}

export async function docInfo(
  cfg: Pick<RoomsConfig, 'roomsDir' | 'docs'>,
  name: string,
): Promise<Record<string, FileInfo>> {
  const dir = join(cfg.roomsDir, name);
  const out: Record<string, FileInfo> = {};
  for (const d of cfg.docs) out[d] = await fileInfo(join(dir, d), d);
  return out;
}
