export type ChamberId = 'corridor' | 'crucible' | 'hoard' | 'chasm' | 'overview';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ChamberVista {
  id: ChamberId;
  name: string;
  subtitle: string;
  description: string;
  cameraPos: Vec3Tuple;
  lookAt: Vec3Tuple;
  spawnPos: Vec3Tuple;
  spawnYaw: number;
  highlights: readonly string[];
}

export interface LoreHotspot {
  id: string;
  chamberId: ChamberId;
  title: string;
  summary: string;
  position: Vec3Tuple;
  cameraPos: Vec3Tuple;
  lookAt: Vec3Tuple;
}

export interface WalkableRect {
  id: string;
  chamberId: ChamberId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd?: number;
  slopeAxis?: 'x' | 'z';
}

export interface WalkableDisc {
  id: string;
  chamberId: ChamberId;
  cx: number;
  cz: number;
  innerRadius: number;
  outerRadius: number;
  y: number;
}

export interface ObstacleCircle {
  cx: number;
  cz: number;
  radius: number;
}

export const EYE_HEIGHT = 1.72;

export const CHAMBER_VISTAS: readonly ChamberVista[] = [
  {
    id: 'corridor',
    name: 'Portcullis Passage',
    subtitle: 'Torchlit Threshold',
    description:
      'Damp ashlar masonry and rainwater puddles mirror roaring iron-bracketed wall torches beneath a raised spiked portcullis.',
    cameraPos: { x: 0, y: 1.78, z: 40.5 },
    lookAt: { x: 0, y: 2.0, z: 12.0 },
    spawnPos: { x: 0, y: 0.0, z: 40.5 },
    spawnYaw: 0,
    highlights: ['Puddle Specular Roughness Maps', 'Flickering Torch Light Rig', 'Wrought-Iron Portcullis'],
  },
  {
    id: 'crucible',
    name: 'Dragon Skeleton Crucible',
    subtitle: 'Central Arena Hub',
    description:
      'A fractured arcane dais suspended above churning magma, watched over by the colossal fossilized wyrm beneath a sunlit oculus.',
    cameraPos: { x: 0.0, y: 10.8, z: 16.2 },
    lookAt: { x: 0.0, y: 2.6, z: -8.5 },
    spawnPos: { x: 0.0, y: 1.2, z: 8.5 },
    spawnYaw: 0,
    highlights: ['Articulated Wyrm Skeleton', 'Volumetric Oculus God-Rays', 'Obsidian Iron-Bound Spires'],
  },
  {
    id: 'hoard',
    name: 'Gold Hoard & Skull Throne',
    subtitle: 'Western Sanctuary',
    description:
      'Sunbeams pierce the cavern vault to ignite mountains of stamped gold coin nestled beneath a monumental horned dragon skull throne.',
    cameraPos: { x: -27.2, y: 3.3, z: 6.8 },
    lookAt: { x: -48.5, y: 4.7, z: -0.2 },
    spawnPos: { x: -24.5, y: 0.0, z: 0.0 },
    spawnYaw: Math.PI / 2,
    highlights: ['Metallic PMREM Coin Reflections', 'Skull Jaw Throne Carving', 'Hanging Iron Cages'],
  },
  {
    id: 'chasm',
    name: 'Magma Rune Chasm',
    subtitle: 'Eastern Lava Falls',
    description:
      'Twin molten waterfalls cascade past glowing draconic rune bridges and a sunken ruined fighting island.',
    cameraPos: { x: 19.8, y: 12.2, z: 15.6 },
    lookAt: { x: 47.0, y: 3.4, z: -2.0 },
    spawnPos: { x: 23.0, y: 0.5, z: 0.0 },
    spawnYaw: -Math.PI / 2,
    highlights: ['GLSL Convection Lava Shader', 'Twin Molten Waterfalls', 'Draconic Rune Archway'],
  },
  {
    id: 'overview',
    name: 'Sanctum Complex',
    subtitle: 'Full Architectural Survey',
    description:
      'Elevated panoramic survey revealing all four interconnected subterranean chambers above the volcanic caldera.',
    cameraPos: { x: -4.0, y: 36.0, z: 48.0 },
    lookAt: { x: 2.0, y: 1.5, z: 2.0 },
    spawnPos: { x: 0.0, y: 1.2, z: 0.0 },
    spawnYaw: 0,
    highlights: ['4 Interconnected Wings', 'Unified Subterranean Scale', 'Real-Time Post-Processing'],
  },
];

