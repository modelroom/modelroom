import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULTS, loadConfig, loadState, saveState } from '../../core/config.ts';

async function fixture(files = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-config-'));
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(dir, name), text);
  }
  return dir;
}

test('defaults are used when modelroom.json is missing', async () => {
  const dir = await fixture();
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.rootDir, dir);
    assert.equal(cfg.roomsDir, join(dir, DEFAULTS.rooms));
    assert.equal(cfg.artifact, 'index.html');
    assert.deepEqual(cfg.docs, ['BRIEF.md', 'SPEC.md', 'BEHAVIOUR.md']);
    assert.equal(cfg.port, 4321);
    assert.equal(cfg.kind, 'mock');
    assert.equal(cfg.statePath, join(dir, '.modelroom', 'state.json'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the snapshot defaults to one device and scale, and a block overrides it', async () => {
  const plain = await fixture();
  const tuned = await fixture({
    'modelroom.json': JSON.stringify({ thumbnail: { device: 'pc', scale: 2 } }),
  });
  const named = await fixture({
    'modelroom.json': JSON.stringify({
      devices: { kiosk: { width: 1024, height: 768, rotated: true } },
      thumbnail: { device: 'kiosk' },
    }),
  });
  const broken = await fixture({
    'modelroom.json': JSON.stringify({ thumbnail: { device: 'tv', scale: -1 } }),
  });
  try {
    assert.deepEqual((await loadConfig(plain)).thumbnail, { device: 'tablet', scale: 1 });
    assert.deepEqual((await loadConfig(tuned)).thumbnail, { device: 'pc', scale: 2 });
    // An unknown device or a nonsense scale falls back, one value at a time.
    assert.deepEqual((await loadConfig(broken)).thumbnail, { device: 'tablet', scale: 1 });
    // A project may make its own name the default.
    const cfg = await loadConfig(named);
    assert.equal(cfg.thumbnail.device, 'kiosk');
    assert.deepEqual(cfg.devices.kiosk, { width: 1024, height: 768, rotated: true });
  } finally {
    for (const dir of [plain, tuned, named, broken]) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

test('the new layout is found inside modelroom/ and paths resolve from the config', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mr-config-'));
  await mkdir(join(dir, 'modelroom'), { recursive: true });
  await writeFile(
    join(dir, 'modelroom', 'modelroom.json'),
    JSON.stringify({
      root: '.',
      rooms: 'rooms',
      state: '../.modelroom',
      lang: 'ja',
    }),
  );
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.configPath, join(dir, 'modelroom', 'modelroom.json'));
    assert.equal(cfg.rootDir, join(dir, 'modelroom'));
    assert.equal(cfg.roomsDir, join(dir, 'modelroom', 'rooms'));
    assert.equal(cfg.stateDir, join(dir, '.modelroom'));
    assert.equal(cfg.statePath, join(dir, '.modelroom', 'state.json'));
    assert.equal(cfg.lang, 'ja');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the root config wins when both layouts exist, so an old project does not move', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mr-config-'));
  await mkdir(join(dir, 'modelroom'), { recursive: true });
  await writeFile(join(dir, 'modelroom.json'), JSON.stringify({ rooms: 'old', lang: 'en' }));
  await writeFile(
    join(dir, 'modelroom', 'modelroom.json'),
    JSON.stringify({ rooms: 'new', lang: 'ja' }),
  );
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.configPath, join(dir, 'modelroom.json'));
    assert.equal(cfg.roomsDir, join(dir, 'old'));
    assert.equal(cfg.lang, 'en');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('an unknown or missing language becomes auto (a detected shipped language)', async () => {
  const dir = await fixture({ 'modelroom.json': JSON.stringify({ lang: 'fr' }) });
  try {
    const cfg = await loadConfig(dir);
    assert.ok(cfg.lang === 'en' || cfg.lang === 'ja');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('modelroom.json overrides defaults, and kind is validated', async () => {
  const dir = await fixture({
    'modelroom.json': JSON.stringify({
      root: '.',
      rooms: 'screens',
      port: 5000,
      docs: ['BRIEF.md'],
      kind: 'prototype',
    }),
  });
  const bad = await fixture({ 'modelroom.json': JSON.stringify({ kind: 'hologram' }) });
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.roomsDir, join(dir, 'screens'));
    assert.equal(cfg.port, 5000);
    assert.deepEqual(cfg.docs, ['BRIEF.md']);
    assert.equal(cfg.kind, 'prototype');
    // An unknown value falls back to the default rather than failing the load.
    assert.equal((await loadConfig(bad)).kind, DEFAULTS.kind);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(bad, { recursive: true, force: true });
  }
});

test('a broken config file falls back to defaults', async () => {
  const dir = await fixture({ 'modelroom.json': '{ nope' });
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.port, 4321);
    assert.deepEqual(cfg.docs, ['BRIEF.md', 'SPEC.md', 'BEHAVIOUR.md']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('state round-trips and missing state reads as empty', async () => {
  const dir = await fixture();
  try {
    const cfg = await loadConfig(dir);
    assert.deepEqual(await loadState(cfg), { renders: {} });

    await saveState(cfg, { renders: { 'sign-in': 1_700_000_000_000 } });
    assert.deepEqual(await loadState(cfg), { renders: { 'sign-in': 1_700_000_000_000 } });

    // The render record maps a room to a stamp: anything else in there is not
    // one, and is dropped rather than trusted.
    await writeFile(
      join(dir, '.modelroom', 'state.json'),
      JSON.stringify({ renders: { ok: 12, 'not-a-number': 'soon', nested: { at: 1 } } }),
    );
    assert.deepEqual((await loadState(cfg)).renders, { ok: 12 });

    // A state file written before the record existed still reads.
    await writeFile(join(dir, '.modelroom', 'state.json'), JSON.stringify({}));
    assert.deepEqual(await loadState(cfg), { renders: {} });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
