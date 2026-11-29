// The dashboard's preview: a room, from the right, without leaving the list.
//
// It is the same surface a room shows — the framed mock, the callouts and the
// rail — in `compact` form, with one way out that is not a back button: "open
// room", which goes to the detail view. There is no chat and no editing here:
// the browser never writes a room.
//
// A link inside the mock walks the drawer's own walk. The walk is the drawer's,
// not the dashboard's address: the list stays where it is, and the drawer's
// breadcrumb is the way back.

import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Drawer, Group, Loader, Text } from '@mantine/core';
import { getRoom, type RoomResponse } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Icon } from './Icon.tsx';
import { hrefFor, sameScreen, type Screen } from './PreviewStage.tsx';
import { RoomSurface } from './RoomSurface.tsx';
import { ToneBadge, toneForStatus } from './Status.tsx';

export function RoomPreview({ room, onClose }: { room: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const [walk, setWalk] = useState<Screen[]>(() => (room ? [{ room }] : []));
  const [data, setData] = useState<RoomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The list asks for a room; a link inside the mock moves the drawer to another
  // one without leaving the list. A new room starts a new walk.
  useEffect(() => {
    setWalk(room ? [{ room }] : []);
  }, [room]);

  const screen = walk[walk.length - 1] ?? null;
  const target = screen?.room ?? null;
  const artifact = data?.config.artifact ?? 'index.html';

  const navigate = useCallback((next: Screen) => {
    setWalk((current) => {
      const here = current[current.length - 1];
      if (here && sameScreen(here, next)) return current;
      return [...current, next];
    });
  }, []);

  const walkTo = useCallback((index: number) => {
    setWalk((current) =>
      index >= 0 && index < current.length - 1 ? current.slice(0, index + 1) : current,
    );
  }, []);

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
        else if (response.room.name === target) setData(response);
      } catch {
        if (alive) setError(t('room.cannotLoad'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [target, t]);

  const info = data?.room;
  // The drawer's title follows the walk's screen, not the last room's data.
  const title = info?.name === target ? info.title || target : (target ?? '');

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
            href={screen ? hrefFor(screen, artifact) : '/'}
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
      ) : !data || !target || data.room.name !== target ? (
        <Group justify="center" p="xl">
          <Loader size="sm" />
        </Group>
      ) : (
        <Box style={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <RoomSurface
            key={target}
            room={target}
            roomsPath={data.config.rooms}
            artifact={data.config.artifact}
            docs={data.config.docs}
            info={data.room}
            devices={data.config.devices}
            names={data.names}
            walk={walk}
            onNavigate={navigate}
            onWalk={walkTo}
            compact
          />
        </Box>
      )}
    </Drawer>
  );
}
