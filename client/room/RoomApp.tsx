// The room: one framed mock, with the callouts over it and the rail beside it.
//
// There is no chat and no session any more — the agent is run by the project's
// own tooling — so the room is a viewer: the header says what the room is, and
// the surface is the mock.

import { useCallback, useEffect, useState } from 'react';
import { Alert, AppShell, Box, Button, Group, Loader, Text } from '@mantine/core';
import { getRoom, type RoomResponse } from '../lib/api.ts';
import { useI18n, type MessageKey } from '../lib/i18n.tsx';
import { useServerEvent, useServerEvents } from '../hooks/useServerEvents.tsx';
import { Icon } from '../components/Icon.tsx';
import { RoomSurface } from '../components/RoomSurface.tsx';
import { ServerStatus, ToneBadge, toneForStatus } from '../components/Status.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { RoomActions } from './RoomActions.tsx';

const roomFromPath = (): string =>
  decodeURIComponent(location.pathname.replace(/^\/rooms\//, '').split('?')[0] ?? '');

export function RoomApp() {
  const { t } = useI18n();
  const [room, setRoom] = useState<string>(roomFromPath);
  const [data, setData] = useState<RoomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { status, connected } = useServerEvents();

  // A link inside the mock walks the room itself, so the address bar follows and
  // back returns to the room you came from.
  useEffect(() => {
    const onPop = () => setRoom(roomFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = useCallback(
    (next: string) => {
      if (!next || next === room) return;
      history.pushState(null, '', `/rooms/${encodeURIComponent(next)}`);
      setRoom(next);
    },
    [room],
  );

  const reload = useCallback(() => {
    void (async () => {
      try {
        const response = await getRoom(room);
        const maybe = response as unknown as { error?: string };
        if (maybe.error || !response.room) setError(maybe.error ?? t('room.cannotLoad'));
        else setData(response);
      } catch {
        setError(t('room.cannotLoad'));
      }
    })();
  }, [room, t]);

  useEffect(() => {
    reload();
  }, [reload]);
  useServerEvent<{ room: string }>('render-done', (event) => {
    if (!event.room || event.room === room) reload();
  });
  useServerEvent<{ file: string }>('change', (event) => {
    if (event.file.startsWith(`${data?.config.rooms ?? 'rooms'}/${room}/`)) reload();
  });

  const title = data?.room.title ?? data?.room.name ?? room;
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

  if (!data) {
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
          room={room}
          roomsPath={config.rooms}
          artifact={config.artifact}
          docs={config.docs}
          info={data.room}
          devices={config.devices}
          names={data.names}
          onNavigate={navigate}
        />
      </AppShell.Main>
    </AppShell>
  );
}
