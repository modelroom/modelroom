// The room: one framed mock, with the callouts over it and the rail beside it.
//
// There is no chat and no session any more — the agent is run by the project's
// own tooling — so the room is a viewer: the header says what the room is, and
// the surface is the mock.
//
// A link inside the mock walks the flow. The walk — the screens that got here —
// lives in the address's history state, so a crumb, the browser's back and a
// reload all land on the same screen. The address is the walk's last screen; a
// link to a room's other state (`index-error.html`) is a query on that address,
// not a second room.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppShell, Box, Button, Group, Loader, Text } from '@mantine/core';
import { getRoom, type RoomResponse } from '../lib/api.ts';
import { useI18n, type MessageKey } from '../lib/i18n.tsx';
import { useServerEvent, useServerEvents } from '../hooks/useServerEvents.tsx';
import { Icon } from '../components/Icon.tsx';
import {
  hrefFor,
  isScreen,
  sameScreen,
  screenFromAddress,
  type Screen,
} from '../components/PreviewStage.tsx';
import { RoomSurface } from '../components/RoomSurface.tsx';
import { ServerStatus, ToneBadge, toneForStatus } from '../components/Status.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { RoomActions } from './RoomActions.tsx';

/** The walk stored in the address's history state, when it is a walk. */
function storedWalk(): Screen[] | null {
  const raw = (history.state as { walk?: unknown } | null)?.walk;
  if (!Array.isArray(raw) || !raw.length || !raw.every(isScreen)) return null;
  const last = raw[raw.length - 1] as Screen;
  return sameScreen(last, screenFromAddress()) ? (raw as Screen[]) : null;
}

export function RoomApp() {
  const { t } = useI18n();
  const [walk, setWalk] = useState<Screen[]>(() => storedWalk() ?? [screenFromAddress()]);
  const [data, setData] = useState<RoomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { status, connected } = useServerEvents();
  const artifactRef = useRef('index.html');

  const screen = walk[walk.length - 1] ?? { room: '' };
  const room = screen.room;
  const artifact = data?.config.artifact ?? 'index.html';

  // A room's own artifact and its states are the same address, so the walk's
  // last screen is the address bar. A crumb, the next affordance and a link all
  // push one entry; the browser's back reads the walk back out of it.
  const navigate = useCallback(
    (next: Screen) => {
      const here = walk[walk.length - 1];
      if (here && sameScreen(here, next)) return;
      const longer = [...walk, next];
      setWalk(longer);
      history.pushState({ walk: longer }, '', hrefFor(next, artifact));
    },
    [walk, artifact],
  );

  const walkTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= walk.length - 1) return;
      const shorter = walk.slice(0, index + 1);
      const last = shorter[shorter.length - 1] as Screen;
      setWalk(shorter);
      history.pushState({ walk: shorter }, '', hrefFor(last, artifact));
    },
    [walk, artifact],
  );

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const raw = (event.state as { walk?: unknown } | null)?.walk;
      const next =
        Array.isArray(raw) && raw.length && raw.every(isScreen)
          ? (raw as Screen[])
          : [screenFromAddress(artifactRef.current)];
      setWalk(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // The walk's states are only states when the artifact is not one of them.
  useEffect(() => {
    const name = data?.config.artifact;
    if (!name) return;
    artifactRef.current = name;
    setWalk((current) => {
      const next = current.map((entry) => (entry.state === name ? { room: entry.room } : entry));
      return next.some((entry, index) => !sameScreen(entry, current[index] as Screen))
        ? next
        : current;
    });
  }, [data?.config.artifact]);

  const reload = useCallback(() => {
    void (async () => {
      try {
        const response = await getRoom(room);
        const maybe = response as unknown as { error?: string };
        if (maybe.error || !response.room) {
          setError(maybe.error ?? t('room.cannotLoad'));
          return;
        }
        if (response.room.name !== room) return;
        setData(response);
        setError(null);
      } catch {
        setError(t('room.cannotLoad'));
      }
    })();
  }, [room, t]);

  // The screen and its docs change together: when the walk moves to another
  // room, the old room's header and rail are never shown over the new screen.
  useEffect(() => {
    setData(null);
    setError(null);
    reload();
  }, [reload]);

  useServerEvent<{ room: string }>('render-done', (event) => {
    if (!event.room || event.room === room) reload();
  });
  useServerEvent<{ file: string }>('change', (event) => {
    if (event.file.startsWith(`${data?.config.rooms ?? 'rooms'}/${room}/`)) reload();
  });

  // The title follows the walk's room, not the last room's data: while another
  // room loads, the address and the tab name the room being walked to.
  const title = data?.room.name === room ? (data.room.title ?? data.room.name) : room;
  useEffect(() => {
    document.title = `${title} — modelroom`;
  }, [title]);

  if (error) {
    return (
      <Box h="100%" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <Alert color="danger" title={t('room.cannotOpen')} maw={420}>
          <Text size="sm" c="dimmed">
            {error}
          </Text>
          <Button
            component="a"
            href="/"
            size="compact-sm"
            variant="default"
            mt="sm"
            leftSection={<Icon name="arrow-left" size={14} />}
          >
            {t('common.rooms')}
          </Button>
        </Alert>
      </Box>
    );
  }

  // The header and the rail are the room on screen: while the walk moves to
  // another room, the old room's docs are never drawn over the new screen.
  if (!data || data.room.name !== room) {
    return (
      <Group h="100%" gap="xs" justify="center" c="dimmed">
        <Loader size="sm" />
        <Text size="sm">{t('room.loading')}</Text>
      </Group>
    );
  }

  const { config } = data;
  const busy = status?.phase === 'rendering';

  return (
    <AppShell header={{ height: 48 }} padding={0} withBorder={false}>
      <AppShell.Header>
        <Group h="100%" gap="xs" px="sm" wrap="nowrap">
          <Button
            component="a"
            href="/"
            variant="subtle"
            color="gray"
            size="compact-sm"
            leftSection={<Icon name="arrow-left" size={15} />}
          >
            {t('common.rooms')}
          </Button>
          <Text fw={600} truncate>
            {title}
          </Text>
          <ToneBadge tone="secondary">{t(`room.${config.kind}` as MessageKey)}</ToneBadge>
          {data.room.status && (
            <ToneBadge tone={toneForStatus(data.room.status)}>{data.room.status}</ToneBadge>
          )}
          <Box visibleFrom="md">
            <ToneBadge tone="outline" ff="monospace">
              {config.rooms}/{data.room.name}
            </ToneBadge>
          </Box>
          <RoomActions
            room={data.room}
            names={data.names ?? [data.room.name]}
            prefix={config.rooms}
          />

          <Group gap="xs" ml="auto" wrap="nowrap">
            <ThemeToggle />
            <ServerStatus connected={connected} busy={busy} message={status?.message} />
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Main
        style={{
          height: 'calc(100dvh - 48px)',
          display: 'flex',
          flexDirection: 'column',
          borderTop: '1px solid var(--mantine-color-default-border)',
        }}
      >
        <RoomSurface
          key={room}
          room={room}
          roomsPath={config.rooms}
          artifact={config.artifact}
          docs={config.docs}
          info={data.room}
          devices={config.devices}
          names={data.names}
          onNavigate={navigate}
          onWalk={walkTo}
          walk={walk}
        />
      </AppShell.Main>
    </AppShell>
  );
}
