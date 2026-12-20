import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStickDeadzone,
  formatControllerLabel,
  sampleGamepadInput,
  GamepadLike,
} from './gamepadInput.ts';

function makeGamepad(overrides: Partial<GamepadLike> = {}): GamepadLike {
  return {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
    ...overrides,
  };
}

test('stick deadzone zeroes drift and smoothly curves full deflection', () => {
  assert.equal(applyStickDeadzone(0.1), 0);
  assert.equal(applyStickDeadzone(-0.15), 0);
  assert.ok(applyStickDeadzone(1.0) === 1);
  assert.ok(applyStickDeadzone(-1.0) === -1);
  const mid = applyStickDeadzone(0.58);
  assert.ok(mid > 0.25 && mid < 0.6, `expected curved mid deflection, got ${mid}`);
});

test('gamepad forward push on left stick maps to positive moveY and edge triggers fire once', () => {
  const prev: boolean[] = [];
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: i === 5 || i === 3,
    value: i === 5 || i === 3 ? 1 : 0,
  }));
  const gp = makeGamepad({ axes: [0.05, -0.9, 0.75, 0], buttons });

  const first = sampleGamepadInput(gp, prev);
  assert.equal(first.connected, true);
  assert.equal(first.moveX, 0);
  assert.ok(first.moveY > 0.8, 'pushing left stick up (-Y raw) moves forward (+moveY)');
  assert.ok(first.lookX > 0.5);
  assert.equal(first.justPressed.nextVista, true);
  assert.equal(first.justPressed.toggleMode, true);

  // Holding the same buttons on the next frame must NOT re-trigger rising edges
  const second = sampleGamepadInput(gp, prev);
  assert.equal(second.justPressed.nextVista, false);
  assert.equal(second.justPressed.toggleMode, false);
});

test('controller label formatter simplifies common vendor identifiers', () => {
  assert.equal(formatControllerLabel('DualSense Wireless Controller (Vendor: 054c)'), 'PlayStation Controller');
  assert.equal(formatControllerLabel('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'Xbox Controller');
});
