import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintRooms } from '../../bin/lint.ts';
import { clearDocCache } from '../../core/rooms.ts';
import { normalizeDevices } from '../../core/device.ts';

const docs = ['BRIEF.md', 'SPEC.md', 'BEHAVIOUR.md'];

async function fixture(rooms) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-lint-'));
  for (const [name, files] of Object.entries(rooms)) {
    await mkdir(join(dir, name), { recursive: true });
    for (const [file, text] of Object.entries(files)) {
      await writeFile(join(dir, name, file), text);
    }
  }
  clearDocCache();
  return { roomsDir: dir, docs };
}

const codes = (issues) => issues.map((i) => i.code);

test('a clean room has no issues', async () => {
  const cfg = await fixture({
    good: {
      'BRIEF.md': `---\ntitle: Good\nstatus: draft\ntags: [auth]\n---\n# Good\n`,
      'SPEC.md': '# spec\n',
    },
  });
  try {
    const { issues, stats } = await lintRooms(cfg);
    assert.deepEqual(issues, []);
    assert.equal(stats.rooms, 1);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('reserved keys keep their shape', async () => {
  const cfg = await fixture({
    bad: { 'BRIEF.md': `---\ntitle: Bad\ntags: auth\ndeprecated: "yes"\n---\n# Bad\n` },
  });
  try {
    const { issues } = await lintRooms(cfg);
    assert.equal(issues.filter((i) => i.code === 'reserved-type').length, 2);
    assert.ok(issues.every((i) => i.level === 'error'));
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('tags must be a flat list of strings', async () => {
  const cfg = await fixture({
    bad: { 'BRIEF.md': `---\ntitle: Bad\ntags: [[a], b]\n---\n# Bad\n` },
  });
  try {
    const { issues } = await lintRooms(cfg);
    assert.ok(issues.some((i) => i.code === 'tags-shape'));
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('nested frontmatter, H1 drift and a dangling supersede are reported', async () => {
  const cfg = await fixture({
    bad: {
      'BRIEF.md': `---
title: Different
meta:
  a: 1
superseded_by: nowhere
---
# Real title
`,
    },
  });
  try {
    const { issues } = await lintRooms(cfg);
    assert.ok(codes(issues).includes('nested'));
    assert.ok(codes(issues).includes('h1-title'));
    assert.ok(codes(issues).includes('superseded-missing'));
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('synonyms and spelling variants are warnings', async () => {
  const cfg = await fixture({
    a: { 'BRIEF.md': `---\ntitle: A\nstatus: Draft\nsummary: s\ndescription: d\n---\n# A\n` },
    b: { 'BRIEF.md': `---\ntitle: B\nstatus: draft\n---\n# B\n` },
  });
  try {
    const { issues, stats } = await lintRooms(cfg);
    assert.ok(codes(issues).includes('synonym'));
    assert.ok(codes(issues).includes('variant'));
    assert.equal(stats.errors, 0);
    assert.ok(stats.warnings >= 3);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a brief with no frontmatter is a warning, not an error', async () => {
  const cfg = await fixture({ plain: { 'BRIEF.md': '# Plain\n' } });
  try {
    const { issues } = await lintRooms(cfg);
    assert.deepEqual(codes(issues), ['no-frontmatter']);
    assert.equal(issues[0].level, 'warn');
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('missing docs are left to doctor', async () => {
  const cfg = await fixture({ partial: { 'BRIEF.md': `---\ntitle: P\n---\n# P\n` } });
  try {
    const { issues } = await lintRooms(cfg);
    assert.deepEqual(issues, []);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a device must name one the project knows', async () => {
  const cfg = await fixture({
    known: { 'BRIEF.md': `---\ntitle: K\ndevice: pc\n---\n# K\n` },
    custom: { 'BRIEF.md': `---\ntitle: C\ndevice: kiosk\n---\n# C\n` },
    unknown: { 'BRIEF.md': `---\ntitle: U\ndevice: tv\n---\n# U\n` },
  });
  const devices = normalizeDevices({ kiosk: { width: 1024, height: 768 } });
  try {
    const { issues } = await lintRooms({ ...cfg, devices });
    assert.deepEqual(codes(issues), ['unknown-device']);
    assert.equal(issues[0].room, 'unknown');
    assert.equal(issues[0].level, 'error');
    assert.match(issues[0].message, /tv/);

    const { issues: without } = await lintRooms(cfg);
    // The same value is unknown without the project defining it.
    assert.deepEqual(
      without.filter((i) => i.code === 'unknown-device').map((i) => i.room),
      ['custom', 'unknown'],
    );
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('next and app are reserved keys with the right shape', async () => {
  const cfg = await fixture({
    bad: { 'BRIEF.md': `---\ntitle: B\nnext: [a, b]\napp: 3\n---\n# B\n` },
  });
  try {
    const { issues } = await lintRooms(cfg);
    const reserved = issues.filter((i) => i.code === 'reserved-type').map((i) => i.params.key);
    assert.deepEqual(
      reserved.sort((a, b) => a.localeCompare(b)),
      ['app', 'next'],
    );
    assert.ok(issues.every((i) => i.level === 'error'));
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a next that points nowhere is a warning, not an error', async () => {
  const cfg = await fixture({
    a: { 'BRIEF.md': `---\ntitle: A\nnext: nowhere\n---\n# A\n` },
  });
  try {
    const { issues, stats } = await lintRooms(cfg);
    const missing = issues.filter((i) => i.code === 'next-missing');
    assert.equal(missing.length, 1);
    assert.equal(missing[0].level, 'warn');
    assert.equal(missing[0].params.target, 'nowhere');
    assert.equal(stats.errors, 0);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a next that crosses apps is a warning', async () => {
  const cfg = await fixture({
    login: { 'BRIEF.md': `---\ntitle: Login\napp: user\nnext: admin-home\n---\n# Login\n` },
    'admin-home': { 'BRIEF.md': `---\ntitle: Admin\napp: admin\n---\n# Admin\n` },
  });
  try {
    const { issues, stats } = await lintRooms(cfg);
    const cross = issues.filter((i) => i.code === 'next-cross-app');
    assert.equal(cross.length, 1);
    assert.equal(cross[0].room, 'login');
    assert.equal(cross[0].level, 'warn');
    assert.equal(cross[0].params.targetApp, 'admin');
    assert.equal(stats.errors, 0);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a next inside its own app is not a warning', async () => {
  const cfg = await fixture({
    login: { 'BRIEF.md': `---\ntitle: Login\napp: user\nnext: home\n---\n# Login\n` },
    home: { 'BRIEF.md': `---\ntitle: Home\napp: user\n---\n# Home\n` },
  });
  try {
    const { issues } = await lintRooms(cfg);
    assert.deepEqual(issues, []);
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('two spellings of an app are a variant warning', async () => {
  const cfg = await fixture({
    a: { 'BRIEF.md': `---\ntitle: A\napp: user\n---\n# A\n` },
    b: { 'BRIEF.md': `---\ntitle: B\napp: User\n---\n# B\n` },
  });
  try {
    const { issues } = await lintRooms(cfg);
    const variants = issues.filter((i) => i.code === 'variant');
    assert.equal(variants.length, 2);
    assert.ok(variants.every((i) => i.level === 'warn'));
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a promise part that does not resolve to a data-part is a warning', async () => {
  const cfg = await fixture({
    good: {
      'BRIEF.md': `---\ntitle: Good\n---\n# Good\n`,
      'BEHAVIOUR.md': `@good-1 part=submit "go"\nScenario: go\n`,
      'index.html': `<button data-part="submit">Go</button>`,
    },
    missing: {
      'BRIEF.md': `---\ntitle: Missing\n---\n# Missing\n`,
      'BEHAVIOUR.md': `@missing-1 part=nowhere "go"\nScenario: go\n`,
      'index.html': `<button data-part="submit">Go</button>`,
    },
  });
  try {
    const { issues } = await lintRooms(cfg);
    const missing = issues.filter((i) => i.code === 'part-missing');
    assert.equal(missing.length, 1);
    assert.equal(missing[0].room, 'missing');
    assert.equal(missing[0].level, 'warn');
    assert.equal(missing[0].params.id, 'missing-1');
    assert.equal(missing[0].params.part, 'nowhere');
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('two elements sharing a data-part is a warning', async () => {
  const cfg = await fixture({
    dup: {
      'BRIEF.md': `---\ntitle: Dup\n---\n# Dup\n`,
      'index.html': `<button data-part="submit">A</button><a data-part="submit">B</a>`,
    },
  });
  try {
    const { issues } = await lintRooms(cfg);
    const dup = issues.filter((i) => i.code === 'part-duplicate');
    assert.equal(dup.length, 1);
    assert.equal(dup[0].level, 'warn');
    assert.equal(dup[0].params.part, 'submit');
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});

test('a data-part that is not a lowercase slug is an error', async () => {
  const cfg = await fixture({
    bad: {
      'BRIEF.md': `---\ntitle: Bad\n---\n# Bad\n`,
      'index.html': `<button data-part="Submit">Go</button>`,
    },
  });
  try {
    const { issues } = await lintRooms(cfg);
    const bad = issues.filter((i) => i.code === 'part-name');
    assert.equal(bad.length, 1);
    assert.equal(bad[0].level, 'error');
    assert.equal(bad[0].params.part, 'Submit');
  } finally {
    await rm(cfg.roomsDir, { recursive: true, force: true });
  }
});
