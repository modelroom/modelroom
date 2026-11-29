// The rail: the brief, the spec and the behaviour, stacked and each scrollable.
//
// It is the room's text, made small. The brief is the record the dashboard reads
// (status, summary, key points, tags) plus its body; the spec is a compact box
// that scrolls; the behaviour is the list of promises the callouts point at. Any
// other doc the room names gets the same box as the spec.

import { useEffect, useState, type ReactNode } from 'react';
import { Box, Card, Group, List, Text } from '@mantine/core';
import { getDoc, type RoomInfo } from '../lib/api.ts';
import { splitFrontmatter, stamp } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { renderDoc } from '../lib/markdown.ts';
import { BehaviourList } from './BehaviourList.tsx';
import { Markdown } from './Markdown.tsx';
import { SpecBox } from './SpecBox.tsx';
import { ToneBadge, toneForStatus } from './Status.tsx';

export interface RoomRailProps {
  room: string;
  roomsPath: string;
  docs: string[];
  info: RoomInfo;
  active: string | null;
  hover: string | null;
  onActivate: (id: string | null) => void;
  onHover: (id: string | null) => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card withBorder radius="md" padding="sm">
      <Text size="xs" fw={600} tt="uppercase" c="dimmed" mb={6} style={{ letterSpacing: '0.04em' }}>
        {title}
      </Text>
      {children}
    </Card>
  );
}

/** The brief: the record's fields, then the doc's own body if there is one. */
function BriefBox({ room, name, info }: { room: string; name: string; info: RoomInfo }) {
  const { t, lang } = useI18n();
  const [body, setBody] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const data = await getDoc(room, name).catch(() => null);
      if (!alive || !data || data.error) return;
      setBody(splitFrontmatter(data.text).body);
    })();
    return () => {
      alive = false;
    };
  }, [room, name]);

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Group gap={6} wrap="wrap">
        {info.status && <ToneBadge tone={toneForStatus(info.status)}>{info.status}</ToneBadge>}
        {info.deprecated && (
          <ToneBadge tone="destructive">{t('dashboard.archivedBadge')}</ToneBadge>
        )}
      </Group>
      {info.summary && <Text size="sm">{info.summary}</Text>}
      {info.keyPoints.length > 0 && (
        <Box>
          <Text size="xs" c="dimmed" fw={500}>
            {t('brief.keyPoints')}
          </Text>
          <List size="xs" spacing={2} mt={2}>
            {info.keyPoints.map((point) => (
              <List.Item key={point}>{point}</List.Item>
            ))}
          </List>
        </Box>
      )}
      {info.tags.length > 0 && (
        <Group gap={4} wrap="wrap">
          {info.tags.map((tag) => (
            <ToneBadge key={tag} tone="outline">
              {tag}
            </ToneBadge>
          ))}
        </Group>
      )}
      <Text size="xs" c="dimmed">
        {t('brief.updated')} {stamp(info.updatedAt, lang)}
      </Text>
      {body && body.trim() && (
        <Box className="mr-scroll mr-brief-body" tabIndex={0}>
          <Markdown source={body} render={renderDoc} />
        </Box>
      )}
    </Box>
  );
}

export function RoomRail({
  room,
  roomsPath,
  docs,
  info,
  active,
  hover,
  onActivate,
  onHover,
}: RoomRailProps) {
  const { t } = useI18n();

  const section = (name: string): { title: string; content: ReactNode } | null => {
    if (name === 'BRIEF.md') {
      return {
        title: t('brief.title'),
        content: <BriefBox room={room} name={name} info={info} />,
      };
    }
    if (name === 'SPEC.md') {
      return {
        title: t('spec.title'),
        content: <SpecBox room={room} roomsPath={roomsPath} name={name} />,
      };
    }
    if (name === 'BEHAVIOUR.md') {
      return {
        title: t('behaviour.title'),
        content: (
          <BehaviourList
            promises={info.behaviours}
            active={active}
            hover={hover}
            onActivate={onActivate}
            onHover={onHover}
          />
        ),
      };
    }
    return { title: name, content: <SpecBox room={room} roomsPath={roomsPath} name={name} /> };
  };

  return (
    <Box className="mr-rail mr-scroll" p="xs" tabIndex={0}>
      <Box style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {docs.map((name) => {
          const built = section(name);
          if (!built) return null;
          return (
            <Section key={name} title={built.title}>
              {built.content}
            </Section>
          );
        })}
      </Box>
    </Box>
  );
}
