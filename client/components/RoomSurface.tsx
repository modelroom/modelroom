// The room surface: the framed mock on the left, the rail on the right.
//
// It is the one surface a room and the dashboard's preview drawer share; the
// drawer asks for it `compact` (no make-png, tighter rail). The interaction
// state — which promise is active, which is hovered — lives here so a marker on
// the artifact and its row in the rail light each other up, and the leader line
// between them is drawn over both panes.

import { useState } from 'react';
import { Box } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { DeviceInfo, RoomInfo } from '../lib/api.ts';
import { Connectors } from './Connectors.tsx';
import { PreviewStage } from './PreviewStage.tsx';
import { RoomRail } from './RoomRail.tsx';
import { Split, SplitHandle, SplitPanel } from './Split.tsx';

export interface RoomSurfaceProps {
  room: string;
  roomsPath: string;
  artifact: string;
  docs: string[];
  info: RoomInfo;
  devices: DeviceInfo[];
  /** the dashboard drawer: no make-png, tighter rail */
  compact?: boolean;
}

export function RoomSurface({
  room,
  roomsPath,
  artifact,
  docs,
  info,
  devices,
  compact,
}: RoomSurfaceProps) {
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const narrow = useMediaQuery('(max-width: 900px)');

  const preview = (
    <PreviewStage
      room={room}
      roomsPath={roomsPath}
      artifact={artifact}
      info={info}
      devices={devices}
      active={active}
      hover={hover}
      onActivate={setActive}
      onHover={setHover}
      compact={compact}
    />
  );

  const rail = (
    <RoomRail
      room={room}
      roomsPath={roomsPath}
      docs={docs}
      info={info}
      active={active}
      hover={hover}
      onActivate={setActive}
      onHover={setHover}
    />
  );

  if (narrow) {
    return (
      <Box
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box style={{ height: '62vh', minHeight: 360, display: 'flex' }}>{preview}</Box>
        <Box style={{ flexShrink: 0, borderTop: '1px solid var(--mantine-color-default-border)' }}>
          {rail}
        </Box>
      </Box>
    );
  }

  return (
    <Connectors enabled lit={active ?? hover}>
      <Split
        orientation="horizontal"
        autoSaveId={`modelroom.surface.${compact ? 'compact' : 'full'}`}
        style={{ flex: 1, minHeight: 0 }}
      >
        <SplitPanel defaultSize="68%" minSize="40%">
          {preview}
        </SplitPanel>
        <SplitHandle />
        <SplitPanel defaultSize="32%" minSize="260px">
          {rail}
        </SplitPanel>
      </Split>
    </Connectors>
  );
}
