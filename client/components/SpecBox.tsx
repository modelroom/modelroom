// A compact, scrollable, read-only box for one doc.
//
// The old room had a tab per doc, a diff and a "seen" baseline; nobody edited
// the markdown, so all of that is gone. What is left is the rendered doc in a
// small box that scrolls itself, so the rail stays a rail.

import { useEffect, useState } from 'react';
import { Box, Group, Loader, Text } from '@mantine/core';
import { getDoc } from '../lib/api.ts';
import { docLabel } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { renderDoc } from '../lib/markdown.ts';
import { useServerEvent } from '../hooks/useServerEvents.tsx';
import { Icon } from './Icon.tsx';
import { Markdown } from './Markdown.tsx';

export interface SpecBoxProps {
  room: string;
  roomsPath: string;
  name: string;
}

export function SpecBox({ room, roomsPath, name }: SpecBoxProps) {
  const { t } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const data = await getDoc(room, name).catch(() => null);
      if (!alive) return;
      if (!data || data.error) {
        setText(null);
        return;
      }
      setMissing(Boolean(data.missing));
      setText(data.text);
    })();
    return () => {
      alive = false;
    };
  }, [room, name]);

  useServerEvent<{ file: string }>('change', (data) => {
    const base = data.file.split('/').pop() ?? '';
    if (data.file.startsWith(`${roomsPath}/${room}/`) && base === name) {
      void (async () => {
        const next = await getDoc(room, name).catch(() => null);
        if (!next || next.error) return;
        setMissing(Boolean(next.missing));
        setText(next.text);
      })();
    }
  });

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Group gap={6} wrap="nowrap" mb={6}>
        <Icon name="file" size={13} />
        <Text size="xs" ff="monospace" c="dimmed">
          {docLabel(name)}
        </Text>
      </Group>
      <Box className="mr-scroll mr-spec-box" tabIndex={0}>
        {text === null ? (
          <Group justify="center" py="md">
            <Loader size="xs" />
          </Group>
        ) : missing ? (
          <Text size="xs" c="dimmed">
            {t('docs.missing', { name })}
          </Text>
        ) : (
          <Markdown source={text} render={renderDoc} />
        )}
      </Box>
    </Box>
  );
}
