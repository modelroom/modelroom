// modelroom — the device frame.
//
// `frameFor` is the inference a device gets when it does not name a frame, and
// `resolveDevice`/`listDevices` carry it; `resolveFrame` is the same idea with a
// room's frontmatter in the middle (explicit > room > inferred). The built-ins
// and the presets have to resolve to the frame their definition implies, and a
// bad frame value is dropped rather than fatal.

import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  frameFor,
  isFrameKind,
  listDevices,
  normalizeDevices,
  resolveDevice,
  resolveFrame,
} from '../../core/device.ts';

test('a width implies a frame: phone, tablet, then browser', () => {
  assert.equal(frameFor(320), 'phone');
  assert.equal(frameFor(480), 'phone');
  assert.equal(frameFor(481), 'tablet');
  assert.equal(frameFor(1100), 'tablet');
  assert.equal(frameFor(1101), 'browser');
  assert.equal(frameFor(1920), 'browser');
});

test('the built-ins resolve to the frame their size implies', () => {
  const byName = Object.fromEntries(listDevices(undefined).map((d) => [d.name, d.frame]));
  assert.equal(byName.sp, 'phone');
  assert.equal(byName.tablet, 'tablet');
  assert.equal(byName.pc, 'browser');
});

test('a preset names a real box and its frame, and a project may override it', () => {
  const devices = normalizeDevices({});
  assert.deepEqual(devices['iphone-15'], { width: 393, height: 852, frame: 'phone' });
  assert.deepEqual(devices.ipad, { width: 834, height: 1194, frame: 'tablet' });
  assert.deepEqual(devices.macbook, { width: 1440, height: 900, frame: 'browser' });

  // A project keeps the name but writes its own box: the project wins.
  const overridden = normalizeDevices({ macbook: { width: 1512, height: 982, frame: 'browser' } });
  assert.equal(overridden.macbook?.width, 1512);
  assert.equal(resolveDevice(overridden, 'macbook').width, 1512);
});

test('resolveFrame: a frame the device names wins, then the room, then the width', () => {
  // The device's own frame is the final word, even with a room frame present.
  assert.equal(resolveFrame('none', 'phone', 1440), 'none');
  // No device frame: the room's frontmatter decides, whatever the width implies.
  assert.equal(resolveFrame(undefined, 'phone', 1440), 'phone', 'a wide phone is still a phone');
  assert.equal(resolveFrame(undefined, 'browser', 390), 'browser');
  // Neither: the width is the only thing left.
  assert.equal(resolveFrame(undefined, undefined, 390), 'phone');
  assert.equal(resolveFrame(undefined, undefined, 1024), 'tablet');
  assert.equal(resolveFrame(undefined, undefined, 1440), 'browser');
  // A room frame we do not recognise is not fatal: the width still decides.
  assert.equal(resolveFrame(undefined, 'hologram', 1440), 'browser');
  assert.equal(resolveFrame(undefined, 42, 390), 'phone');
});

test('isFrameKind knows the four frames, and nothing else', () => {
  for (const kind of ['browser', 'phone', 'tablet', 'none']) assert.equal(isFrameKind(kind), true);
  assert.equal(isFrameKind('hologram'), false);
  assert.equal(isFrameKind(undefined), false);
});

test('a device may name its own frame, and a bad one is dropped', () => {
  const devices = normalizeDevices({
    kiosk: { width: 1280, height: 800, frame: 'none' },
    wall: { width: 1280, height: 800, frame: 'hologram' },
  });
  assert.equal(resolveDevice(devices, 'kiosk').frame, 'none', 'the named frame wins');
  // The bad value is not fatal: the size still resolves, and the frame is inferred.
  assert.equal(resolveDevice(devices, 'wall').frame, 'browser');
});

test('a rotated device keeps the frame of its portrait shape', () => {
  const devices = normalizeDevices({ kiosk: { width: 390, height: 844, rotated: true } });
  const resolved = resolveDevice(devices, 'kiosk');
  assert.equal(resolved.rotated, true);
  assert.equal(resolved.width, 844);
  assert.equal(resolved.frame, 'phone', 'a rotated phone is still a phone');
});