export const LORE_HOTSPOTS: readonly LoreHotspot[] = [
  {
    id: 'hotspot-portcullis',
    chamberId: 'corridor',
    title: 'Spiked Iron Portcullis',
    summary: 'Heavy wrought-iron gate forged to seal the Crucible from outer dungeon corridors.',
    position: { x: -2.55, y: 1.55, z: 22.8 },
    cameraPos: { x: 0, y: 1.85, z: 30.0 },
    lookAt: { x: 0, y: 2.5, z: 16.0 },
  },
  {
    id: 'hotspot-wyrm-skull',
    chamberId: 'crucible',
    title: 'Cinder Wyrm Fossil',
    summary: 'Colossal skeletal remains spanning 28 meters across the northern basalt cliff.',
    position: { x: 1.5, y: 4.2, z: -16.5 },
    cameraPos: { x: 3.5, y: 5.5, z: -2.0 },
    lookAt: { x: 1.0, y: 7.0, z: -20.5 },
  },
  {
    id: 'hotspot-hoard-throne',
    chamberId: 'hoard',
    title: 'Jawbone Sovereign Throne',
    summary: 'A basalt seat framed by ancient dragon fangs atop mounds of stamped gold coinage.',
    position: { x: -44.2, y: 2.3, z: 2.4 },
    cameraPos: { x: -35.5, y: 3.1, z: 3.8 },
    lookAt: { x: -49.5, y: 4.2, z: 0.0 },
  },
  {
    id: 'hotspot-rune-arch',
    chamberId: 'chasm',
    title: 'Draconic Rune Archway',
    summary: 'Triumphal basalt span inlaid with incandescent volcanic runes over the magma river.',
    position: { x: 25.2, y: 2.2, z: 3.8 },
    cameraPos: { x: 20.5, y: 3.4, z: 5.8 },
    lookAt: { x: 32.0, y: 3.6, z: -1.0 },
  },
];

