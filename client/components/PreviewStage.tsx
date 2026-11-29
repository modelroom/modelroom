// The preview: the artifact in a device frame, with the behaviour callouts over
// it.
//
// The frame's natural box is the device's width plus its bezel; the whole thing
// is scaled by `min(1, (stageWidth - padding) / frameWidth)` when fit is on, so
// a desktop mock still reads on a laptop. The iframe is same-origin (served from
// this server), so the stage can measure the artifact's height and place the
// callouts over the elements the promises name.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Anchor,
  Box,
  Button,
  Checkbox,
  Group,
  Loader,
  SegmentedControl,
  Text,
  Tooltip,
} from '@mantine/core';
import { postRender, type BehaviourPromise, type DeviceInfo, type RoomInfo } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useServerEvent } from '../hooks/useServerEvents.tsx';
import { BehaviourOverlay } from './BehaviourOverlay.tsx';
import { CHROME, DeviceFrame } from './DeviceFrame.tsx';
import { Icon } from './Icon.tsx';

export interface PreviewStageProps {
  room: string;
  roomsPath: string;
  artifact: string;
  info: RoomInfo;
  devices: DeviceInfo[];
  /** Every room's name: a link inside the mock may walk to another one. */
  names?: string[];
  /** Follow a link inside the mock: the surface reloads as that room. */
  onNavigate?: (room: string) => void;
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

  // The room can change the device it renders at; follow it.
  useEffect(() => {
    setDevice(info.device);
  }, [info.device, room]);

  // Leaving for another room starts over: this room's screen, not the last click's.
  useEffect(() => {
    setNavigated(false);
    setExpanded(false);
    setContentHeight(null);
    setNonce(Date.now());
  }, [room]);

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

  // A link inside the mock can walk to another room's screen. When it does, the
  // whole surface follows — the header, the rail and the callouts become that
  // room's — so what a reviewer reads is always what is on screen. A screen that
  // is not another room's artifact keeps the way back instead.
  const onFrameLoad = useCallback(() => {
    measureHeight();
    let path = '';
    try {
      path = iframe.current?.contentWindow?.location.pathname ?? '';
    } catch {
      setNavigated(true); // cross-origin: it certainly left
      return;
    }
    const own = `/files/${roomsPath}/${room}/${artifact}`;
    const prefix = `/files/${roomsPath}/`;
    const rest = path.startsWith(prefix) ? path.slice(prefix.length) : '';
    const cut = rest.indexOf('/');
    const next = cut > 0 ? decodeURIComponent(rest.slice(0, cut)) : '';
    if (path !== own && next && next !== room && names?.includes(next) && onNavigate) {
      setNavigated(false);
      onNavigate(next);
      return;
    }
    setNavigated(Boolean(path) && path !== own);
  }, [artifact, measureHeight, room, roomsPath, names, onNavigate]);

  useServerEvent<{ room: string }>('render-done', (data) => {
    if (data.room && data.room !== room) return;
    setNonce(Date.now());
    measureHeight();
  });
  useServerEvent<{ file: string }>('change', (data) => {
    const base = data.file.split('/').pop() ?? '';
    if (!data.file.startsWith(`${roomsPath}/${room}/`)) return;
    if (base === artifact) {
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

  const resetArtifact = useCallback(() => {
    setNavigated(false);
    setNonce(Date.now());
  }, []);

  const rawHref = `/files/${roomsPath}/${room}/${artifact}`;
  const src = `${rawHref}?v=${nonce}`;
  const height = contentHeight ?? deviceInfo.height;
  const metrics = CHROME[frame ? deviceInfo.frame : 'none'];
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
        <SegmentedControl
          size="xs"
          value={deviceInfo?.name}
          onChange={(value) => {
            setDevice(value);
            setContentHeight(null);
            setNonce(Date.now());
          }}
          data={devices.map((entry) => ({
            value: entry.name,
            label: `${entry.name} ${entry.width}×${entry.height}`,
          }))}
          aria-label={t('preview.device')}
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
              onClick={resetArtifact}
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
                device={deviceInfo}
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
