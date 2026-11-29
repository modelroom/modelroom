// The preview: the artifact in a device frame, with the behaviour callouts over
// it.
//
// The frame's natural box is the device's width plus its bezel; the whole thing
// is scaled by `min(1, (stageWidth - padding) / frameWidth)` when fit is on, so
// a desktop mock still reads on a laptop. The iframe is same-origin (served from
// this server), so the stage can measure the artifact's height and place the
// callouts over the elements the promises name.
//
// A room can hold more than one screen: the artifact is one state, and a link to
// `index-error.html` is another. A link inside the mock walks the surface to
// that screen — another room's screen changes the room, and the same room's
// state changes the screen while the header, the rail and the callouts stay the
// room's. A link that is neither (an external URL, a document, a png) leaves the
// walk: the surface keeps the way back and the room's own screen reloads.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Anchor,
  Box,
  Breadcrumbs,
  Button,
  Checkbox,
  Group,
  Loader,
  Select,
  SegmentedControl,
  Text,
  Tooltip,
} from '@mantine/core';
import {
  postRender,
  type BehaviourPromise,
  type DeviceInfo,
  type FrameKind,
  type RoomInfo,
} from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useServerEvent } from '../hooks/useServerEvents.tsx';
import { BehaviourOverlay } from './BehaviourOverlay.tsx';
import { CHROME, DeviceFrame } from './DeviceFrame.tsx';
import { Icon } from './Icon.tsx';

/** One screen in a walk: a room, and the state file it shows. */
export interface Screen {
  room: string;
  /** The artifact's state file, when the screen is not the room's artifact. */
  state?: string;
}

/** A state file is a screen; a document, a png or a directory is not. */
const STATE_FILE = /^[a-z0-9][a-z0-9._-]*\.html?$/i;

/** A screen from the wire, or a stored walk: validate before trusting it. */
export function isScreen(value: unknown): value is Screen {
  if (!value || typeof value !== 'object') return false;
  const { room, state } = value as { room?: unknown; state?: unknown };
  if (typeof room !== 'string' || !room) return false;
  if (state !== undefined && (typeof state !== 'string' || !STATE_FILE.test(state))) return false;
  return true;
}

export const screenKey = (screen: Screen): string => `${screen.room}\u0000${screen.state ?? ''}`;

export const sameScreen = (a: Screen, b: Screen): boolean => screenKey(a) === screenKey(b);

/**
 * The screen a served path names, or `null` when it is not a room's screen. The
 * artifact is the room's plain screen; every other `.html` in the room is a
 * state. A path outside the rooms, a document or a png is not a screen.
 */
export function screenFromPath(path: string, roomsPath: string, artifact: string): Screen | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  const prefix = `/files/${roomsPath}/`;
  if (!decoded.startsWith(prefix)) return null;
  const rest = decoded.slice(prefix.length);
  const cut = rest.indexOf('/');
  if (cut <= 0) return null;
  const room = rest.slice(0, cut);
  const file = rest.slice(cut + 1);
  if (!room || !STATE_FILE.test(file)) return null;
  return file === artifact ? { room } : { room, state: file };
}

