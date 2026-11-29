// modelroom — devices
//
// A snapshot is a screen at a device: a width and a height, sometimes rotated.
// The built-ins — a phone, a tablet and a desktop — are the floor; the presets
// name real hardware, so a room can say `device: iphone-15` and get the real box
// and the right frame without a project hand-writing widths. A project may name
// its own in `modelroom.json`, and a room may pick one in its frontmatter — and
// name its frame there too, for when the width lies. Every consumer — the CLI,
// the background pass, the render button, the check — asks this file for the same
// resolved spec, so a snapshot is never rendered at one device and compared at
// another.

/** How the tool UI draws a device: a CSS frame, or a plain border. */
export type FrameKind = 'browser' | 'phone' | 'tablet' | 'none';

export interface DeviceSpec {
  /** CSS pixels, portrait orientation. */
  width: number;
  height: number;
  /** Render the device sideways: width and height swap at resolve time. */
  rotated?: boolean;
  /** How the preview draws this device. Inferred from size when absent. */
  frame?: FrameKind;
}

export interface ResolvedDevice {
  name: string;
  width: number;
  height: number;
  rotated: boolean;
  frame: FrameKind;
}

const FRAME_KINDS: readonly FrameKind[] = ['browser', 'phone', 'tablet', 'none'];

/** Is this one of the four frames the UI knows how to draw? */
export function isFrameKind(value: unknown): value is FrameKind {
  return typeof value === 'string' && (FRAME_KINDS as readonly string[]).includes(value);
}

/** The frame a device gets when it does not name one: the width, nothing else. */
export function frameFor(width: number): FrameKind {
  if (width <= 480) return 'phone';
  if (width <= 1100) return 'tablet';
  return 'browser';
}

/** The three built-ins every project starts with: a phone, a tablet, a desktop. */
export const BUILTIN_DEVICES = {
  sp: { width: 390, height: 844 },
  tablet: { width: 1024, height: 768 },
  pc: { width: 1280, height: 800 },
} satisfies Record<string, DeviceSpec>;

/**
 * Real hardware, named with its real box and the frame it draws, so a room asks
 * for `device: iphone-15` and means it. They resolve like the built-ins, and a
 * project overrides any of them by name.
 */
export const PRESET_DEVICES = {
  'iphone-15': { width: 393, height: 852, frame: 'phone' },
  ipad: { width: 834, height: 1194, frame: 'tablet' },
  macbook: { width: 1440, height: 900, frame: 'browser' },
  'pixel-8': { width: 412, height: 915, frame: 'phone' },
} satisfies Record<string, DeviceSpec>;

export type Device = keyof typeof BUILTIN_DEVICES;
export const DEFAULT_DEVICE: Device = 'tablet';

/** Every device a project knows: the built-ins, plus whatever it named. */
export type DeviceRegistry = Record<string, DeviceSpec>;

/** What a project starts with when it names none: the built-ins, then the presets. */
export const DEFAULT_DEVICES: DeviceRegistry = { ...BUILTIN_DEVICES, ...PRESET_DEVICES };

// A name is what `--device`, frontmatter and `modelroom.json` all spell, so it
// stays a single token: no spaces, no punctuation that a shell would eat.
const NAME = /^[a-z0-9][a-z0-9_-]*$/i;

/** A valid spec, or `null` when the entry cannot describe a screen. */
function specOf(value: unknown): DeviceSpec | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { width, height, rotated, frame } = value as Record<string, unknown>;
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) return null;
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return null;
  if (rotated !== undefined && typeof rotated !== 'boolean') return null;
  const spec: DeviceSpec = {
    width: Math.round(width),
    height: Math.round(height),
    rotated: rotated === true,
  };
  // A frame we do not recognise is dropped, not fatal: the size still resolves.
  if (isFrameKind(frame)) spec.frame = frame;
  return spec;
}

/**
 * The default registry plus the project's own names. A bad entry is dropped
 * rather than failing the load; a built-in or a preset may be redefined (a
 * project's tablet is its own tablet), which is why the merge goes defaults
 * first.
 */
export function normalizeDevices(raw: unknown): DeviceRegistry {
  const out: DeviceRegistry = { ...DEFAULT_DEVICES };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [name, value] of Object.entries(raw)) {
    if (!NAME.test(name)) continue;
    const spec = specOf(value);
    if (spec) out[name] = spec;
  }
  return out;
}

export const isDeviceName = (
  devices: DeviceRegistry | undefined,
  value: unknown,
): value is string => typeof value === 'string' && Object.hasOwn(devices ?? DEFAULT_DEVICES, value);

/** The first name that exists, else the default: explicit > room > project. */
export function resolveDeviceName(
  devices: DeviceRegistry | undefined,
  ...names: Array<string | null | undefined>
): string {
  for (const name of names) if (isDeviceName(devices, name)) return name;
  return DEFAULT_DEVICE;
}

/**
 * The frame to draw, first match wins: a frame named on the device itself, a
 * frame the room named in its frontmatter, then the one the width implies. A
 * room names a frame for the case the width lies about — a landscape phone, a
 * foldable — and a device's own frame stays the final word.
 */
export function resolveFrame(
  explicit: FrameKind | undefined,
  room: unknown,
  width: number,
): FrameKind {
  if (explicit) return explicit;
  if (isFrameKind(room)) return room;
  return frameFor(width);
}

/** One device, with rotation applied — what a renderer (or the browser) uses. */
export function resolveDevice(
  devices: DeviceRegistry | undefined,
  ...names: Array<string | null | undefined>
): ResolvedDevice {
  const registry: DeviceRegistry = devices ?? { ...DEFAULT_DEVICES };
  const chosen = resolveDeviceName(registry, ...names);
  const spec: DeviceSpec = registry[chosen] ?? BUILTIN_DEVICES[DEFAULT_DEVICE];
  const rotated = spec.rotated === true;
  return {
    name: chosen,
    width: rotated ? spec.height : spec.width,
    height: rotated ? spec.width : spec.height,
    rotated,
    // The frame describes the device's shape, so it follows the portrait width,
    // not the swapped one: a rotated phone is still a phone.
    frame: resolveFrame(spec.frame, undefined, spec.width),
  };
}

/** Every device, built-ins first — the order the browser's picker shows. */
export function listDevices(devices: DeviceRegistry | undefined): ResolvedDevice[] {
  const registry: DeviceRegistry = devices ?? { ...DEFAULT_DEVICES };
  return Object.keys(registry).map((name) => resolveDevice(registry, name));
}