// Walkable rectangular surfaces & sloped bridges
export const WALKABLE_RECTS: readonly WalkableRect[] = [
  // South Portcullis Corridor
  { id: 'corridor-main', chamberId: 'corridor', minX: -2.4, maxX: 2.4, minZ: 21.0, maxZ: 46.5, yStart: 0.0 },
  // Crucible South Bridge (slopes up from z=21 y=0.0 to z=11.0 y=1.2)
  {
    id: 'crucible-south-bridge',
    chamberId: 'crucible',
    minX: -2.4,
    maxX: 2.4,
    minZ: 10.8,
    maxZ: 21.2,
    yStart: 1.2,
    yEnd: 0.0,
    slopeAxis: 'z',
  },
  // Crucible North Steps
  {
    id: 'crucible-north-steps',
    chamberId: 'crucible',
    minX: -3.0,
    maxX: 3.0,
    minZ: -18.5,
    maxZ: -10.8,
    yStart: 0.0,
    yEnd: 1.2,
    slopeAxis: 'z',
  },
  // Crucible West Bridge (slopes from x=-19 y=0.0 to x=-10.8 y=1.2)
  {
    id: 'crucible-west-bridge',
    chamberId: 'crucible',
    minX: -19.5,
    maxX: -10.8,
    minZ: -2.5,
    maxZ: 2.5,
    yStart: 0.0,
    yEnd: 1.2,
    slopeAxis: 'x',
  },
  // Crucible East Bridge (slopes from x=10.8 y=1.2 to x=19.5 y=0.5)
  {
    id: 'crucible-east-bridge',
    chamberId: 'crucible',
    minX: 10.8,
    maxX: 19.5,
    minZ: -2.5,
    maxZ: 2.5,
    yStart: 1.2,
    yEnd: 0.5,
    slopeAxis: 'x',
  },
  // West Wing: Hoard Entry Terrace
  { id: 'hoard-entry-terrace', chamberId: 'hoard', minX: -27.5, maxX: -17.5, minZ: -9.5, maxZ: 9.5, yStart: 0.0 },
  // West Wing: Hoard Ember Chasm Bridge
  {
    id: 'hoard-chasm-bridge',
    chamberId: 'hoard',
    minX: -37.8,
    maxX: -26.8,
    minZ: -2.4,
    maxZ: 2.4,
    yStart: 0.35,
    yEnd: 0.0,
    slopeAxis: 'x',
  },
  // West Wing: Gold Hoard Lower Steps
  {
    id: 'hoard-lower-platform',
    chamberId: 'hoard',
    minX: -43.5,
    maxX: -37.2,
    minZ: -9.5,
    maxZ: 9.5,
    yStart: 1.0,
    yEnd: 0.35,
    slopeAxis: 'x',
  },
  // West Wing: Gold Hoard Throne Dais
  {
    id: 'hoard-throne-dais',
    chamberId: 'hoard',
    minX: -49.5,
    maxX: -43.0,
    minZ: -7.5,
    maxZ: 7.5,
    yStart: 1.85,
    yEnd: 1.0,
    slopeAxis: 'x',
  },
  // East Wing: Runic Triumphal Terrace
  { id: 'chasm-west-terrace', chamberId: 'chasm', minX: 18.0, maxX: 27.5, minZ: -12.5, maxZ: 12.5, yStart: 0.5 },
  // East Wing: Central Runic Arch Bridge
  {
    id: 'chasm-central-bridge',
    chamberId: 'chasm',
    minX: 27.0,
    maxX: 35.5,
    minZ: -2.4,
    maxZ: 2.4,
    yStart: 0.5,
    yEnd: 0.0,
    slopeAxis: 'x',
  },
  // East Wing: North Perimeter Rune Walkway
  { id: 'chasm-north-walkway', chamberId: 'chasm', minX: 24.5, maxX: 55.5, minZ: -13.5, maxZ: -9.5, yStart: 1.0 },
  // East Wing: South Perimeter Rune Walkway
  { id: 'chasm-south-walkway', chamberId: 'chasm', minX: 24.5, maxX: 55.5, minZ: 9.5, maxZ: 13.5, yStart: 1.0 },
  // East Wing: North Island Connector
  {
    id: 'chasm-north-connector',
    chamberId: 'chasm',
    minX: 41.5,
    maxX: 46.5,
    minZ: -10.5,
    maxZ: -7.5,
    yStart: 1.0,
    yEnd: 0.0,
    slopeAxis: 'z',
  },
  // East Wing: South Island Connector
  {
    id: 'chasm-south-connector',
    chamberId: 'chasm',
    minX: 41.5,
    maxX: 46.5,
    minZ: 7.5,
    maxZ: 10.5,
    yStart: 0.0,
    yEnd: 1.0,
    slopeAxis: 'z',
  },
];

// Walkable circular / ring platforms
export const WALKABLE_DISCS: readonly WalkableDisc[] = [
  // Crucible Central Raised Dais
  { id: 'crucible-dais', chamberId: 'crucible', cx: 0, cz: 0, innerRadius: 0, outerRadius: 11.4, y: 1.2 },
  // Crucible Outer Amphitheater Ring
  { id: 'crucible-perimeter', chamberId: 'crucible', cx: 0, cz: 0, innerRadius: 15.2, outerRadius: 20.0, y: 0.0 },
  // East Wing Sunken Combat Island
  { id: 'chasm-combat-island', chamberId: 'chasm', cx: 44.0, cz: 0, innerRadius: 0, outerRadius: 9.8, y: 0.0 },
];

// Solid stone pillars / obelisks / altars to collide cleanly against
export const OBSTACLE_CIRCLES: readonly ObstacleCircle[] = [
  // Hoard Entry Obelisks
  { cx: -25.2, cz: -4.2, radius: 1.0 },
  { cx: -25.2, cz: 4.2, radius: 1.0 },
  // Crucible Obsidian Spires (6 around perimeter)
  { cx: -13.5, cz: -9.5, radius: 1.4 },
  { cx: 13.5, cz: -9.5, radius: 1.4 },
  { cx: -15.5, cz: 6.5, radius: 1.4 },
  { cx: 15.5, cz: 6.5, radius: 1.4 },
  // Chasm Combat Island Broken Columns & Altar
  { cx: 41.5, cz: -3.2, radius: 1.0 },
  { cx: 46.8, cz: -2.4, radius: 1.0 },
  { cx: 49.0, cz: 3.4, radius: 1.0 },
  { cx: 44.2, cz: 2.2, radius: 1.1 },
];

