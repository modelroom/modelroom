// The workshop — a Storybook without the dependency tree.
//
// Every Mantine component the tool wires up can be seen here on its own, before
// it is used for real. It is served at `/web/kit.html`, it is the same bundle as
// the room, and it needs no build of its own: add a section below when you add a
// component, and a change is still reviewable in one screenshot.
//
// The two sections that matter for the mock room are the device frames and the
// callouts: a reviewer can see every frame kind and a marker with the leader
// line that ties it to its row, without opening a room.

import { useState, type ReactNode } from 'react';
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Code,
  Divider,
  Group,
  Loader,
  MultiSelect,
  Paper,
  Pill,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { Markdown } from './components/Markdown.tsx';
import { CopyButton } from '@mantine/core';
import { BehaviourList } from './components/BehaviourList.tsx';
import { DeviceFrame } from './components/DeviceFrame.tsx';
import { Icon, ICON_NAMES } from './components/Icon.tsx';
import { Split, SplitHandle, SplitPanel } from './components/Split.tsx';
import { ToneBadge } from './components/Status.tsx';
import { FacetFilter, SYNC_LIMIT } from './dashboard/FacetFilter.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { AddRoomDialog } from './components/AddRoomDialog.tsx';
import { RenameRoomDialog } from './components/RenameRoomDialog.tsx';
import { DeleteRoomDialog } from './components/DeleteRoomDialog.tsx';
import { UpdateBadge } from './components/UpdateNotice.tsx';
import type { BehaviourPromise, DeviceInfo, Facet, RoomInfo, UpdateInfo } from './lib/api.ts';
import { useI18n } from './lib/i18n.tsx';
import { renderDoc } from './lib/markdown.ts';

const SAMPLE_DOC = `# Spec

What the artifact cannot show.

| Key | Value |
| --- | --- |
| device | tablet 1024 |
| states | idle, error |

> A statement lives in one file.
`;

const SAMPLE_BEHAVIOUR: BehaviourPromise[] = [
  {
    id: 'sign-in-1',
    part: 'submit',
    callout: 'Checks the details and signs in',
    scenario: 'correct credentials',
  },
  {
    id: 'sign-in-2',
    part: 'email',
    callout: 'Explains in one sentence why not',
    scenario: 'wrong credentials',
  },
  { id: 'sign-in-3', part: null, callout: null, scenario: 'the screen opens focused' },
];

const FRAME_DEVICES: DeviceInfo[] = [
  { name: 'browser', width: 520, height: 300, rotated: false, frame: 'browser' },
  { name: 'tablet', width: 380, height: 300, rotated: false, frame: 'tablet' },
  { name: 'phone', width: 200, height: 380, rotated: false, frame: 'phone' },
  { name: 'none', width: 300, height: 200, rotated: false, frame: 'none' },
];

