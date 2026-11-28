// modelroom — config and state
//
// Config (`modelroom.json`) is committed. State (`.modelroom/state.json`) is
// local: the source stamp each room's snapshot was drawn from, and the last
// update check.

import { access, readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isLang, type Lang } from '../i18n/lang.ts';
import { detectLang } from './locale.ts';
import { DEFAULT_DEVICE, isDeviceName, normalizeDevices, type DeviceRegistry } from './device.ts';
import type { UpdateCache } from './update.ts';

export type { Lang } from '../i18n/lang.ts';
export { isLang, LANGS } from '../i18n/lang.ts';

/** What a layer makes. A room is a mock by default; the UI shows it as a badge. */
export type Kind = 'mock' | 'prototype' | 'wireframe';
export const KINDS: readonly Kind[] = ['mock', 'prototype', 'wireframe'];
export const isKind = (value: unknown): value is Kind =>
  typeof value === 'string' && (KINDS as readonly string[]).includes(value);

export interface ThumbnailConfig {
  /** The device a snapshot is rendered at unless its room names another. */
  device: string;
  /** Device pixel ratio; 1 keeps the committed png small and its diff stable. */
  scale: number;
}

export interface Config {
  root: string;
  rooms: string;
  /** Where local state lives, relative to the config file. */
  state: string;
  artifact: string;
  docs: string[];
  port: number;
  host: string;
  /** The language of the tool UI, the CLI and the templates. */
  lang: Lang;
  /** What the layer makes: a mock, a prototype or a wireframe. */
  kind: Kind;
  /** The built-in devices plus the project's own; see `core/device.ts`. */
  devices: DeviceRegistry;
  thumbnail: ThumbnailConfig;
  /** Resolved at load time, all relative to the config file's directory. */
  rootDir: string;
  roomsDir: string;
  configPath: string;
  configDir: string;
  stateDir: string;
  statePath: string;
  /**
   * The render record from local state (`State.renders`), attached by whoever
   * loaded the state: `serve` and `render` both do. It is not a config key and
   * the config file never carries it — a room is stale when its sources moved
   * after the last render, and this is the half of that rule the png cannot say.
   */
  renders: Record<string, number>;
}

export interface State {
  /**
   * The source stamp each room's snapshot was last drawn from, by room name
   * (`core/rooms.ts` decides what the stamp is). It lives here, and not in the
   * png's mtime, because a render whose bytes do not change writes nothing —
   * that promise is what keeps a commit honest, and this record is what keeps
   * the render from being asked for again, and again, forever.
   */
  renders: Record<string, number>;
  /**
   * The last update check — local, git-ignored, and only ever a note. Keeping it
   * here is what makes `serve` a single request to the registry per day rather
   * than one per restart; a failure writes nothing, so the next start retries.
   */
  update?: UpdateCache;
}

export const DEFAULTS = {
  root: '.',
  rooms: 'rooms',
  state: '.modelroom',
  artifact: 'index.html',
  docs: ['BRIEF.md', 'SPEC.md', 'BEHAVIOUR.md'],
  port: 4321,
  host: '127.0.0.1',
  lang: 'en' as Lang,
  kind: 'mock' as Kind,
  thumbnail: { device: DEFAULT_DEVICE, scale: 1 },
} as const;

type ConfigFile = Partial<Omit<Config, 'devices' | 'thumbnail' | 'kind'>> & {
  devices?: unknown;
  thumbnail?: Partial<ThumbnailConfig>;
  kind?: unknown;
};

async function exists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Find the committed config. The old layout keeps `modelroom.json` at the
 * project root; a new install puts it inside `modelroom/`. The old path wins,
 * so an existing project never changes shape underneath itself.
 */
export async function findConfigPath(cwd: string = process.cwd()): Promise<string | null> {
  for (const path of [
    resolve(cwd, 'modelroom.json'),
    resolve(cwd, 'modelroom', 'modelroom.json'),
  ]) {
    if (await exists(path)) return path;
  }
  return null;
}

export async function loadConfig(cwd: string = process.cwd()): Promise<Config> {
  const discovered = await findConfigPath(cwd);
  const path = discovered ?? resolve(cwd, 'modelroom.json');
  const configDir = dirname(path);
  let file: ConfigFile = {};
  try {
    file = JSON.parse(await readFile(path, 'utf8')) as ConfigFile;
  } catch {
    /* no config: defaults */
  }
  const devices = normalizeDevices(file.devices);
  const cfg = {
    root: file.root ?? DEFAULTS.root,
    rooms: file.rooms ?? DEFAULTS.rooms,
    state: typeof file.state === 'string' && file.state ? file.state : DEFAULTS.state,
    artifact: file.artifact ?? DEFAULTS.artifact,
    docs: Array.isArray(file.docs) && file.docs.length ? file.docs : [...DEFAULTS.docs],
    port: file.port ?? DEFAULTS.port,
    host: file.host ?? DEFAULTS.host,
    // No `lang` in the config means auto: the environment and the OS decide.
    lang: isLang(file.lang) ? file.lang : detectLang().lang,
    kind: isKind(file.kind) ? file.kind : DEFAULTS.kind,
    devices,
    thumbnail: {
      device: isDeviceName(devices, file.thumbnail?.device)
        ? (file.thumbnail?.device as string)
        : DEFAULT_DEVICE,
      scale:
        typeof file.thumbnail?.scale === 'number' && file.thumbnail.scale > 0
          ? file.thumbnail.scale
          : DEFAULTS.thumbnail.scale,
    },
    rootDir: '',
    roomsDir: '',
    configPath: path,
    configDir,
    stateDir: '',
    statePath: '',
    renders: {},
  } satisfies Config;
  cfg.rootDir = resolve(configDir, cfg.root);
  cfg.roomsDir = resolve(cfg.rootDir, cfg.rooms);
  cfg.stateDir = resolve(configDir, cfg.state);
  cfg.statePath = join(cfg.stateDir, 'state.json');
  return cfg;
}

export async function loadState(cfg: Config): Promise<State> {
  try {
    const raw = JSON.parse(await readFile(cfg.statePath, 'utf8')) as Partial<State>;
    const state: State = {
      // A record is only a hint: an entry that is not a number is not a stamp.
      renders: Object.fromEntries(
        Object.entries(raw.renders ?? {}).filter(([, stamp]) => typeof stamp === 'number'),
      ),
    };
    const cached = raw.update;
    // A cache is only a hint: a shape we do not recognise is simply not there.
    if (cached && typeof cached.latest === 'string' && typeof cached.checkedAt === 'number') {
      state.update = { latest: cached.latest, checkedAt: cached.checkedAt };
    }
    return state;
  } catch {
    return { renders: {} };
  }
}

export async function saveState(cfg: Config, state: State): Promise<void> {
  await mkdir(dirname(cfg.statePath), { recursive: true });
  const tmp = cfg.statePath + '.tmp';
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n');
  await rename(tmp, cfg.statePath);
}