function evaluateRectHeight(rect: WalkableRect, x: number, z: number): number | null {
  if (x < rect.minX || x > rect.maxX || z < rect.minZ || z > rect.maxZ) {
    return null;
  }
  if (rect.yEnd === undefined || !rect.slopeAxis) {
    return rect.yStart;
  }
  if (rect.slopeAxis === 'x') {
    const t = Math.max(0, Math.min(1, (x - rect.minX) / (rect.maxX - rect.minX)));
    return rect.yStart + (rect.yEnd - rect.yStart) * t;
  }
  const t = Math.max(0, Math.min(1, (z - rect.minZ) / (rect.maxZ - rect.minZ)));
  return rect.yStart + (rect.yEnd - rect.yStart) * t;
}

export interface GroundSample {
  walkable: boolean;
  y: number;
  chamberId: ChamberId;
}

/**
 * Pure ground height & walkable area lookup.
 * Returns the highest walkable surface at (x, z), or walkable: false if over magma/void.
 */
export function sampleWalkableGround(x: number, z: number): GroundSample {
  let found = false;
  let bestY = -Infinity;
  let bestChamber: ChamberId = 'crucible';

  for (const rect of WALKABLE_RECTS) {
    const h = evaluateRectHeight(rect, x, z);
    if (h !== null && (!found || h > bestY)) {
      found = true;
      bestY = h;
      bestChamber = rect.chamberId;
    }
  }

  for (const disc of WALKABLE_DISCS) {
    const dx = x - disc.cx;
    const dz = z - disc.cz;
    const dist = Math.hypot(dx, dz);
    if (dist >= disc.innerRadius && dist <= disc.outerRadius) {
      if (!found || disc.y > bestY) {
        found = true;
        bestY = disc.y;
        bestChamber = disc.chamberId;
      }
    }
  }

  return {
    walkable: found,
    y: found ? bestY : 0,
    chamberId: bestChamber,
  };
}

/**
 * Infers which chamber the camera/player is currently viewing based on world position.
 */
export function detectChamberAtPosition(x: number, z: number): ChamberId {
  if (z > 21.5 && Math.abs(x) < 6) return 'corridor';
  if (x < -19.5) return 'hoard';
  if (x > 19.5) return 'chasm';
  return 'crucible';
}

/**
 * Resolves sliding horizontal movement across walkable stone surfaces while
 * blocking entry into magma chasms and solid stone obstacles.
 */
export function resolvePlayerMovement(
  x: number,
  z: number,
  dx: number,
  dz: number,
  playerRadius = 0.45,
): { x: number; z: number; y: number; chamberId: ChamberId; moved: boolean } {
  let nextX = x + dx;
  let nextZ = z + dz;

  // Push out of solid obstacle circles
  for (const obs of OBSTACLE_CIRCLES) {
    const vx = nextX - obs.cx;
    const vz = nextZ - obs.cz;
    const dist = Math.hypot(vx, vz);
    const minDist = obs.radius + playerRadius;
    if (dist < minDist) {
      const nx = dist > 0.0001 ? vx / dist : 1;
      const nz = dist > 0.0001 ? vz / dist : 0;
      nextX = obs.cx + nx * minDist;
      nextZ = obs.cz + nz * minDist;
    }
  }

  // Test full move
  const full = sampleWalkableGround(nextX, nextZ);
  if (full.walkable) {
    return { x: nextX, z: nextZ, y: full.y, chamberId: full.chamberId, moved: true };
  }

  // Axis-aligned wall sliding fallback
  const tryX = sampleWalkableGround(nextX, z);
  if (tryX.walkable) {
    return { x: nextX, z, y: tryX.y, chamberId: tryX.chamberId, moved: true };
  }

  const tryZ = sampleWalkableGround(x, nextZ);
  if (tryZ.walkable) {
    return { x, z: nextZ, y: tryZ.y, chamberId: tryZ.chamberId, moved: true };
  }

  const current = sampleWalkableGround(x, z);
  return { x, z, y: current.y, chamberId: current.chamberId, moved: false };
}

export function getChamberById(id: ChamberId): ChamberVista {
  return CHAMBER_VISTAS.find((v) => v.id === id) ?? CHAMBER_VISTAS[0];
}
