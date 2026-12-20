import * as THREE from 'three';
import { createLairTextureLibraryAsync } from './proceduralTextures';
import {
  createEmberParticleSystem,
  createFlameMaterial,
  createGodRayMaterial,
  createMagmaMaterial,
  enhanceMaterialWithWorldPbr,
} from './shaders';
import {
  createColossalDragonSkeleton,
  createDrakeTrophySkull,
  createHangingBrazier,
  createHangingCage,
  createHoardSkullThrone,
  createObsidianSpire,
  createRuinedColumn,
  createRunicArchway,
  createShieldAndSword,
  createSkeletonRemains,
  createTreasureChest,
  createWallTorch,
  createWarriorSkull,
  makeStoneBox,
} from './props';
import { LORE_HOTSPOTS, LoreHotspot } from './worldConfig';

export interface BuiltDragonLair {
  scene: THREE.Scene;
  animatedUniforms: Array<{ uTime: { value: number } }>;
  flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }>;
  hotspotMeshes: THREE.Mesh[];
  triangleCountEstimate: number;
  dispose: () => void;
}

function applyPlanarTopUvs(geo: THREE.BufferGeometry, tileSize = 4.2): void {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tileSize, pos.getZ(i) / tileSize);
  }
  uv.needsUpdate = true;
}

interface BridgeOptions {
  runeMat?: THREE.Material;
  omitSide?: -1 | 1;
}

function createBeveledBridge(
  lengthX: number,
  widthZ: number,
  yStart: number,
  yEnd: number,
  stoneMat: THREE.Material,
  wallMat: THREE.Material,
  options: BridgeOptions = {},
): THREE.Group {
  const { runeMat, omitSide } = options;
  const group = new THREE.Group();
  const dx = lengthX;
  const dy = yEnd - yStart;
  const slopeLen = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  const deck = new THREE.Mesh(makeStoneBox(slopeLen, 0.55, widthZ, 4.0), stoneMat);
  deck.position.set(0, (yStart + yEnd) * 0.5 - 0.275, 0);
  deck.rotation.z = angle;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const halfL = slopeLen * 0.46;
  const dropH = 3.6;
  const archShape = new THREE.Shape();
  archShape.moveTo(-halfL, 0);
  archShape.lineTo(halfL, 0);
  archShape.lineTo(halfL, -dropH);

  if (slopeLen > 15) {
    const c1 = halfL * 0.42;
    const c2 = -halfL * 0.42;
    const archR = Math.min(halfL * 0.25, 2.5);
    archShape.lineTo(c1 + archR, -dropH);
    archShape.absarc(c1, -dropH, archR, 0, Math.PI, false);
    archShape.lineTo(c2 + archR, -dropH);
    archShape.absarc(c2, -dropH, archR, 0, Math.PI, false);
  } else {
    const archR = Math.min(halfL * 0.62, 2.2);
    archShape.lineTo(archR, -dropH);
    archShape.absarc(0, -dropH, archR, 0, Math.PI, false);
  }
  archShape.lineTo(-halfL, -dropH);
  archShape.closePath();

  const extrudeDepth = widthZ * 0.86;
  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: extrudeDepth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  archGeo.translate(0, 0, -extrudeDepth * 0.5);
  const archUv = archGeo.attributes.uv;
  for (let i = 0; i < archUv.count; i++) {
    archUv.setXY(i, archUv.getX(i) / 4.0, archUv.getY(i) / 4.0);
  }
  archUv.needsUpdate = true;

  const archSpan = new THREE.Mesh(archGeo, wallMat);
  archSpan.position.set(0, (yStart + yEnd) * 0.5 - 0.555, 0);
  archSpan.rotation.z = angle;
  archSpan.receiveShadow = true;
  group.add(archSpan);

  const postCount = Math.max(2, Math.floor(lengthX / 2.6) + 1);
  const postGeo = makeStoneBox(0.42, 0.86, 0.42, 3.0);
  for (const side of [-1, 1] as const) {
    if (omitSide === side) continue;

    const rail = new THREE.Mesh(makeStoneBox(Math.max(0.4, slopeLen - 0.08), 0.16, 0.34, 3.2), wallMat);
    rail.position.set(0, (yStart + yEnd) * 0.5 + 0.94, side * (widthZ * 0.5 - 0.22));
    rail.rotation.z = angle;
    rail.castShadow = true;
    group.add(rail);

    for (let i = 0; i < postCount; i++) {
      const t = postCount === 1 ? 0.5 : i / (postCount - 1);
      const px = -lengthX * 0.5 + 0.22 + t * Math.max(0.1, lengthX - 0.44);
      const py = yStart + t * dy;
      const post = new THREE.Mesh(postGeo, wallMat);
      post.position.set(px, py + 0.43, side * (widthZ * 0.5 - 0.22));
      post.castShadow = true;
      group.add(post);

      if (runeMat && i % 2 === 1) {
        const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), runeMat);
        rune.position.set(px, py - 0.55, side * (widthZ * 0.5 + 0.07));
        if (side < 0) rune.rotation.y = Math.PI;
        group.add(rune);
      }
    }
  }

  return group;
}

