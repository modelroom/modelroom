// Everything the room UI asks of the modelroom server, typed once.
//
// These shapes are written by hand and held against the server by the e2e pass.
// `BehaviourPromise` mirrors `core/behaviour.ts`, which is the source of truth —
// `client/` may import only `i18n/`, `api/` and itself, not `core/`.

/** How the preview draws a device: a CSS frame, or a plain border. */
export type FrameKind = 'browser' | 'phone' | 'tablet' | 'none';

/** Mirrors `core/behaviour.ts#BehaviourPromise`. */
export interface BehaviourPromise {
  id: string;
  part: string | null;
  callout: string | null;
  scenario: string | null;
}

/** One device the server can render at, resolved (rotation applied). */
export interface DeviceInfo {
  name: string;
  width: number;
  height: number;
  rotated: boolean;
  frame: FrameKind;
}

export interface RoomConfig {
  root: string;
  rooms: string;
  artifact: string;
  docs: string[];
  lang: 'en' | 'ja';
  /** What the layer makes: `mock` | `prototype` | `wireframe`. */
  kind: string;
  /** The project's default device and the png scale. */
  thumbnail: { device: string; scale: number };
  /** Every device the project knows: the built-ins plus its own. */
  devices: DeviceInfo[];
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
  updatedAt: number;
  createdAt: number;
  /** `updated_at` when it parses, else mtime — what "updated" sorting reads. */
  sortAt: number;
  /** The device this room's snapshot renders at: its own, else the project's. */
  device: string;
  /** The frame the room draws at that device; the device's own frame wins. */
  frame?: FrameKind;
  /** The merged frontmatter: `next` names the room's main transition. */
  fields?: Record<string, unknown>;
  hasArtifact: boolean;
  hasThumb: boolean;
  /** The artifact changed after its snapshot: the committed png is out of date. */
  thumbStale: boolean;
  artifactUrl: string;
  thumbUrl: string | null;
  /** The promises `BEHAVIOUR.md` declares, parsed. */
  behaviours: BehaviourPromise[];
  behaviourIds: string[];
}

export interface RoomResponse {
  room: RoomInfo;
  /** Every room's name: what the rename dialog checks a new name against. */
  names: string[];
  config: RoomConfig;
}

export interface DocResponse {
  room: string;
  name: string;
  text: string;
  mtime: number;
  /** sha256 of the text, truncated — a stable version to compare against. */
  hash: string;
  missing?: boolean;
  error?: string;
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return data;
}

const jsonPost = (payload: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(payload),
});

export const getRoom = (room: string): Promise<RoomResponse> =>
  json(`/api/room?room=${encodeURIComponent(room)}`);

export const getDoc = (room: string, name: string): Promise<DocResponse> =>
  json(`/api/doc?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`);

export const postRender = (
  room: string,
  device: string,
): Promise<{ ok?: boolean; error?: string }> => json('/api/artifact', jsonPost({ room, device }));

/* ── the dashboard ───────────────────────────────────────────────────────── */

export interface DashboardRoom {
  name: string;
  title: string;
  status: string | null;
  summary: string | null;
  tags: string[];
  version: string | number | null;
  deprecated: boolean;
  updatedAt: number;
  /** `updated_at` when it parses, else mtime — what "updated" sorting reads. */
  sortAt: number;
  hasArtifact: boolean;
  hasThumb: boolean;
  thumbStale: boolean;
  thumbUrl: string | null;
  behaviourIds: string[];
  fields: Record<string, unknown>;
}

export interface FacetValue {
  value: string;
  count: number;
}

export interface Facet {
  key: string;
  kind: 'string' | 'array';
  control: 'checkboxes' | 'radio' | 'select';
  values: FacetValue[];
}

export interface RoomsResponse {
  count: number;
  rooms: DashboardRoom[];
  facets: Facet[];
  config: RoomConfig;
  /** A newer modelroom, when there is one. It is a notice, never an install. */
  update: UpdateInfo;
}

/**
 * A newer modelroom exists — or, when `latest` is null, we do not know yet
 * (off, still asking, or the registry was out of reach). `command` is the one
 * that fits *this* project: its own package manager, its own script.
 */
export interface UpdateInfo {
  current: string;
  latest: string | null;
  available: boolean;
  /** When the answer was fetched; 0 when it never was. */
  checkedAt: number;
  /** The check is on. When it is off, nothing is asked and nothing is claimed. */
  enabled: boolean;
  command: string;
}

export interface Snippet {
  line: number;
  text: string;
}

export interface SearchHit {
  name: string;
  score: number;
  snippets: Snippet[];
}

export const getRooms = (): Promise<RoomsResponse> => json('/api/rooms');

export const searchRooms = (q: string): Promise<{ q: string; hits: SearchHit[] }> =>
  json(`/api/search?q=${encodeURIComponent(q)}`);

/* ── room operations — add, rename, remove ────────────────────────────────── */

export interface CreateRoomResult {
  room?: string;
  url?: string;
  error?: string;
  collide?: string;
}

export interface Rewrite {
  file: string;
  count: number;
  mentions: Array<{ line: number; text: string }>;
}

export interface RenameRoomResult {
  from?: string;
  to?: string;
  url?: string;
  rewrites?: Rewrite[];
  error?: string;
  collide?: string;
}

export interface RemoveRoomResult {
  room?: string;
  forced?: boolean;
  error?: string;
  referencing?: string[];
}

export const createRoom = (name: string, title?: string): Promise<CreateRoomResult> =>
  json('/api/rooms', jsonPost({ name, title }));

export const renameRoom = (from: string, to: string): Promise<RenameRoomResult> =>
  json('/api/rooms/rename', jsonPost({ from, to }));

export const removeRoom = (name: string, force = false): Promise<RemoveRoomResult> =>
  json('/api/rooms/remove', jsonPost({ name, force }));

export const getRoomRefs = (room: string): Promise<{ room?: string; referencing?: string[] }> =>
  json(`/api/rooms/refs?room=${encodeURIComponent(room)}`);
