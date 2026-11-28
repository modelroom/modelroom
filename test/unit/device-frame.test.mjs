// modelroom — the device frame.
//
// `frameFor` is the inference a device gets when it does not name a frame, and
// `resolveDevice`/`listDevices` carry it. The built-ins have to resolve to the
// frame their size implies, and a bad frame value is dropped rather than fatal.

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { frameFor, listDevices, normalizeDevices, resolveDevice } from '../../core/device.ts';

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
  assert.deepEqual(byName, { sp: 'phone', tablet: 'tablet', pc: 'browser' });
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