/** The screen the address bar names. The artifact is the default state. */
export function screenFromAddress(artifact = 'index.html'): Screen {
  const room = decodeURIComponent(location.pathname.replace(/^\/rooms\//, '').split('?')[0] ?? '');
  const state = new URLSearchParams(location.search).get('state') ?? undefined;
  if (state && state !== artifact && STATE_FILE.test(state)) return { room, state };
  return { room };
}

/** The address a screen lives at. The artifact has no query. */
export function hrefFor(screen: Screen, artifact = 'index.html'): string {
  const base = `/rooms/${encodeURIComponent(screen.room)}`;
  if (!screen.state || screen.state === artifact) return base;
  return `${base}?state=${encodeURIComponent(screen.state)}`;
}

/** What a crumb reads: the room, plus the state when it is not the artifact. */
export function screenLabel(screen: Screen, artifact: string): string {
  if (!screen.state || screen.state === artifact) return screen.room;
  return `${screen.room} · ${screen.state.replace(/\.html?$/i, '').replace(/^index-/, '')}`;
}

/** The room's main next screen, when the frontmatter names one that exists. */
export function nextOf(info: RoomInfo, names?: string[]): string | null {
  const next = info.fields?.next;
  if (typeof next !== 'string' || !next || next === info.name) return null;
  return names?.includes(next) ? next : null;
}

export interface PreviewStageProps {
  room: string;
  roomsPath: string;
  artifact: string;
  info: RoomInfo;
  devices: DeviceInfo[];
  /** Every room's name: a link inside the mock may walk to another one. */
  names?: string[];
  /** Follow a screen: a link inside the mock, or the next affordance. */
  onNavigate?: (screen: Screen) => void;
  /** Walk back to a screen already in the walk. */
  onWalk?: (index: number) => void;
  /** The walk that got here; the last screen is the one on view. */
  walk?: Screen[];
  /** The artifact state on view; the artifact when absent. */
  state?: string;
  /** `mock` shows the screen alone; `spec` adds the behaviour callouts. */
  mode: 'mock' | 'spec';
  onMode: (mode: 'mock' | 'spec') => void;
  active: string | null;
  hover: string | null;
  onActivate: (id: string | null) => void;
  onHover: (id: string | null) => void;
  /** The dashboard drawer: no make-png, tighter chrome. */
  compact?: boolean;
}

export function PreviewStage({
  room,
  roomsPath,
  artifact,
  info,
  devices,
  names,
  onNavigate,
  onWalk,
  walk,
  state,
  mode,
  onMode,
  active,
  hover,
  onActivate,
  onHover,
  compact,
}: PreviewStageProps) {
  const { t } = useI18n();
  const [device, setDevice] = useState(info.device);
  const [frame, setFrame] = useState(true);
  const [fit, setFit] = useState(true);
  const [nonce, setNonce] = useState(() => Date.now());
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [navigated, setNavigated] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);

  const deviceInfo: DeviceInfo = devices.find((entry) => entry.name === device) ??
    devices[0] ?? { name: device, width: 1024, height: 768, rotated: false, frame: 'tablet' };
  const promises: BehaviourPromise[] = info.behaviours;
  const stateFile = state ?? artifact;
  const rawHref = `/files/${roomsPath}/${room}/${stateFile}`;
  const next = nextOf(info, names);
  const trail = walk?.length ? walk : [{ room, ...(state ? { state } : {}) }];

  // The room can change the device it renders at; follow it.
  useEffect(() => {
    setDevice(info.device);
  }, [info.device, room]);

  // Leaving for another screen starts over: this screen, not the last click's.
  useEffect(() => {
    setNavigated(false);
    setExpanded(false);
    setContentHeight(null);
    setNonce(Date.now());
  }, [room, state]);

  // Escape leaves the maximised view, the way it leaves a modal.
  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return undefined;
    const measure = () => setStageWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const measureHeight = useCallback(() => {
    try {
      const height = iframe.current?.contentDocument?.documentElement?.scrollHeight ?? 0;
      if (height > 0) setContentHeight(height);
    } catch {
      /* cross-origin while it loads: keep the device height */
    }
  }, []);

  // A link inside the mock can walk to another screen. When it does, the whole
  // surface follows — the header, the rail and the callouts become that room's —
  // so what a reviewer reads is always what is on screen. A link that is not a
  // room's screen keeps the way back instead.
  const onFrameLoad = useCallback(() => {
    measureHeight();
    let path = '';
    try {
      path = iframe.current?.contentWindow?.location.pathname ?? '';
    } catch {
      setNavigated(true); // cross-origin: it certainly left
      return;
    }
    const screen = screenFromPath(path, roomsPath, artifact);
    const here = state ?? artifact;
    if (!screen) {
      setNavigated(Boolean(path) && path !== rawHref);
      return;
    }
    if (screen.room === room && (screen.state ?? artifact) === here) {
      setNavigated(false);
      return;
    }
    if (names?.includes(screen.room) && onNavigate) {
      setNavigated(false);
      onNavigate(screen);
      return;
    }
    setNavigated(true);
  }, [artifact, measureHeight, room, roomsPath, names, onNavigate, state, rawHref]);

  useServerEvent<{ room: string }>('render-done', (data) => {
    if (data.room && data.room !== room) return;
    setNonce(Date.now());
    measureHeight();
  });
  useServerEvent<{ file: string }>('change', (data) => {
    const base = data.file.split('/').pop() ?? '';
    if (!data.file.startsWith(`${roomsPath}/${room}/`)) return;
    if (base === stateFile) {
      setNonce(Date.now());
      measureHeight();
    }
  });

  const render = async () => {
    setBusy(true);
    try {
      await postRender(room, device);
    } finally {
      setBusy(false);
    }
  };

  const resetScreen = useCallback(() => {
    setNavigated(false);
    setNonce(Date.now());
  }, []);

  const src = `${rawHref}?v=${nonce}`;
  const height = contentHeight ?? deviceInfo.height;
  // The room's frame describes the room's own device. When the reviewer picks
  // another device, that device's frame is what the screen is drawn at — the
  // picker's whole job is to show another device. A device that names a frame
  // wins in `roomInfo`, so `info.frame` already carries that rule.
  const frameKind: FrameKind = frame
    ? device === info.device
      ? (info.frame ?? deviceInfo.frame)
      : deviceInfo.frame
    : 'none';
  const drawn: DeviceInfo = { ...deviceInfo, frame: frameKind };
  const metrics = CHROME[frameKind];
  const frameWidth = deviceInfo.width + metrics.x * 2;
  const frameHeight = height + metrics.top + metrics.bottom;
  const scale =
    fit && stageWidth > 0 ? Math.min(1, Math.max(0.2, (stageWidth - 32) / frameWidth)) : 1;
  const frameOffset = { x: metrics.x, y: metrics.top };

  const Empty = ({ children }: { children: React.ReactNode }) => (
    <Box
      mx="auto"
      mt={64}
      maw={380}
      p="lg"
      style={{
        borderRadius: 'var(--mantine-radius-md)',
        border: '1px dashed var(--mantine-color-default-border)',
        backgroundColor: 'var(--mr-panel)',
        textAlign: 'center',
      }}
    >
      <Text size="sm" c="dimmed">
        {children}
      </Text>
    </Box>
  );

  return (
    <Box
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        backgroundColor: 'var(--mr-panel)',
      }}
    >
      <Group
        gap="xs"
        wrap="wrap"
        px="sm"
        py={6}
        style={{ borderBottom: '1px solid var(--mantine-color-default-border)', flexShrink: 0 }}
      >
        <SegmentedControl
          size="xs"
          value={mode}
          onChange={(value) => onMode(value as 'mock' | 'spec')}
          data={[
            { value: 'mock', label: t('mode.mock') },
            { value: 'spec', label: t('mode.spec') },
          ]}
          aria-label={t('mode.label')}
        />
        <Select
          size="xs"
          value={deviceInfo.name}
          onChange={(value) => {
            if (!value) return;
            setDevice(value);
            setContentHeight(null);
            setNonce(Date.now());
          }}
          data={devices.map((entry) => ({
            value: entry.name,
            label: `${entry.name} ${entry.width}×${entry.height}`,
          }))}
          aria-label={t('preview.device')}
          searchable={devices.length > 8}
          allowDeselect={false}
          w={190}
        />
        <Checkbox
          size="xs"
          label={t('preview.frame')}
          checked={frame}
          onChange={(event) => setFrame(event.currentTarget.checked)}
        />
        <Checkbox
          size="xs"
          label={t('preview.fit')}
          checked={fit}
          onChange={(event) => setFit(event.currentTarget.checked)}
        />
        {!compact && (
          <Button
            size="compact-xs"
            variant="default"
            disabled={busy}
            onClick={() => void render()}
            leftSection={busy ? <Loader size={12} color="gray" /> : <Icon name="image" size={13} />}
          >
            {t('preview.makePng')}
          </Button>
        )}
        <Group gap="xs" ml="auto" wrap="nowrap">
          {navigated && (
            <Button
              size="compact-xs"
              variant="light"
              color="gray"
              onClick={resetScreen}
              leftSection={<Icon name="arrow-left" size={13} />}
            >
              {t('artifact.backToArtifact')}
            </Button>
          )}
          <Anchor href={rawHref} target="_blank" rel="noopener noreferrer" size="xs">
            <Group gap={4} wrap="nowrap">
              {t('preview.openRaw')}
              <Icon name="external" size={13} />
            </Group>
          </Anchor>
          <Tooltip label={expanded ? t('preview.minimize') : t('preview.maximize')} withArrow>
            <ActionIcon
              variant={expanded ? 'light' : 'default'}
              color="gray"
              size="md"
              aria-label={expanded ? t('preview.minimize') : t('preview.maximize')}
              aria-pressed={expanded}
              onClick={() => setExpanded((open) => !open)}
            >
              <Icon name={expanded ? 'minimize' : 'maximize'} size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>

      <Group
        gap="xs"
        wrap="wrap"
        px="sm"
        py={4}
        justify="space-between"
        style={{ borderBottom: '1px solid var(--mantine-color-default-border)', flexShrink: 0 }}
      >
        <Breadcrumbs
          separator={<Icon name="arrow-right" size={12} />}
          separatorMargin={4}
          aria-label={t('nav.walk')}
        >
          {trail.map((screen, index) => {
            const current = index === trail.length - 1;
            return (
              <Button
                key={`${index}-${screenKey(screen)}`}
                size="compact-xs"
                variant={current ? 'light' : 'subtle'}
                color="gray"
                onClick={() => onWalk?.(index)}
                disabled={current}
                aria-current={current ? 'page' : undefined}
              >
                {screenLabel(screen, artifact)}
              </Button>
            );
          })}
        </Breadcrumbs>
        {next && (
          <Button
            size="compact-xs"
            variant="light"
            onClick={() => onNavigate?.({ room: next })}
            leftSection={<Icon name="arrow-right" size={13} />}
          >
            {t('nav.next', { room: next })}
          </Button>
        )}
      </Group>

      <Box
        ref={stage}
        className="mr-scroll mr-stage"
        p="md"
        style={{
          position: expanded ? 'fixed' : 'relative',
          inset: expanded ? 0 : undefined,
          zIndex: expanded ? 300 : undefined,
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          backgroundColor: 'var(--mr-page)',
        }}
      >
        {expanded && (
          <Group gap="xs" style={{ position: 'fixed', top: 12, right: 12, zIndex: 301 }}>
            <ActionIcon
              variant="default"
              size="md"
              aria-label={t('preview.minimize')}
              onClick={() => setExpanded(false)}
            >
              <Icon name="minimize" size={15} />
            </ActionIcon>
          </Group>
        )}
        {!info.hasArtifact ? (
          <Empty>{t('preview.noArtifact', { artifact })}</Empty>
        ) : (
          <Box
            style={{
              position: 'relative',
              width: frameWidth * scale,
              height: frameHeight * scale,
              margin: '0 auto',
            }}
          >
            <Box style={{ position: 'absolute', top: 0, left: 0 }}>
              <DeviceFrame
                device={drawn}
                frame={frame}
                scale={scale}
                height={height}
                path={rawHref}
                viewportRef={viewport}
              >
                <iframe
                  ref={iframe}
                  src={src}
                  onLoad={onFrameLoad}
                  title={t('artifact.title')}
                  style={{
                    display: 'block',
                    width: '100%',
                    height: '100%',
                    border: 0,
                    backgroundColor: '#fff',
                  }}
                />
              </DeviceFrame>
            </Box>
            {mode === 'spec' && (
              <BehaviourOverlay
                iframe={iframe}
                promises={promises}
                scale={scale}
                frameOffset={frameOffset}
                active={active}
                hover={hover}
                onActivate={onActivate}
                onHover={onHover}
                nonce={nonce}
              />
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
