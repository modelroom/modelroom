// The room surface: the framed mock on the left, the rail on the right.
//
// It is the one surface a room and the dashboard's preview drawer share; the
// drawer asks for it `compact` (no make-png, tighter rail). The interaction
// state — which promise is active, which is hovered — lives here so a marker on
// the artifact and its row in the rail light each other up, and the leader line
// between them is drawn over both panes.
//
// Two modes: `mock` is the screen alone, `spec` adds the behaviour — the markers,
// the leader lines and the emphasis. The choice is remembered per browser.
//
// A link inside the mock can walk to another screen; `onNavigate` hands that
// screen to whoever owns the address and the walk, and the surface reloads as it.
// The walk's last screen is the one on view: its room is the header's, its state
// is the iframe's.

import { useState } from 'react';
import { Box } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { DeviceInfo, RoomInfo } from '../lib/api.ts';
import { load, save } from '../lib/storage.ts';
import { Connectors } from './Connectors.tsx';
import { PreviewStage, type Screen } from './PreviewStage.tsx';
import { RoomRail } from './RoomRail.tsx';
import { Split, SplitHandle, SplitPanel } from './Split.tsx';

/** `mock` shows the screen alone; `spec` shows the behaviour over it. */
export type SurfaceMode = 'mock' | 'spec';

const MODE_KEY = 'modelroom.mode';

export interface RoomSurfaceProps {
  room: string;
  roomsPath: string;
  artifact: string;
  docs: string[];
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
  names,
  onNavigate,
  onWalk,
  walk,
  compact,
}: RoomSurfaceProps) {
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [mode, setMode] = useState<SurfaceMode>(() => {
    const stored = load<SurfaceMode | null>(MODE_KEY, null);
    return stored === 'mock' || stored === 'spec' ? stored : 'spec';
  });
  const narrow = useMediaQuery('(max-width: 900px)');

  const chooseMode = (next: SurfaceMode) => {
    setMode(next);
    save(MODE_KEY, next);
  };

  const preview = (
    <PreviewStage
      room={room}
      roomsPath={roomsPath}
      artifact={artifact}
      info={info}
      devices={devices}
      names={names}
      onNavigate={onNavigate}
      onWalk={onWalk}
      walk={walk}
      state={walk?.[walk.length - 1]?.state}
      mode={mode}
      onMode={chooseMode}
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
    <Connectors enabled={mode === 'spec'} lit={active ?? hover}>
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
