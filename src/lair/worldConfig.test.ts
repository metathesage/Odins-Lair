import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAMBER_VISTAS,
  LORE_HOTSPOTS,
  detectChamberAtPosition,
  getChamberById,
  resolvePlayerMovement,
  sampleWalkableGround,
} from './worldConfig';

test('all five chamber vistas exist with distinct camera positions', () => {
  assert.equal(CHAMBER_VISTAS.length, 5);
  const ids = new Set(CHAMBER_VISTAS.map((v) => v.id));
  assert.deepEqual([...ids], ['corridor', 'crucible', 'hoard', 'chasm', 'overview']);
  for (const vista of CHAMBER_VISTAS) {
    const spawn = sampleWalkableGround(vista.spawnPos.x, vista.spawnPos.z);
    assert.equal(spawn.walkable, true, `spawn for ${vista.id} must be on walkable stone`);
  }
});

test('continuous walkable path connects Corridor -> Crucible -> Hoard -> Chasm', () => {
  // Corridor to Crucible Dais
  for (let z = 42; z >= 0; z -= 2) {
    const s = sampleWalkableGround(0, z);
    assert.equal(s.walkable, true, `Z=${z} along central axis must be walkable`);
  }

  // Crucible Dais center to Hoard Throne Dais (West)
  for (let x = 0; x >= -48; x -= 2) {
    const s = sampleWalkableGround(x, 0);
    assert.equal(s.walkable, true, `X=${x} along west hoard axis must be walkable`);
  }

  // Crucible Dais center to Chasm Combat Island (East)
  for (let x = 0; x <= 50; x += 2) {
    const s = sampleWalkableGround(x, 0);
    assert.equal(s.walkable, true, `X=${x} along east chasm axis must be walkable`);
  }
});

test('magma moat voids are non-walkable and collision prevents falling in', () => {
  const magmaPit = sampleWalkableGround(9.0, 9.0);
  // Wait: radius = hypot(9,9) = 12.73m which is between dais (11.4m) and outer ring (15.2m) -> magma moat!
  assert.equal(magmaPit.walkable, false);

  // Attempting to step off the bridge edge into magma at z=13.5 is clamped/prevented
  const edge = resolvePlayerMovement(2.2, 13.5, 1.5, 0);
  assert.equal(sampleWalkableGround(edge.x, edge.z).walkable, true);
  assert.ok(edge.x <= 2.41);
});

test('ground elevation smoothly ramps between Crucible Dais and bridges', () => {
  const corridor = sampleWalkableGround(0, 30);
  const midBridge = sampleWalkableGround(0, 16);
  const dais = sampleWalkableGround(0, 4);
  assert.equal(corridor.y, 0);
  assert.ok(midBridge.y > 0.4 && midBridge.y < 0.8);
  assert.equal(dais.y, 1.2);
});

test('chamber detection and lookup helpers resolve correctly', () => {
  assert.equal(detectChamberAtPosition(0, 35), 'corridor');
  assert.equal(detectChamberAtPosition(0, 0), 'crucible');
  assert.equal(detectChamberAtPosition(-40, 0), 'hoard');
  assert.equal(detectChamberAtPosition(44, 0), 'chasm');
  assert.equal(getChamberById('hoard').name, 'Gold Hoard & Skull Throne');
  assert.ok(LORE_HOTSPOTS.length >= 4);
});