export async function buildDragonLair(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  onProgress?: (percent: number, stage: string) => void,
  isCancelled?: () => boolean,
): Promise<BuiltDragonLair> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040305);
  scene.fog = new THREE.FogExp2(0x080709, 0.0165);
  scene.environmentIntensity = 0.2;

  const tex = await createLairTextureLibraryAsync(renderer, onProgress, isCancelled);
  if (!isCancelled?.()) {
    onProgress?.(96, 'Assembling sanctum geometry');
  }

  // Shared PBR Materials enhanced with AO maps + World-Space 3D Triplanar Micro-Detail & Lava Underglow
  const flagstoneWetMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0xd0d2d6,
      map: tex.flagstoneWet.map,
      normalMap: tex.flagstoneWet.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: tex.flagstoneWet.roughnessMap,
      aoMap: tex.flagstoneWet.aoMap,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      metalness: 0.18,
      envMapIntensity: 2.1,
    }),
    { grainScale: 0.55, grainContrast: 0.28, lavaGlowStrength: 0.15, wetFloorShading: true },
  );

  const flagstoneDryMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0xc8c7c4,
      map: tex.flagstoneDry.map,
      normalMap: tex.flagstoneDry.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: tex.flagstoneDry.roughnessMap,
      aoMap: tex.flagstoneDry.aoMap,
      aoMapIntensity: 0.84,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.35,
    }),
    { grainScale: 0.6, grainContrast: 0.3, lavaGlowStrength: 0.32 },
  );

  const ashlarMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0xc4c7cc,
      map: tex.ashlarWall.map,
      normalMap: tex.ashlarWall.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: tex.ashlarWall.roughnessMap,
      aoMap: tex.ashlarWall.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.26,
    }),
    { grainScale: 0.42, grainContrast: 0.32, lavaGlowStrength: 0.24 },
  );

  const basaltMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0x938d89,
      map: tex.basaltRock.map,
      normalMap: tex.basaltRock.normalMap,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: tex.basaltRock.roughnessMap,
      aoMap: tex.basaltRock.aoMap,
      aoMapIntensity: 0.92,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.22,
    }),
    { grainScale: 0.25, grainContrast: 0.38, lavaGlowStrength: 0.45, lavaGlowHeight: 3.0 },
  );

  // Weathered fossilized ivory-ash bone with deep charred crevice contrast
  const boneMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0xc0b099,
      map: tex.dragonBone.map,
      normalMap: tex.dragonBone.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: tex.dragonBone.roughnessMap,
      aoMap: tex.dragonBone.aoMap,
      aoMapIntensity: 0.88,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.24,
    }),
    { grainScale: 0.9, grainContrast: 0.24, lavaGlowStrength: 0.16 },
  );

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffefc2,
    map: tex.goldHoard.map,
    normalMap: tex.goldHoard.normalMap,
    normalScale: new THREE.Vector2(1.7, 1.7),
    roughnessMap: tex.goldHoard.roughnessMap,
    aoMap: tex.goldHoard.aoMap,
    aoMapIntensity: 0.72,
    roughness: 0.26,
    metalness: 0.97,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    envMapIntensity: 2.8,
  });

  const ironMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d2025,
    roughness: 0.34,
    metalness: 0.92,
    anisotropy: 0.55,
    envMapIntensity: 1.5,
  });

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x070a10,
    roughness: 0.09,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 2.1,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x332014,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.2,
  });

  const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x040303,
    roughness: 0.99,
    metalness: 0.0,
    envMapIntensity: 0.02,
  });

  const emberMat = new THREE.MeshStandardMaterial({
    color: 0x220802,
    emissive: 0xff5510,
    emissiveIntensity: 2.3,
    roughness: 0.65,
  });

  const crucibleDaisMat = enhanceMaterialWithWorldPbr(
    new THREE.MeshStandardMaterial({
      color: 0xcbc7c0,
      map: tex.crucibleSeal.map,
      normalMap: tex.crucibleSeal.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: tex.crucibleSeal.roughnessMap,
      aoMap: tex.crucibleSeal.aoMap,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      metalness: 0.12,
      emissiveMap: tex.crucibleSeal.emissiveMap,
      emissive: new THREE.Color(0xff5e14),
      emissiveIntensity: 1.95,
      envMapIntensity: 0.35,
    }),
    { grainScale: 0.5, grainContrast: 0.24, lavaGlowStrength: 0.22 },
  );

  const runeEmissiveMat = new THREE.MeshBasicMaterial({
    map: tex.runeGlyphs,
    color: 0xff7b1f,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  // Animated Shader Materials
  const magmaPoolMat = createMagmaMaterial({ flowSpeedX: 0.025, flowSpeedY: 0.035, uvScale: 7.5, emissiveBoost: 1.6 });
  const lavaFallMat = createMagmaMaterial({ flowSpeedX: 0.01, flowSpeedY: -0.48, uvScale: 3.2, emissiveBoost: 1.9 });
  const lavaVeinMat = createMagmaMaterial({ flowSpeedX: 0.01, flowSpeedY: -0.35, uvScale: 2.2, emissiveBoost: 1.35 });
  const flameMat = createFlameMaterial();
  const crucibleGodRayMat = createGodRayMaterial(0xbcd3ff, 0.11);
  const hoardGodRayMat = createGodRayMaterial(0xf7d7a1, 0.13);

  const animatedUniforms: Array<{ uTime: { value: number } }> = [
    magmaPoolMat.uniforms as { uTime: { value: number } },
    lavaFallMat.uniforms as { uTime: { value: number } },
    lavaVeinMat.uniforms as { uTime: { value: number } },
    flameMat.uniforms as { uTime: { value: number } },
    crucibleGodRayMat.uniforms as { uTime: { value: number } },
    hoardGodRayMat.uniforms as { uTime: { value: number } },
  ];

  // =========================================================================
  // LIGHTING RIG (Darker Spooky Chiaroscuro + Spectral Oculus + Fire Pools)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x4c6794, 0x220a04, 0.16);
  scene.add(hemiLight);

  const keySunLight = new THREE.DirectionalLight(0xb8cff5, 1.18);
  keySunLight.position.set(16, 42, -12);
  keySunLight.target.position.set(-10, 0, 0);
  scene.add(keySunLight.target);
  if (!isSoftwareGl) {
    keySunLight.castShadow = true;
    keySunLight.shadow.mapSize.set(1024, 1024);
    keySunLight.shadow.camera.near = 6;
    keySunLight.shadow.camera.far = 110;
    keySunLight.shadow.camera.left = -52;
    keySunLight.shadow.camera.right = 52;
    keySunLight.shadow.camera.top = 42;
    keySunLight.shadow.camera.bottom = -42;
    keySunLight.shadow.bias = -0.0005;
    keySunLight.shadow.normalBias = 0.025;
  }
  scene.add(keySunLight);

  const flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  const addFlickerLight = (
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    phase: number,
    decay = 1.5,
  ) => {
    const light = new THREE.PointLight(color, intensity, distance, decay);
    light.position.set(x, y, z);
    scene.add(light);
    flickerLights.push({ light, baseIntensity: intensity, phase });
  };

  // Focused atmospheric PointLights covering all 4 wings with darker dramatic pools
  addFlickerLight(0, 2.5, 36.5, 0xff6a1a, 18, 15, 0.0, 2.0); // Corridor foreground torches
  addFlickerLight(0, 2.5, 27.0, 0xff5f14, 16, 15, 0.8, 2.0); // Corridor gate torches
  addFlickerLight(0, 2.8, 0.0, 0xff4f10, 30, 32, 1.3); // Crucible magma glow
  addFlickerLight(-44.0, 5.2, 0.5, 0xffa838, 34, 28, 2.5); // Gold Hoard beam & throne gleam
  addFlickerLight(47.5, 7.5, 0.0, 0xff4a0d, 48, 44, 3.8); // East Chasm lava falls glow
  addFlickerLight(0.0, 14.5, -7.5, 0x7ca6eb, 22, 34, 5.1); // Cool spectral Crucible oculus bounce on wyrm skeleton

  // =========================================================================
  // 1. MOLTEN MAGMA SEA & FULL CAVERN ENCLOSURE (WALLS + CEILING CANOPY)
  // =========================================================================
  const magmaSea = new THREE.Mesh(new THREE.PlaneGeometry(170, 120, 24, 24), magmaPoolMat);
  magmaSea.rotation.x = -Math.PI / 2;
  magmaSea.position.set(4, -3.8, 0);
  scene.add(magmaSea);

  const cavernShell = new THREE.Group();
  const cliffGeo = new THREE.DodecahedronGeometry(1, 1);
  const cliffConfigs: Array<[number, number, number, number, number, number, number]> = [
    // North Crucible Cliff behind Dragon Skeleton
    [0, 10, -29, 30, 17, 9, 0.1],
    [-23, 12, -23, 15, 19, 10, 0.5],
    [23, 12, -23, 15, 19, 10, -0.5],
    // West Hoard Cavern Walls & Alcove Back (recessed behind Skull Throne horns)
    [-64, 10, 0, 9, 18, 22, 0],
    [-42, 10, -19, 22, 16, 8, 0.2],
    [-42, 10, 19, 22, 16, 8, -0.2],
    // East Chasm Cliffs & Waterfall Gorge
    [68, 12, 0, 10, 22, 26, 0],
    [45, 12, -26, 26, 18, 8, -0.15],
    [45, 12, 26, 26, 18, 8, 0.15],
    // South Arena Walls flanking Corridor Entrance
    [-16, 10, 26, 15, 17, 8, 0.3],
    [16, 10, 26, 15, 17, 8, -0.3],
    // Overhead Cavern Ceiling Canopy Slabs (framing Skylight Oculi)
    [-44, 22, -10, 20, 4, 12, 0.2],
    [-44, 22, 10, 20, 4, 12, -0.2],
    [-56, 22, 0, 12, 5, 18, 0],
    [45, 23, -12, 24, 4, 14, -0.1],
    [45, 23, 12, 24, 4, 14, 0.1],
    [58, 23, 0, 14, 5, 22, 0],
    [0, 23, 16, 24, 4, 12, 0],
    [-16, 23, 0, 10, 4, 22, 0.1],
    [16, 23, 0, 10, 4, 22, -0.1],
    [0, 23, -20, 24, 4, 10, 0],
  ];
  for (const [cx, cy, cz, sx, sy, sz, rotY] of cliffConfigs) {
    const cliff = new THREE.Mesh(cliffGeo, basaltMat);
    cliff.position.set(cx, cy, cz);
    cliff.scale.set(sx, sy, sz);
    cliff.rotation.y = rotY;
    cliff.receiveShadow = true;
    cavernShell.add(cliff);
  }

  // Hanging Basalt Stalactites (InstancedMesh)
  const stalactiteGeo = new THREE.ConeGeometry(0.9, 6.5, 6);
  stalactiteGeo.rotateX(Math.PI);
  const stalactites = new THREE.InstancedMesh(stalactiteGeo, basaltMat, 28);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const rad = 22 + (i % 4) * 9;
    dummy.position.set(Math.cos(angle) * rad + (i % 3 === 0 ? 32 : 0), 19.5 + (i % 3) * 1.5, Math.sin(angle) * rad * 0.7);
    dummy.scale.set(0.6 + (i % 4) * 0.35, 0.7 + (i % 5) * 0.35, 0.6 + (i % 4) * 0.35);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    stalactites.setMatrixAt(i, dummy.matrix);
  }
  stalactites.computeBoundingSphere();
  cavernShell.add(stalactites);
  scene.add(cavernShell);

  // =========================================================================
  // 2. SOUTH WING: TORCHLIT PORTCULLIS CORRIDOR (Image 4)
  // =========================================================================
  const corridorGroup = new THREE.Group();

  const corridorFloor = new THREE.Mesh(makeStoneBox(5.6, 0.6, 26.85, 4.5), flagstoneWetMat);
  corridorFloor.position.set(0, -0.31, 34.58);
  corridorFloor.receiveShadow = true;
  corridorGroup.add(corridorFloor);

  for (const side of [-1, 1]) {
    // Low recessed plinth backing under irregular curb stones (no coplanar overlap)
    const curb = new THREE.Mesh(makeStoneBox(0.48, 0.22, 25.0, 3.6), ashlarMat);
    curb.position.set(side * 2.84, 0.11, 35.3);
    curb.receiveShadow = true;
    corridorGroup.add(curb);

    // Side walls terminate at y = 3.26 (vault springline) and z = 22.7 (portcullis jamb)
    const wall = new THREE.Mesh(makeStoneBox(0.9, 3.26, 25.3, 4.4), ashlarMat);
    wall.position.set(side * 3.35, 1.63, 35.35);
    wall.receiveShadow = true;
    corridorGroup.add(wall);
  }

  const vaultGeo = new THREE.CylinderGeometry(3.38, 3.38, 25.6, 14, 1, true, 0, Math.PI);
  vaultGeo.rotateZ(Math.PI / 2);
  vaultGeo.rotateY(Math.PI / 2);
  const vaultMat = ashlarMat.clone();
  vaultMat.side = THREE.BackSide;
  const vault = new THREE.Mesh(vaultGeo, vaultMat);
  vault.position.set(0, 3.24, 35.2);
  corridorGroup.add(vault);

  for (let z = 23.0; z <= 45.0; z += 5.5) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.28, 6, 14, Math.PI), ashlarMat);
    rib.position.set(0, 3.2, z);
    corridorGroup.add(rib);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 4.4, z + 1.5),
      new THREE.Vector3(0, 3.85, z + 1.5),
      new THREE.Vector3(2.6, 4.4, z + 1.5),
    ]);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 12, 0.045, 5, false), ironMat);
    corridorGroup.add(chain);
  }

  const southSealWall = new THREE.Mesh(makeStoneBox(7.2, 6.8, 1.0, 4.0), ashlarMat);
  southSealWall.position.set(0, 3.4, 48.0);
  corridorGroup.add(southSealWall);

  for (const z of [26.0, 32.0, 38.0, 44.0]) {
    for (const side of [-1, 1]) {
      const torch = createWallTorch(ironMat, emberMat, flameMat);
      torch.position.set(side * 2.86, 2.35, z);
      torch.rotation.y = side * -Math.PI / 2;
      corridorGroup.add(torch);

      const shackleRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 10), ironMat);
      shackleRing.position.set(side * 2.88, 1.4, z + 2.2);
      shackleRing.rotation.y = Math.PI / 2;
      corridorGroup.add(shackleRing);
    }
  }

  // Hand-hewn irregular curb blocks & fallen masonry rubble along Corridor curbs (Image 4)
  const curbBlockGeo = makeStoneBox(0.95, 0.62, 1.45, 3.0);
  const curbBlocks = new THREE.InstancedMesh(curbBlockGeo, ashlarMat, 36);
  const cDummy = new THREE.Object3D();
  for (let i = 0; i < 18; i++) {
    const cz = 23.0 + i * 1.32;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const idx = i * 2 + s;
      cDummy.position.set(
        side * (2.62 + ((i * 7 + s) % 3) * 0.08),
        0.26 + ((i * 3 + s) % 4) * 0.035,
        cz,
      );
      cDummy.rotation.set(
        (((i + s) % 3) - 1) * 0.03,
        (((i * 5 + s) % 5) - 2) * 0.025,
        (((i + s) % 2) - 0.5) * 0.03,
      );
      cDummy.scale.set(0.92 + ((i + s) % 3) * 0.1, 0.85 + ((i * 2 + s) % 4) * 0.12, 0.86 + ((i + s) % 3) * 0.12);
      cDummy.updateMatrix();
      curbBlocks.setMatrixAt(idx, cDummy.matrix);
    }
  }
  curbBlocks.computeBoundingSphere();
  corridorGroup.add(curbBlocks);

  // Fallen warrior skulls tucked beside the Corridor damp stone curbs
  for (const [sx, sz, ry] of [
    [-2.15, 29.4, 0.7],
    [2.1, 37.6, -1.1],
  ]) {
    const skull = createWarriorSkull(boneMat, cavityMat);
    skull.position.set(sx, 0.02, sz);
    skull.rotation.set(0.18, ry, -0.15);
    corridorGroup.add(skull);
  }

  // Raised Spiked Iron Portcullis Gate at z = 22.0
  const portcullis = new THREE.Group();
  portcullis.position.set(0, 3.25, 22.0);
  for (let x = -2.4; x <= 2.41; x += 0.48) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.1, 6), ironMat);
    bar.position.set(x, 1.55, 0);
    bar.castShadow = true;
    portcullis.add(bar);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 4), ironMat);
    spike.rotation.x = Math.PI;
    spike.position.set(x, -0.18, 0);
    portcullis.add(spike);
  }
  for (const py of [0.35, 1.15, 1.95, 2.75]) {
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.11, 0.14), ironMat);
    crossbar.position.set(0, py, 0);
    portcullis.add(crossbar);
  }
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(makeStoneBox(1.1, 6.2, 1.4, 3.8), ashlarMat);
    jamb.position.set(side * 3.15, 3.1, 22.0);
    corridorGroup.add(jamb);
  }
  const lintel = new THREE.Mesh(makeStoneBox(7.4, 1.3, 1.5, 3.8), ashlarMat);
  lintel.position.set(0, 5.8, 22.0);
  corridorGroup.add(lintel);
  corridorGroup.add(portcullis);

  for (const side of [-1, 1]) {
    const cage = createHangingCage(ironMat, 4.5);
    cage.position.set(side * 3.4, 3.6, 18.8);
    corridorGroup.add(cage);
  }

  scene.add(corridorGroup);

  // =========================================================================
  // 3. CENTRAL HUB: DRAGON SKELETON CRUCIBLE ARENA (Image 3)
  // =========================================================================
  const crucibleGroup = new THREE.Group();

  const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.6, 0.35, 48), crucibleDaisMat);
  daisTop.position.set(0, 1.03, 0);
  daisTop.receiveShadow = true;
  crucibleGroup.add(daisTop);

  const daisBase = new THREE.Mesh(new THREE.CylinderGeometry(11.3, 12.6, 5.2, 24), basaltMat);
  daisBase.position.set(0, -1.7, 0);
  daisBase.receiveShadow = true;
  crucibleGroup.add(daisBase);

  const southBridge = createBeveledBridge(9.7, 5.0, 1.18, -0.01, flagstoneDryMat, ashlarMat);
  southBridge.rotation.y = -Math.PI / 2;
  southBridge.position.set(0, 0, 16.25);
  crucibleGroup.add(southBridge);

  const northSteps = createBeveledBridge(7.0, 6.0, 1.18, 0.0, flagstoneDryMat, ashlarMat);
  northSteps.rotation.y = Math.PI / 2;
  northSteps.position.set(0, 0, -14.88);
  crucibleGroup.add(northSteps);

  const westBridge = createBeveledBridge(8.1, 5.0, -0.01, 1.18, flagstoneDryMat, ashlarMat);
  westBridge.position.set(-15.42, 0, 0);
  crucibleGroup.add(westBridge);

  const eastBridge = createBeveledBridge(8.1, 5.0, 1.18, 0.48, flagstoneDryMat, ashlarMat);
  eastBridge.position.set(15.42, 0, 0);
  crucibleGroup.add(eastBridge);

  const outerRingGeo = new THREE.RingGeometry(15.2, 20.6, 40);
  outerRingGeo.rotateX(-Math.PI / 2);
  applyPlanarTopUvs(outerRingGeo, 4.4);
  const outerRing = new THREE.Mesh(outerRingGeo, flagstoneDryMat);
  outerRing.position.set(0, -0.035, 0);
  outerRing.receiveShadow = true;
  crucibleGroup.add(outerRing);

  const outerRimWall = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 15.6, 4.2, 40, 1, true), basaltMat);
  outerRimWall.position.set(0, -2.14, 0);
  crucibleGroup.add(outerRimWall);

  // Tiered amphitheater steps & perimeter vaulted arches
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * 20.8;
    const z = Math.sin(a) * 20.8;
    const isPortal = (Math.abs(x) < 6 && z > 15) || (Math.abs(z) < 6 && Math.abs(x) > 15);
    if (isPortal) continue;

    const bay = new THREE.Group();
    bay.position.set(x, 0, z);
    bay.rotation.y = -a + Math.PI / 2;

    for (let step = 0; step < 3; step++) {
      const tier = new THREE.Mesh(makeStoneBox(7.2, 0.65, 1.3, 4.0), ashlarMat);
      tier.position.set(0, step * 0.65 + 0.32, -step * 1.1);
      tier.receiveShadow = true;
      bay.add(tier);
    }

    const pillar = new THREE.Mesh(makeStoneBox(1.4, 8.8, 1.6, 4.0), ashlarMat);
    pillar.position.set(3.4, 4.4, -2.6);
    pillar.castShadow = true;
    bay.add(pillar);

    const archTop = new THREE.Mesh(makeStoneBox(7.4, 1.5, 1.6, 4.0), ashlarMat);
    archTop.position.set(0, 8.6, -2.6);
    bay.add(archTop);

    crucibleGroup.add(bay);
  }

  // 6 Iron-Bound Obsidian Spires around Crucible
  const spireCoords: Array<[number, number, number]> = [
    [-13.5, 0, -9.5],
    [13.5, 0, -9.5],
    [-15.5, 0, 6.5],
    [15.5, 0, 6.5],
    [-9.2, 0, -14.2],
    [9.2, 0, -14.2],
  ];
  for (const [sx, sy, sz] of spireCoords) {
    const spire = createObsidianSpire(obsidianMat, ironMat, emberMat, 8.5);
    spire.position.set(sx, sy - 0.5, sz);
    crucibleGroup.add(spire);
  }

  // 4 Hanging Chain Braziers suspended above Crucible
  const brazierCoords: Array<[number, number, number]> = [
    [-9.5, 9.5, -7.5],
    [9.5, 9.5, -7.5],
    [-10.5, 9.5, 8.5],
    [10.5, 9.5, 8.5],
  ];
  for (const [bx, by, bz] of brazierCoords) {
    const brazier = createHangingBrazier(ironMat, emberMat, flameMat, 11.0);
    brazier.position.set(bx, by, bz);
    crucibleGroup.add(brazier);
  }

  const wyrmSkeleton = createColossalDragonSkeleton(boneMat, cavityMat);
  crucibleGroup.add(wyrmSkeleton);

  // Twin molten cliff lava veins pouring down behind the Crucible North Rim (Image 3)
  for (const [lx, lz] of [
    [-6.8, -18.0],
    [5.8, -17.5],
  ]) {
    const veinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.5, -2.2),
      new THREE.Vector3(0, 2.2, -0.8),
      new THREE.Vector3(0, -0.4, 0.8),
      new THREE.Vector3(0, -4.0, 1.8),
    ]);
    const veinGeo = new THREE.TubeGeometry(veinCurve, 12, 0.72, 7, false);
    veinGeo.scale(1.1, 1.0, 0.55);
    const veinMesh = new THREE.Mesh(veinGeo, lavaVeinMat);
    veinMesh.position.set(lx, 0, lz);
    crucibleGroup.add(veinMesh);
  }

  // Ground braziers flanking the North steps (glows straight through the Portcullis!)
  for (const side of [-1, 1]) {
    const northBrazier = createHangingBrazier(ironMat, emberMat, flameMat, 0.01);
    northBrazier.position.set(side * 4.4, 0.0, -14.2);
    crucibleGroup.add(northBrazier);

    const stepSkull = createWarriorSkull(boneMat, cavityMat);
    stepSkull.position.set(side * 6.2, 0.02, 13.8);
    stepSkull.rotation.set(0.15, side * -0.9, 0);
    crucibleGroup.add(stepSkull);
  }

  for (let i = 0; i < 3; i++) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 6.4, 28, 16, 1, true), crucibleGodRayMat);
    beam.position.set(-2.5 + i * 3.0, 13.5, -6.5 + i * 2.2);
    beam.rotation.z = -0.22;
    beam.rotation.x = 0.16;
    crucibleGroup.add(beam);
  }

  scene.add(crucibleGroup);

  // =========================================================================
  // 4. WEST WING: DRAGON HOARD & SKULL THRONE ALCOVE (Image 1)
  // =========================================================================
  const hoardGroup = new THREE.Group();

  const hoardEntry = new THREE.Mesh(makeStoneBox(8.0, 0.8, 19.0, 4.5), flagstoneWetMat);
  hoardEntry.position.set(-23.52, -0.41, 0);
  hoardEntry.receiveShadow = true;
  hoardGroup.add(hoardEntry);

  for (const side of [-1, 1]) {
    const obelisk = new THREE.Mesh(makeStoneBox(1.4, 5.2, 1.4, 3.8), ashlarMat);
    obelisk.position.set(-25.2, 2.6, side * 4.2);
    obelisk.castShadow = true;
    hoardGroup.add(obelisk);
  }

  const weaponVignette = createShieldAndSword(ironMat, woodMat);
  weaponVignette.position.set(-23.0, 0.0, 5.8);
  weaponVignette.rotation.y = 0.8;
  hoardGroup.add(weaponVignette);

  const hoardBridge = createBeveledBridge(9.6, 4.8, 0.34, -0.01, flagstoneWetMat, ashlarMat);
  hoardBridge.position.set(-32.36, 0, 0);
  hoardGroup.add(hoardBridge);

  const hoardStep1 = new THREE.Mesh(makeStoneBox(5.9, 1.4, 19.0, 4.5), flagstoneDryMat);
  hoardStep1.position.set(-40.15, -0.05, 0);
  hoardStep1.receiveShadow = true;
  hoardGroup.add(hoardStep1);

  const hoardStep2 = new THREE.Mesh(makeStoneBox(9.0, 2.2, 16.0, 4.5), flagstoneDryMat);
  hoardStep2.position.set(-47.62, 0.65, 0);
  hoardStep2.receiveShadow = true;
  hoardGroup.add(hoardStep2);

  // Sculpted organic Gold Coin Treasure Drifts flanking the Skull Throne & spilled down steps
  const moundSpecs: Array<[number, number, number, number, number, number]> = [
    [-42.8, 0.62, -5.2, 4.1, 1.45, 3.6],
    [-42.6, 0.62, 5.2, 4.1, 1.45, 3.6],
    [-47.2, 1.65, -5.8, 4.7, 2.15, 4.0],
    [-47.2, 1.65, 5.8, 4.7, 2.15, 4.0],
    [-49.8, 1.75, -3.8, 3.8, 1.95, 3.1],
    [-49.8, 1.75, 3.8, 3.8, 1.95, 3.1],
    [-38.8, 0.58, -6.2, 2.2, 0.55, 1.9],
    [-25.8, -0.02, -6.4, 1.8, 0.35, 1.6],
  ];
  const moundGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const mPos = moundGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const vx = mPos.getX(i);
    const vy = mPos.getY(i);
    const vz = mPos.getZ(i);
    if (vy > 0.04) {
      const ripple = 1.0 + 0.14 * Math.sin(vx * 5.2 + vz * 4.1) + 0.09 * Math.cos(vz * 7.3 - vx * 3.4);
      mPos.setXYZ(i, vx * ripple, vy * (0.94 + 0.14 * Math.sin(vx * 6.0)), vz * ripple);
    }
  }
  moundGeo.computeVertexNormals();

  for (const [mx, my, mz, sx, sy, sz] of moundSpecs) {
    const mound = new THREE.Mesh(moundGeo, goldMat);
    mound.position.set(mx, my, mz);
    mound.scale.set(sx, sy, sz);
    mound.castShadow = true;
    mound.receiveShadow = true;
    hoardGroup.add(mound);
  }

  const chestCoords: Array<[number, number, number, number]> = [
    [-41.5, 0.65, -5.5, 0.6],
    [-41.8, 0.65, 5.2, -0.5],
    [-46.2, 1.75, 4.2, -0.9],
  ];
  for (const [cx, cy, cz, ry] of chestCoords) {
    const chest = createTreasureChest(woodMat, ironMat, goldMat);
    chest.position.set(cx, cy, cz);
    chest.rotation.y = ry;
    hoardGroup.add(chest);
  }

  const skullThrone = createHoardSkullThrone(boneMat, ashlarMat, cavityMat);
  skullThrone.position.set(-50.5, 2.65, 0);
  hoardGroup.add(skullThrone);

  for (const side of [-1, 1]) {
    const floorBrazier = createHangingBrazier(ironMat, emberMat, flameMat, 0.01);
    floorBrazier.position.set(-41.5, 0.7, side * 3.8);
    hoardGroup.add(floorBrazier);

    const cage = createHangingCage(ironMat, 5.0);
    cage.position.set(-34.0, 5.5, side * 6.8);
    hoardGroup.add(cage);

    // Horned Drake trophy skulls flanking the Hoard stone obelisks
    const drakeTrophy = createDrakeTrophySkull(boneMat, cavityMat);
    drakeTrophy.position.set(-24.4, 0.55, side * 4.2);
    drakeTrophy.rotation.set(-0.2, Math.PI / 2 - side * 0.45, 0);
    hoardGroup.add(drakeTrophy);
  }

  // Fallen warrior skeletal remains & skulls among the Hoard steps & foreground (Image 1)
  for (const [rx, ry, rz, rotY] of [
    [-24.2, 0.02, -4.8, 0.8],
    [-38.6, 0.36, 4.4, -0.6],
    [-42.2, 0.82, -2.8, 1.4],
  ]) {
    const remains = createSkeletonRemains(boneMat, cavityMat);
    remains.position.set(rx, ry, rz);
    remains.rotation.y = rotY;
    hoardGroup.add(remains);
  }

  for (let i = 0; i < 2; i++) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 5.8, 26, 16, 1, true), hoardGodRayMat);
    shaft.position.set(-45.0 + i * 3.5, 12.8, -1.5 + i * 3.0);
    shaft.rotation.z = 0.28;
    hoardGroup.add(shaft);
  }

  scene.add(hoardGroup);

  // =========================================================================
  // 5. EAST WING: MAGMA RUNE CHASM & DUAL LAVA FALLS (Image 2)
  // =========================================================================
  const chasmGroup = new THREE.Group();

  const chasmTerrace = new THREE.Mesh(makeStoneBox(8.0, 1.4, 25.0, 4.5), flagstoneDryMat);
  chasmTerrace.position.set(23.5, -0.2, 0);
  chasmTerrace.receiveShadow = true;
  chasmGroup.add(chasmTerrace);

  const triumphalArch = createRunicArchway(ashlarMat, runeEmissiveMat);
  triumphalArch.position.set(25.2, 0.5, 0);
  chasmGroup.add(triumphalArch);

  const chasmCenterBridge = createBeveledBridge(6.7, 4.8, 0.48, -0.02, flagstoneDryMat, ashlarMat, {
    runeMat: runeEmissiveMat,
  });
  chasmCenterBridge.position.set(30.88, 0, 0);
  chasmGroup.add(chasmCenterBridge);

  for (const side of [-1, 1]) {
    // Split side walkways around connector stairs so railings never clip through stairs & decks never Z-fight
    const walkWest = createBeveledBridge(14.1, 4.2, 1.0, 1.0, flagstoneDryMat, ashlarMat, {
      runeMat: runeEmissiveMat,
    });
    walkWest.position.set(34.55, 0, side * 11.5);
    chasmGroup.add(walkWest);

    const walkTee = createBeveledBridge(4.8, 4.2, 1.0, 1.0, flagstoneDryMat, ashlarMat, {
      omitSide: (side > 0 ? -1 : 1) as -1 | 1,
    });
    walkTee.position.set(44.02, 0, side * 11.5);
    chasmGroup.add(walkTee);

    const walkEast = createBeveledBridge(9.0, 4.2, 1.0, 1.0, flagstoneDryMat, ashlarMat, {
      runeMat: runeEmissiveMat,
    });
    walkEast.position.set(50.94, 0, side * 11.5);
    chasmGroup.add(walkEast);

    const connector = createBeveledBridge(1.9, 4.6, side < 0 ? -0.02 : 0.98, side < 0 ? 0.98 : -0.02, flagstoneDryMat, ashlarMat);
    connector.rotation.y = Math.PI / 2;
    connector.position.set(44.02, 0, side * 8.42);
    chasmGroup.add(connector);
  }

  const islandTopGeo = new THREE.CylinderGeometry(9.8, 10.2, 0.6, 8);
  applyPlanarTopUvs(islandTopGeo, 4.4);
  const islandTop = new THREE.Mesh(islandTopGeo, flagstoneDryMat);
  islandTop.position.set(44.0, -0.3, 0);
  islandTop.receiveShadow = true;
  chasmGroup.add(islandTop);

  const islandBase = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 11.2, 4.6, 8), basaltMat);
  islandBase.position.set(44.0, -2.92, 0);
  chasmGroup.add(islandBase);

  const colPositions: Array<[number, number, number]> = [
    [41.5, -3.2, 3.6],
    [46.8, -2.4, 4.4],
    [49.0, 3.4, 2.8],
  ];
  for (const [cx, cz, ch] of colPositions) {
    const col = createRuinedColumn(ashlarMat, ch);
    col.position.set(cx, 0, cz);
    chasmGroup.add(col);
  }

  const altar = new THREE.Mesh(makeStoneBox(1.8, 1.1, 2.4, 3.2), ashlarMat);
  altar.position.set(44.2, 0.55, 2.2);
  altar.castShadow = true;
  altar.receiveShadow = true;
  chasmGroup.add(altar);

  // Horned Drake skull trophy perched atop the Chasm stone altar + warrior skulls by ruined columns
  const altarSkull = createDrakeTrophySkull(boneMat, cavityMat);
  altarSkull.position.set(44.2, 1.32, 2.2);
  altarSkull.rotation.set(-0.15, -Math.PI / 2, 0);
  chasmGroup.add(altarSkull);

  for (const [wx, wz, ry] of [
    [41.2, -1.9, 0.4],
    [47.5, -1.2, -1.1],
  ]) {
    const wSkull = createWarriorSkull(boneMat, cavityMat);
    wSkull.position.set(wx, 0.02, wz);
    wSkull.rotation.set(0.15, ry, 0);
    chasmGroup.add(wSkull);
  }

  for (const [wx, wz, ry] of [
    [39.0, 3.5, 0.3],
    [46.5, -5.8, -0.4],
    [40.2, -5.8, 0.5],
  ]) {
    const coverWall = new THREE.Mesh(makeStoneBox(2.8, 1.15, 0.65, 3.2), ashlarMat);
    coverWall.position.set(wx, 0.58, wz);
    coverWall.rotation.y = ry;
    coverWall.castShadow = true;
    chasmGroup.add(coverWall);
  }

  for (const side of [-1, 1]) {
    const fallCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.8, 17.5, 0),
      new THREE.Vector3(0.9, 10.0, 0),
      new THREE.Vector3(0.1, 3.0, 0),
      new THREE.Vector3(-0.3, -4.2, 0),
    ]);
    const fallGeo = new THREE.TubeGeometry(fallCurve, 18, 2.2, 8, false);
    fallGeo.scale(0.55, 1.0, 1.55);
    const fallMesh = new THREE.Mesh(fallGeo, lavaFallMat);
    fallMesh.position.set(57.2, 0, side * 10.2);
    chasmGroup.add(fallMesh);

    // Jagged basalt cliff overhang anchored directly into the eastern cavern ceiling & wall
    const spoutRock = new THREE.Mesh(cliffGeo, basaltMat);
    spoutRock.position.set(60.2, 18.2, side * 10.2);
    spoutRock.scale.set(5.4, 3.8, 6.4);
    spoutRock.rotation.set(0.15, side * 0.3, 0.2);
    chasmGroup.add(spoutRock);
  }

  scene.add(chasmGroup);

  // =========================================================================
  // 6. GPU EMBERS, CREEPING CAVERN MIST & SUNLIT DUST PARTICLES
  // =========================================================================
  const embers = createEmberParticleSystem(
    isSoftwareGl ? 110 : 260,
    { minX: -52, maxX: 60, minY: -2, maxY: 16, minZ: -20, maxZ: 40 },
    0xff7a22,
    0.26,
    1.15,
    tex.softGlow,
  );
  scene.add(embers.points);
  animatedUniforms.push(embers.material.uniforms as { uTime: { value: number } });

  const dustMotes = createEmberParticleSystem(
    isSoftwareGl ? 65 : 150,
    { minX: -50, maxX: 12, minY: 1, maxY: 17, minZ: -14, maxZ: 12 },
    0xd7e3fa,
    0.18,
    0.22,
    tex.softGlow,
  );
  scene.add(dustMotes.points);
  animatedUniforms.push(dustMotes.material.uniforms as { uTime: { value: number } });

  const mistMotes = createEmberParticleSystem(
    isSoftwareGl ? 45 : 95,
    { minX: -48, maxX: 52, minY: -0.6, maxY: 3.4, minZ: -16, maxZ: 42 },
    0x6b7f9e,
    1.45,
    0.12,
    tex.softGlow,
  );
  scene.add(mistMotes.points);
  animatedUniforms.push(mistMotes.material.uniforms as { uTime: { value: number } });

  // =========================================================================
  // 7. SUBTLE INTERACTIVE RAYCAST LORE BEACONS (Layer 1, off main sightlines)
  // =========================================================================
  const hotspotMeshes: THREE.Mesh[] = [];
  const hotspotGeo = new THREE.OctahedronGeometry(0.24, 0);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xffa833,
    transparent: true,
    opacity: 0.78,
  });

  for (const spot of LORE_HOTSPOTS) {
    const marker = new THREE.Mesh(hotspotGeo, hotspotMat);
    marker.position.set(spot.position.x, spot.position.y, spot.position.z);
    marker.layers.enable(1);
    marker.userData.hotspot = spot as LoreHotspot;
    scene.add(marker);
    hotspotMeshes.push(marker);
  }

  let triCount = 0;
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const geo = (obj as THREE.Mesh).geometry;
      const count = geo.index ? geo.index.count : geo.attributes.position?.count ?? 0;
      const mult = (obj as THREE.InstancedMesh).isInstancedMesh ? (obj as THREE.InstancedMesh).count : 1;
      triCount += Math.round((count / 3) * mult);
    }
  });

  return {
    scene,
    animatedUniforms,
    flickerLights,
    hotspotMeshes,
    triangleCountEstimate: triCount,
    dispose: () => {
      tex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
