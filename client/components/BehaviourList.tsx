// The rail's behaviour section: one row per promise, numbered to match the
// marker the overlay draws on the artifact, and the anchor its leader line
// starts from.
//
// A promise with no `part` is still listed — it is a promise the room keeps, it
// just points at nothing on the screen, so it has no line. Pointing at a row (or
// its marker) lights the other through the state `RoomSurface` lifts. The row is
// named by its own content, and the marker over the artifact is labelled with
// that same name (`promiseLabel`), so a screen reader hears them as one promise.

import { Box, Group, Text } from '@mantine/core';
import type { BehaviourPromise } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useConnectors } from './Connectors.tsx';
import { ToneBadge } from './Status.tsx';

export interface BehaviourListProps {
  promises: BehaviourPromise[];
  active: string | null;
  hover: string | null;
  onActivate: (id: string | null) => void;
  onHover: (id: string | null) => void;
}

export function BehaviourList({
  promises,
  active,
  hover,
  onActivate,
  onHover,
}: BehaviourListProps) {
  const { t } = useI18n();
  const { setRow } = useConnectors();

  if (!promises.length) {
    return (
      <Text size="xs" c="dimmed">
        {t('behaviour.empty')}
      </Text>
    );
  }

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {promises.map((promise, index) => {
        const isLit = active === promise.id || hover === promise.id;
        const isActive = active === promise.id;
        return (
          <Box
            key={`${promise.id}-${index}`}
            component="button"
            type="button"
            className={`mr-behaviour-row${isLit ? ' mr-behaviour-row-lit' : ''}${
              isActive ? ' mr-behaviour-row-active' : ''
            }`}
            onClick={() => onActivate(isActive ? null : promise.id)}
            onMouseEnter={() => onHover(promise.id)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(promise.id)}
            onBlur={() => onHover(null)}
          >
            <Group gap="xs" wrap="nowrap" align="flex-start">
              <span className="mr-behaviour-num" ref={(element) => setRow(promise.id, element)}>
                {index + 1}
              </span>
              <Box style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                <Text size="xs" fw={500} truncate>
                  {promise.scenario ?? promise.id}
                </Text>
                {promise.callout && (
                  <Text size="xs" c="dimmed">
                    {promise.callout}
                  </Text>
                )}
                <Group gap={4} mt={2} wrap="wrap">
                  {promise.part ? (
                    <ToneBadge tone="outline" ff="monospace" size="xs">
                      {promise.part}
                    </ToneBadge>
                  ) : (
                    <Text size="xs" c="dimmed" fs="italic">
                      {t('behaviour.noPart')}
                    </Text>
                  )}
                </Group>
              </Box>
            </Group>
          </Box>
        );
      })}
    </Box>
  );
}