function Screen({ label }: { label: string }) {
  return (
    <Box
      style={{
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(160deg, #faf9f7, #eceae6)',
        color: '#1c1917',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <Text size="sm">{label}</Text>
    </Box>
  );
}

/** 1000 candidates: one past the point where the control virtualises. */
const BIG_FACET: Facet = {
  key: 'component',
  kind: 'array',
  control: 'checkboxes',
  values: Array.from({ length: 1000 }, (_, index) => ({
    value: `component-${String(index + 1).padStart(4, '0')}`,
    count: (index % 7) + 1,
  })),
};

/** 12 candidates: the plain `MultiSelect` path. */
const SMALL_FACET: Facet = {
  key: 'tags',
  kind: 'array',
  control: 'checkboxes',
  values: ['auth', 'form', 'error', 'empty', 'loading', 'mobile'].map((value, index) => ({
    value,
    count: index + 1,
  })),
};

const SINGLE_FACET: Facet = {
  key: 'status',
  kind: 'string',
  control: 'radio',
  values: [
    { value: 'draft', count: 4 },
    { value: 'review', count: 2 },
    { value: 'adopted', count: 1 },
  ],
};

const SAMPLE_ROOM: RoomInfo = {
  name: 'checkout',
  title: 'Checkout',
  status: 'review',
  summary: 'The order review, before the payment method is asked for.',
  tags: ['form', 'payment'],
  keyPoints: [],
  version: 2,
  deprecated: false,
  updatedAt: Date.now() - 1000 * 60 * 60 * 5,
  sortAt: Date.now() - 1000 * 60 * 60 * 5,
  createdAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
  device: 'tablet',
  hasArtifact: true,
  hasThumb: true,
  thumbStale: false,
  artifactUrl: '/files/rooms/checkout/index.html',
  thumbUrl: '/files/rooms/checkout/index.png',
  behaviours: SAMPLE_BEHAVIOUR,
  behaviourIds: SAMPLE_BEHAVIOUR.map((promise) => promise.id),
};

const SAMPLE_NAMES = ['checkout', 'sign-in', 'cart'];

/** The update notice, in the one state it can be in now. */
const SAMPLE_UPDATE: UpdateInfo = {
  current: '0.5.0',
  latest: '0.6.0',
  available: true,
  checkedAt: Date.now(),
  enabled: true,
  command: 'npm install --save-dev modelroom@latest && npm run modelroom update',
};

function DialogsDemo() {
  const { t } = useI18n();
  const [add, setAdd] = useState(false);
  const [rename, setRename] = useState(false);
  const [remove, setRemove] = useState(false);
  return (
    <Stack gap="sm">
      <Group gap="xs">
        <Button variant="default" size="compact-sm" onClick={() => setAdd(true)}>
          {t('dashboard.addRoom')}
        </Button>
        <Button variant="default" size="compact-sm" onClick={() => setRename(true)}>
          {t('room.rename')}
        </Button>
        <Button variant="default" size="compact-sm" onClick={() => setRemove(true)}>
          {t('room.remove')}
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        Try: an empty name, <Code>Sign-in</Code> (invalid), <Code>cart</Code> (taken), then a free
        name. In the delete dialog, type <Code>checkout</Code> to enable the button.
      </Text>
      <AddRoomDialog
        opened={add}
        onClose={() => setAdd(false)}
        names={SAMPLE_NAMES}
        prefix="rooms"
        onCreated={() => setAdd(false)}
      />
      <RenameRoomDialog
        opened={rename}
        onClose={() => setRename(false)}
        current="checkout"
        names={SAMPLE_NAMES}
        prefix="rooms"
        onRenamed={() => setRename(false)}
      />
      <DeleteRoomDialog
        opened={remove}
        onClose={() => setRemove(false)}
        room={SAMPLE_ROOM}
        prefix="rooms"
        onDeleted={() => setRemove(false)}
      />
    </Stack>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="lg">
      <Title order={2} fz="sm">
        {title}
      </Title>
      {hint && (
        <Text size="xs" c="dimmed" mt={2} mb="md">
          {hint}
        </Text>
      )}
      <Box mt="sm">{children}</Box>
    </Paper>
  );
}

function FacetDemo() {
  const [big, setBig] = useState<string[]>([]);
  const [small, setSmall] = useState<string[]>(['auth']);
  const [single, setSingle] = useState<string[]>([]);
  return (
    <Stack gap="md">
      <Alert variant="light" color="info" icon={<Icon name="alert" size={14} />}>
        Over {SYNC_LIMIT} candidates renders the virtualised `Combobox`; at or under it renders
        Mantine's `MultiSelect` / `Select`. Try: focus, type <Code>0042</Code>, ↑ ↓, Enter, Esc,
        Backspace on an empty search.
      </Alert>

      <Group align="flex-start" gap="lg" wrap="wrap">
        <FacetFilter facet={BIG_FACET} selected={big} onChange={setBig} />
        <FacetFilter facet={SMALL_FACET} selected={small} onChange={setSmall} />
        <FacetFilter facet={SINGLE_FACET} selected={single} onChange={setSingle} />
      </Group>
    </Stack>
  );
}

function SegmentedDemo() {
  const { t } = useI18n();
  const [value, setValue] = useState('one');
  return (
    <Group gap="md" align="center">
      <SegmentedControl
        size="xs"
        value={value}
        onChange={setValue}
        aria-label={t('preview.device')}
        data={[
          { value: 'one', label: t('preview.device') },
          { value: 'two', label: t('preview.frame') },
          { value: 'three', label: t('preview.fit') },
        ]}
      />
      <Text size="xs" c="dimmed" ff="monospace">
        value: {value}
      </Text>
    </Group>
  );
}

function FramesDemo() {
  return (
    <Group align="flex-start" gap="xl" wrap="wrap">
      {FRAME_DEVICES.map((device) => (
        <Stack key={device.name} gap={4} align="center">
          <DeviceFrame
            device={device}
            frame
            scale={1}
            height={device.height}
            path={device.frame === 'browser' ? '/files/rooms/checkout/index.html' : undefined}
          >
            <Screen label={device.name} />
          </DeviceFrame>
          <Text size="xs" c="dimmed" ff="monospace">
            {device.frame}
          </Text>
        </Stack>
      ))}
    </Group>
  );
}

/** Markers, and the leader line each one draws to its row in the rail. */
function CalloutsDemo() {
  return (
    <Box className="mr-callout-demo">
      <svg className="mr-connectors" aria-hidden="true">
        <path className="mr-connector mr-connector-lit" d="M 340 35 C 300 35, 90 35, 46 35" />
        <path className="mr-connector" d="M 340 107 C 300 107, 90 107, 46 107" />
        <path className="mr-connector" d="M 340 179 C 300 179, 90 179, 46 179" />
      </svg>
      <Box className="mr-marker mr-marker-lit" style={{ left: 24, top: 24 }}>
        <span className="mr-marker-dot">1</span>
      </Box>
      <Box className="mr-marker" style={{ left: 24, top: 96 }}>
        <span className="mr-marker-dot">2</span>
      </Box>
      <Box className="mr-marker" style={{ left: 24, top: 168 }}>
        <span className="mr-marker-dot">3</span>
      </Box>
    </Box>
  );
}

function RailDemo() {
  const { t } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <Group align="flex-start" gap="lg" wrap="wrap">
      <Card withBorder radius="md" padding="sm" w={280}>
        <Text size="xs" fw={600} tt="uppercase" c="dimmed" mb={6}>
          {t('behaviour.title')}
        </Text>
        <BehaviourList
          promises={SAMPLE_BEHAVIOUR}
          active={active}
          hover={hover}
          onActivate={setActive}
          onHover={setHover}
        />
      </Card>
      <Card withBorder radius="md" padding="sm" w={280}>
        <Text size="xs" fw={600} tt="uppercase" c="dimmed" mb={6}>
          {t('spec.title')}
        </Text>
        <Box className="mr-spec-box" tabIndex={0}>
          <Markdown source={SAMPLE_DOC} render={renderDoc} />
        </Box>
      </Card>
    </Group>
  );
}

export function Kit() {
  const { t } = useI18n();
  return (
    <Box component="main" maw={1024} mx="auto" p="lg">
      <Group gap="xs" mb="lg">
        <Icon name="sparkles" size={20} />
        <Title order={1} fz="lg">
          modelroom · workshop
        </Title>
        <Group ml="auto" gap="xs">
          <ThemeToggle />
          <Button component="a" href="/" variant="subtle" color="gray" size="compact-sm">
            ← {t('common.rooms')}
          </Button>
        </Group>
      </Group>

      <Stack gap="lg">
        <Section title={t('kit.frames')} hint={t('kit.framesHint')}>
          <FramesDemo />
        </Section>

        <Section title={t('kit.callouts')} hint={t('kit.calloutsHint')}>
          <CalloutsDemo />
        </Section>

        <Section title={t('kit.rail')} hint={t('kit.railHint')}>
          <RailDemo />
        </Section>

        <Section title={t('kit.filter')} hint={t('kit.filterHint')}>
          <FacetDemo />
        </Section>

        <Section title={t('kit.icons')} hint={t('kit.iconsHint')}>
          <Group gap="md">
            {ICON_NAMES.map((name) => (
              <Stack key={name} gap={2} align="center" w={64}>
                <Icon name={name} size={20} />
                <Text size="xs" c="dimmed" ff="monospace" style={{ fontSize: 10 }}>
                  {name}
                </Text>
              </Stack>
            ))}
          </Group>
        </Section>

        <Section title={t('kit.segmented')} hint={t('kit.segmentedHint')}>
          <SegmentedDemo />
        </Section>

        <Section title={t('kit.buttons')}>
          <Stack gap="md">
            <Group gap="xs">
              {(['filled', 'light', 'outline', 'subtle', 'default', 'transparent'] as const).map(
                (variant) => (
                  <Button key={variant} variant={variant} size="compact-sm">
                    {variant}
                  </Button>
                ),
              )}
            </Group>
            <Group gap="xs">
              {(
                [
                  ['default', 'brand'],
                  ['secondary', 'gray'],
                  ['outline', 'gray'],
                  ['muted', 'gray'],
                  ['success', 'success'],
                  ['warning', 'warning'],
                  ['destructive', 'danger'],
                ] as const
              ).map(([tone]) => (
                <ToneBadge key={tone} tone={tone as Parameters<typeof ToneBadge>[0]['tone']}>
                  {tone}
                </ToneBadge>
              ))}
              <Badge variant="outline" radius="sm" ff="monospace">
                v0.0.6
              </Badge>
            </Group>
            <Group gap="xs" align="center">
              <Tooltip label={t('common.refresh')} withArrow>
                <ActionIcon variant="default" size="md" aria-label={t('common.refresh')}>
                  <Icon name="refresh" size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label={t('common.preview')} withArrow>
                <ActionIcon variant="light" color="gray" size="md" aria-label={t('common.preview')}>
                  <Icon name="panel-right" size={16} />
                </ActionIcon>
              </Tooltip>
              <CopyButton value="npx modelroom serve" timeout={1200}>
                {({ copied, copy }) => (
                  <Button
                    variant="default"
                    size="compact-sm"
                    onClick={copy}
                    leftSection={<Icon name={copied ? 'check' : 'copy'} size={13} />}
                  >
                    {copied ? 'copied' : 'copy command'}
                  </Button>
                )}
              </CopyButton>
              <Button
                size="compact-sm"
                disabled
                leftSection={<Loader size={13} color="currentColor" />}
              >
                working
              </Button>
              <Loader size="sm" />
              <Pill withRemoveButton onRemove={() => undefined} size="sm">
                queued prompt
              </Pill>
            </Group>
            <Group gap="md">
              <Skeleton h={16} w={160} />
              <Skeleton h={16} w={96} />
              <Skeleton h={32} w={32} circle />
            </Group>
          </Stack>
        </Section>

        <Section title={t('kit.markdownChat')} hint={t('kit.markdownHint')}>
          <Box
            maw={672}
            p="sm"
            style={{
              border: '1px solid var(--mantine-color-default-border)',
              borderRadius: 'var(--mantine-radius-lg)',
            }}
          >
            <Markdown source={SAMPLE_DOC} />
          </Box>
        </Section>

        <Section title={t('kit.markdownDoc')} hint={t('kit.docHint')}>
          <Box
            maw={672}
            p="md"
            style={{
              border: '1px solid var(--mantine-color-default-border)',
              borderRadius: 'var(--mantine-radius-md)',
            }}
          >
            <Markdown source={SAMPLE_DOC} render={renderDoc} />
          </Box>
        </Section>

        <Section title={t('kit.formControls')} hint={t('kit.formHint')}>
          <SimpleGrid cols={{ base: 1, sm: 2 }} maw={672}>
            <TextInput
              label={t('dashboard.roomTitle')}
              placeholder="Sign in"
              size="sm"
              styles={{ input: { fontFamily: 'var(--mr-mono)' } }}
            />
            <Select
              label={t('preview.device')}
              defaultValue="tablet"
              size="sm"
              data={[
                { value: 'sp', label: 'sp 390×844' },
                { value: 'tablet', label: 'tablet 1024×768' },
                { value: 'pc', label: 'pc 1280×800' },
              ]}
            />
            <MultiSelect
              label={t('brief.tags')}
              size="sm"
              data={['auth', 'form', 'error']}
              defaultValue={['auth']}
              searchable
              clearable
            />
            <Checkbox label={t('dashboard.archived', { count: 2 })} defaultChecked />
          </SimpleGrid>
        </Section>

        <Section title={t('kit.card')} hint={t('kit.cardHint')}>
          <Card withBorder radius="md" maw={448}>
            <Text fw={600}>{t('kit.noRooms')}</Text>
            <Text size="sm" c="dimmed" mt="xs">
              {t('kit.noRoomsHint')}
            </Text>
            <Anchor href="/" size="sm" mt="sm">
              Rooms
            </Anchor>
          </Card>
        </Section>

        <Section title={t('kit.dialogs')} hint={t('kit.dialogsHint')}>
          <DialogsDemo />
        </Section>

        <Section title={t('kit.update')} hint={t('kit.updateHint')}>
          <Group gap="xs" align="center">
            <UpdateBadge update={SAMPLE_UPDATE} />
            <Text size="xs" c="dimmed">
              the notice only exists when there is an update — click it
            </Text>
          </Group>
        </Section>

        <Section title={t('kit.split')} hint={t('kit.splitHint')}>
          <Split
            orientation="horizontal"
            style={{
              height: 112,
              overflow: 'hidden',
              border: '1px solid var(--mantine-color-default-border)',
              borderRadius: 'var(--mantine-radius-md)',
            }}
          >
            <SplitPanel defaultSize="68%" minSize="15%">
              <Box h="100%" style={{ display: 'grid', placeItems: 'center' }}>
                <Text size="xs" c="dimmed">
                  preview
                </Text>
              </Box>
            </SplitPanel>
            <SplitHandle withHandle />
            <SplitPanel defaultSize="32%" minSize="15%">
              <Box
                h="100%"
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  backgroundColor: 'var(--mr-subtle)',
                }}
              >
                <Text size="xs" c="dimmed">
                  brief · spec · behaviour
                </Text>
              </Box>
            </SplitPanel>
          </Split>
        </Section>

        <Section title={t('kit.divider')}>
          <Group gap="md" h={64} align="center">
            <Text size="xs" c="dimmed">
              before
            </Text>
            <Divider orientation="vertical" />
            <Text size="xs" c="dimmed">
              after
            </Text>
          </Group>
        </Section>
      </Stack>
    </Box>
  );
}
