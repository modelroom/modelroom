// The dashboard's preview: a room, from the right, without leaving the list.
//
// It is the same surface a room shows — the framed mock, the callouts and the
// rail — in `compact` form, with one way out that is not a back button: "open
// room", which goes to the detail view. There is no chat and no editing here:
// the browser never writes a room.

import { useEffect, useState } from 'react';
import { Box, Button, Drawer, Group, Loader, Text } from '@mantine/core';
import { getRoom, type RoomResponse } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Icon } from './Icon.tsx';
import { RoomSurface } from './RoomSurface.tsx';
import { ToneBadge, toneForStatus } from './Status.tsx';

export function RoomPreview({ room, onClose }: { room: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const [target, setTarget] = useState<string | null>(room);
  const [data, setData] = useState<RoomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The list asks for a room; a link inside the mock moves the drawer to another
  // one without leaving the list.
  useEffect(() => {
    setTarget(room);
  }, [room]);

  useEffect(() => {
    if (!target) return undefined;
    let alive = true;
    setData(null);
    setError(null);
    void (async () => {
      try {
        const response = await getRoom(target);
        if (!alive) return;
        const maybe = response as unknown as { error?: string };
        if (maybe.error || !response.room) setError(maybe.error ?? t('room.cannotLoad'));
        else setData(response);
      } catch {
        if (alive) setError(t('room.cannotLoad'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [target, t]);

  const info = data?.room;
  const title = info?.title || target || '';

  return (
    <Drawer
      opened={room !== null}
      onClose={onClose}
      position="right"
      size="min(1100px, 92vw)"
      padding={0}
      styles={{
        body: { padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
      }}
      title={
        <Group gap="xs" wrap="nowrap" style={{ width: '100%' }}>
          <Text fw={600} truncate style={{ minWidth: 0 }}>
            {title}
          </Text>
          {info?.status && <ToneBadge tone={toneForStatus(info.status)}>{info.status}</ToneBadge>}
          <Button
            ml="auto"
            mr="md"
            component="a"
            href={target ? `/rooms/${encodeURIComponent(target)}` : '/'}
            size="compact-xs"
            leftSection={<Icon name="arrow-right" size={13} />}
          >
            {t('dashboard.openRoom')}
          </Button>
        </Group>
      }
    >
      {error ? (
        <Box p="md">
          <Text size="sm" c="danger">
            {error}
          </Text>
        </Box>
      ) : !data ? (
        <Group justify="center" p="xl">
          <Loader size="sm" />
        </Group>
      ) : (
        <Box style={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <RoomSurface
            key={target ?? ''}
            room={target as string}
            roomsPath={data.config.rooms}
            artifact={data.config.artifact}
            docs={data.config.docs}
            info={data.room}
            devices={data.config.devices}
            names={data.names}
            onNavigate={setTarget}
            compact
          />
        </Box>
      )}
    </Drawer>
  );
}
