// The small, repeated pieces: a badge that speaks the tool's tones, and the
// server/stream status pill the dashboard and the room share.

import type { ReactNode } from 'react';
import { Badge, Box, Loader, type BadgeProps } from '@mantine/core';
import { TONES, type Tone } from '../theme.ts';
import { useI18n } from '../lib/i18n.tsx';

/** A brief's `Status:` picks the tone — adopted/approved is the good one. */
export function toneForStatus(status: string | null | undefined): Tone {
  const value = String(status ?? '').toLowerCase();
  if (/adopt|approv|done|complete|accept/.test(value)) return 'success';
  if (/review/.test(value)) return 'warning';
  return 'muted';
}

export function ToneBadge({
  tone = 'default',
  children,
  ...rest
}: { tone?: Tone; children: ReactNode } & Omit<BadgeProps, 'color' | 'variant'>) {
  return (
    <Badge size="sm" radius="sm" {...TONES[tone]} {...rest}>
      {children}
    </Badge>
  );
}

/**
 * Whether the SSE stream is up and what the server says it is doing. It is the
 * same widget in the dashboard and in a room, so it lives here.
 */
export function ServerStatus({
  connected,
  busy,
  message,
}: {
  connected: boolean;
  busy: boolean;
  message?: string;
}) {
  const { t } = useI18n();
  return (
    <ToneBadge
      tone={connected ? 'outline' : 'destructive'}
      leftSection={
        busy ? (
          <Loader size={10} color="currentColor" />
        ) : (
          <Box
            w={6}
            h={6}
            style={{
              borderRadius: 999,
              backgroundColor: connected ? 'var(--mr-success)' : 'var(--mr-danger)',
            }}
          />
        )
      }
    >
      {connected ? message || t('common.ready') : t('common.reconnecting')}
    </ToneBadge>
  );
}
