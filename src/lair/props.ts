import * as THREE from 'three';

/**
 * Creates a BoxGeometry with world-scale UVs so stone blocks never stretch
 * on tall piers, long walls, or narrow balustrades.
 */
export function makeStoneBox(w: number, h: number, d: number, tileSize = 4.2): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;

  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);

    if (nx > 0.5) {
      uv.setXY(i, (u * d) / tileSize, (v * h) / tileSize);
    } else if (ny > 0.5) {
      uv.setXY(i, (u * w) / tileSize, (v * d) / tileSize);
    } else {
      uv.setXY(i, (u * w) / tileSize, (v * h) / tileSize);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function normalizeCylinderUvs(
  geo: THREE.CylinderGeometry,
  radius: number,
  height: number,
  tileSize = 4.2,
): THREE.CylinderGeometry {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  const circum = Math.PI * 2 * radius;

  for (let i = 0; i < uv.count; i++) {
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (ny > 0.7) {
      uv.setXY(i, (u * radius * 2) / tileSize, (v * radius * 2) / tileSize);
    } else {
      uv.setXY(i, (u * circum) / tileSize, (v * height) / tileSize);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createHornTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 16,
  radialSegments = 7,
  ribbed = false,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const center = new THREE.Vector3();
  const ringStride = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const ribMod = ribbed ? 1.0 + 0.085 * Math.sin(t * Math.PI * 14) : 1.0;
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.78)) * ribMod;
    for (let j = 0; j < ringStride; j++) {
      const idx = i * ringStride + j;
      if (idx >= pos.count) continue;
      v.fromBufferAttribute(pos, idx);
      v.sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export interface DragonSkullOptions {
  scale?: number;
  jawOpenRad?: number;
  hornSpread?: number;
}

/**
 * High-detail anatomical Dragon Skull assembly:
 * Faceted angular cranium, sculpted nasal snout crest, flaring cheekbone spurs,
 * overhanging V-brow plates, deeply recessed orbital hollows, 5 dorsal crown spines,
 * ribbed swept horns, curved alternating fangs, and an open V-shaped split mandible.
 */
export function createDragonSkullGroup(
  boneMat: THREE.Material,
  cavityMat: THREE.Material,
  options: DragonSkullOptions = {},
): THREE.Group {
  const { scale = 1, jawOpenRad = 0.48, hornSpread = 1.0 } = options;
  const group = new THREE.Group();

  // 1. Tapered angular braincase / cranium
  const craniumGeo = new THREE.DodecahedronGeometry(1.28, 2);
  craniumGeo.scale(1.08, 0.78, 1.28);
  const cranium = new THREE.Mesh(craniumGeo, boneMat);
  cranium.position.set(0, 0.56, -0.42);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  group.add(cranium);

  // Dark inner palatal / temporal cavity behind cheekbones
  const throatGeo = new THREE.SphereGeometry(0.76, 10, 8);
  throatGeo.scale(0.85, 0.58, 1.2);
  const throat = new THREE.Mesh(throatGeo, cavityMat);
  throat.position.set(0, 0.12, 0.35);
  group.add(throat);

  // 2. Chiseled tapered upper snout & overhanging maxillary ridge
  const snoutBridgeGeo = createHornTube(
    [
      new THREE.Vector3(0, 0.54, 0.05),
      new THREE.Vector3(0, 0.44, 1.05),
      new THREE.Vector3(0, 0.28, 2.05),
      new THREE.Vector3(0, 0.08, 2.68),
    ],
    0.84,
    0.24,
    12,
    7,
    false,
  );
  snoutBridgeGeo.scale(0.88, 0.62, 1.0);
  const snoutBridge = new THREE.Mesh(snoutBridgeGeo, boneMat);
  snoutBridge.castShadow = true;
  snoutBridge.receiveShadow = true;
  group.add(snoutBridge);

  // Sculpted tapered nasal crest & flared nostril bosses
  const nasalRidgeGeo = createHornTube(
    [
      new THREE.Vector3(0, 0.78, 0.25),
      new THREE.Vector3(0, 0.64, 1.25),
      new THREE.Vector3(0, 0.42, 2.25),
    ],
    0.22,
    0.09,
    8,
    6,
  );
  const nasalRidge = new THREE.Mesh(nasalRidgeGeo, boneMat);
  nasalRidge.castShadow = true;
  group.add(nasalRidge);

  for (const side of [-1, 1]) {
    // Flared nostril horn boss & recessed nostril hollow
    const nostrilWall = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.44, 6), boneMat);
    nostrilWall.position.set(side * 0.22, 0.36, 2.36);
    nostrilWall.rotation.set(0.5, 0, side * -0.4);
    group.add(nostrilWall);

    const nostrilPit = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), cavityMat);
    nostrilPit.scale.set(0.8, 0.9, 1.4);
    nostrilPit.position.set(side * 0.14, 0.24, 2.46);
    group.add(nostrilPit);

    // Flared upper jaw maxilla & serrated bone edge
    const maxillaGeo = createHornTube(
      [
        new THREE.Vector3(side * 0.94, 0.12, 0.15),
        new THREE.Vector3(side * 0.7, 0.02, 1.25),
        new THREE.Vector3(side * 0.34, -0.02, 2.32),
      ],
      0.34,
      0.16,
      10,
      6,
    );
    const maxilla = new THREE.Mesh(maxillaGeo, boneMat);
    maxilla.castShadow = true;
    group.add(maxilla);

    // Sculpted arched Supraorbital Brow Crest (curved bone ridge framing the eye!)
    const browArchGeo = createHornTube(
      [
        new THREE.Vector3(side * 0.44, 0.78, 0.92),
        new THREE.Vector3(side * 0.86, 0.96, 0.44),
        new THREE.Vector3(side * 1.12, 0.92, -0.18),
      ],
      0.18,
      0.24,
      10,
      6,
    );
    const browArch = new THREE.Mesh(browArchGeo, boneMat);
    browArch.castShadow = true;
    group.add(browArch);

    // Cheekbone Zygomatic Arch & Lateral Spur
    const jugalGeo = createHornTube(
      [
        new THREE.Vector3(side * 1.12, 0.26, -0.55),
        new THREE.Vector3(side * 1.22, 0.24, 0.22),
        new THREE.Vector3(side * 0.86, 0.18, 0.88),
      ],
      0.24,
      0.17,
      8,
      6,
    );
    const jugal = new THREE.Mesh(jugalGeo, boneMat);
    group.add(jugal);

    // Recessed organic orbital shadow hollow tucked cleanly under the brow arch
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), cavityMat);
    socket.scale.set(0.75, 0.85, 1.25);
    socket.position.set(side * 0.66, 0.56, 0.4);
    socket.rotation.y = side * 0.42;
    group.add(socket);
  }

  // 3. Row of 5 jagged sagittal crown crest spikes along the top of the skull
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const spikeH = 0.62 - t * 0.24;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, spikeH, 5), boneMat);
    spike.position.set(0, 1.18 - t * 0.32, -0.95 + t * 1.45);
    spike.rotation.x = -0.55;
    spike.castShadow = true;
    group.add(spike);
  }

  // 4. Giant Ribbed Swept Horns & Secondary Cheek/Temporal Spikes
  for (const side of [-1, 1]) {
    const primaryHornGeo = createHornTube(
      [
        new THREE.Vector3(side * 0.72, 0.92, -0.28),
        new THREE.Vector3(side * 1.55 * hornSpread, 1.88, -0.82),
        new THREE.Vector3(side * 2.18 * hornSpread, 2.92, -1.42),
        new THREE.Vector3(side * 2.35 * hornSpread, 3.85, -1.82),
      ],
      0.38,
      0.035,
      18,
      8,
      true,
    );
    const primaryHorn = new THREE.Mesh(primaryHornGeo, boneMat);
    primaryHorn.castShadow = true;
    group.add(primaryHorn);

    const cheekHornGeo = createHornTube(
      [
        new THREE.Vector3(side * 1.15, 0.24, -0.18),
        new THREE.Vector3(side * 1.92 * hornSpread, 0.62, -0.72),
        new THREE.Vector3(side * 2.45 * hornSpread, 1.14, -1.16),
      ],
      0.27,
      0.03,
      12,
      7,
      true,
    );
    const cheekHorn = new THREE.Mesh(cheekHornGeo, boneMat);
    cheekHorn.castShadow = true;
    group.add(cheekHorn);

    const subJawSpur = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 5), boneMat);
    subJawSpur.position.set(side * 1.32, -0.14, -0.55);
    subJawSpur.rotation.set(-0.95, 0, side * -0.85);
    group.add(subJawSpur);
  }

  // 5. Curved Upper Maxillary Fangs & Serrated Teeth
  const upperTeethSpecs: Array<[number, number, number, number]> = [
    [0.24, 2.52, 0.64, 0.1],
    [0.42, 2.12, 0.78, 0.12],
    [0.54, 1.72, 0.56, 0.09],
    [0.64, 1.34, 0.68, 0.11],
    [0.72, 0.96, 0.48, 0.085],
    [0.78, 0.58, 0.42, 0.08],
  ];
  for (const side of [-1, 1]) {
    for (const [fx, fz, fLen, fRad] of upperTeethSpecs) {
      const fangGeo = createHornTube(
        [
          new THREE.Vector3(side * fx, -0.02, fz),
          new THREE.Vector3(side * (fx * 0.96), -fLen * 0.55, fz - 0.04),
          new THREE.Vector3(side * (fx * 0.9), -fLen, fz - 0.12),
        ],
        fRad,
        0.012,
        6,
        5,
      );
      const fang = new THREE.Mesh(fangGeo, boneMat);
      group.add(fang);
    }
  }

  // 6. Open V-Shaped Split Lower Mandible (hollow interior for Throne / roaring Maw)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.22, -0.25);
  jawGroup.rotation.x = jawOpenRad;

  for (const side of [-1, 1]) {
    const ramusGeo = createHornTube(
      [
        new THREE.Vector3(side * 1.05, 0.12, -0.15),
        new THREE.Vector3(side * 0.88, -0.14, 0.85),
        new THREE.Vector3(side * 0.46, -0.18, 1.85),
        new THREE.Vector3(0, -0.1, 2.52),
      ],
      0.28,
      0.14,
      12,
      6,
    );
    const ramus = new THREE.Mesh(ramusGeo, boneMat);
    ramus.castShadow = true;
    ramus.receiveShadow = true;
    jawGroup.add(ramus);

    // Lower jaw curved fangs pointing upward
    for (const [lx, lz, lLen] of [
      [0.24, 2.28, 0.46],
      [0.44, 1.8, 0.52],
      [0.62, 1.28, 0.4],
      [0.76, 0.78, 0.34],
    ]) {
      const lowerFangGeo = createHornTube(
        [
          new THREE.Vector3(side * lx, -0.08, lz),
          new THREE.Vector3(side * (lx * 0.94), lLen * 0.6, lz - 0.04),
          new THREE.Vector3(side * (lx * 0.88), lLen, lz - 0.1),
        ],
        0.085,
        0.01,
        5,
        5,
      );
      jawGroup.add(new THREE.Mesh(lowerFangGeo, boneMat));
    }
  }

  // Chin bone plate fusing the two rami at the symphysis tip
  const chinTip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), boneMat);
  chinTip.rotation.x = Math.PI / 2;
  chinTip.position.set(0, -0.14, 2.38);
  jawGroup.add(chinTip);

  group.add(jawGroup);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Monumental fossilized Dragon Skeleton draped across the Crucible North Cliff (Image 3):
 * Roaring skull perched above the amphitheater tiers, clawed skeletal forelimbs clutching
 * the stepped stone edge, sprawling 5-spar wings, and 34-vertebra serpentine ribcage & tail.
 */
export function createColossalDragonSkeleton(boneMat: THREE.Material, cavityMat: THREE.Material): THREE.Group {
  const skeleton = new THREE.Group();

  // Giant roaring skull leaning over the Crucible North Rim
  const skull = createDragonSkullGroup(boneMat, cavityMat, {
    scale: 2.35,
    jawOpenRad: 0.62,
    hornSpread: 1.18,
  });
  skull.position.set(2.4, 7.2, -19.0);
  skull.rotation.set(0.32, -0.26, -0.08);
  skeleton.add(skull);

  // Sinuous Neck, Thorax, & Tail Spine wrapping around West amphitheater tiers
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.6, 6.5, -21.2),
    new THREE.Vector3(-2.5, 6.0, -23.4),
    new THREE.Vector3(-8.5, 5.4, -22.5),
    new THREE.Vector3(-13.8, 4.2, -19.2),
    new THREE.Vector3(-17.4, 2.4, -14.8),
    new THREE.Vector3(-18.6, 1.2, -9.5),
    new THREE.Vector3(-17.2, 0.5, -4.5),
  ]);

  const vertebraCount = 32;
  const vertGeo = new THREE.CylinderGeometry(0.56, 0.68, 0.64, 7);
  vertGeo.rotateX(Math.PI / 2);
  const spikeGeo = new THREE.ConeGeometry(0.2, 1.45, 5);

  for (let i = 0; i < vertebraCount; i++) {
    const t = i / (vertebraCount - 1);
    const pos = spineCurve.getPointAt(t);
    const tangent = spineCurve.getTangentAt(t);
    const scaleFactor = 1.18 - t * 0.68;

    const vert = new THREE.Group();
    vert.position.copy(pos);
    vert.lookAt(pos.clone().add(tangent));
    vert.scale.setScalar(scaleFactor);

    const body = new THREE.Mesh(vertGeo, boneMat);
    body.castShadow = true;
    vert.add(body);

    const dorsal = new THREE.Mesh(spikeGeo, boneMat);
    dorsal.position.set(0, 0.96, 0);
    dorsal.rotation.x = -0.38;
    vert.add(dorsal);

    // Transverse rib processes along thorax
    if (i >= 5 && i <= 19) {
      const ribScale = Math.sin(((i - 4) / 16) * Math.PI) * 1.45 + 0.55;
      for (const side of [-1, 1]) {
        const ribGeo = createHornTube(
          [
            new THREE.Vector3(0, 0.1, 0),
            new THREE.Vector3(side * 2.3 * ribScale, 0.65, 0.15),
            new THREE.Vector3(side * 3.8 * ribScale, -1.5, 0.45),
            new THREE.Vector3(side * 3.0 * ribScale, -3.9, 0.65),
          ],
          0.22,
          0.06,
          10,
          6,
        );
        const rib = new THREE.Mesh(ribGeo, boneMat);
        rib.castShadow = true;
        vert.add(rib);
      }
    }

    skeleton.add(vert);
  }

  // Massive Clawed Forelimbs gripping the North Amphitheater steps (Image 3)
  const forelimbConfigs: Array<{
    shoulder: THREE.Vector3;
    elbow: THREE.Vector3;
    wrist: THREE.Vector3;
    palmDir: THREE.Vector3;
  }> = [
    {
      // Right foreground claw reaching toward arena
      shoulder: new THREE.Vector3(4.8, 5.2, -20.5),
      elbow: new THREE.Vector3(7.4, 4.4, -18.5),
      wrist: new THREE.Vector3(6.8, 2.2, -16.6),
      palmDir: new THREE.Vector3(-0.35, -0.35, 1.0),
    },
    {
      // Left forelimb bracing against north-west steps
      shoulder: new THREE.Vector3(-2.6, 4.8, -21.0),
      elbow: new THREE.Vector3(-5.2, 4.0, -18.8),
      wrist: new THREE.Vector3(-4.2, 2.0, -16.8),
      palmDir: new THREE.Vector3(0.25, -0.35, 1.0),
    },
  ];

  for (const limb of forelimbConfigs) {
    const humerusGeo = createHornTube([limb.shoulder, limb.elbow], 0.48, 0.34, 8, 7);
    const radiusGeo = createHornTube([limb.elbow, limb.wrist], 0.36, 0.28, 8, 7);
    skeleton.add(new THREE.Mesh(humerusGeo, boneMat));
    skeleton.add(new THREE.Mesh(radiusGeo, boneMat));

    // Scapula shoulder blade
    const scapula = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.38), boneMat);
    scapula.position.copy(limb.shoulder).add(new THREE.Vector3(0, 0.9, -0.4));
    scapula.rotation.set(-0.4, 0.2, 0.3);
    skeleton.add(scapula);

    // 4 Hooked Clawed Talons per forepaw
    for (let t = -1.5; t <= 1.5; t += 1) {
      const knuckle = limb.wrist.clone().add(new THREE.Vector3(t * 0.48, 0.08, 0.25));
      const mid = knuckle.clone().add(new THREE.Vector3(t * 0.55, -0.25, 0.85));
      const tip = mid.clone().add(new THREE.Vector3(t * 0.25, -0.62, 0.52));
      const talonGeo = createHornTube([limb.wrist, knuckle, mid, tip], 0.16, 0.02, 8, 6);
      const talon = new THREE.Mesh(talonGeo, boneMat);
      talon.castShadow = true;
      skeleton.add(talon);
    }
  }

  // Enormous 5-Finger Skeletal Dragon Wings arched across the North Cavern Wall
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * 4.2 - 0.8, 7.6, -22.8);
    const elbow = new THREE.Vector3(side * 10.2 - 0.8, 11.2, -24.2);
    const wrist = new THREE.Vector3(side * 14.8 - 0.8, 13.4, -22.0);

    const armGeo = createHornTube([shoulder, elbow, wrist], 0.44, 0.28, 12, 7);
    const armMesh = new THREE.Mesh(armGeo, boneMat);
    armMesh.castShadow = true;
    skeleton.add(armMesh);

    // Thumb claw spur at wing wrist
    const thumbTip = wrist.clone().add(new THREE.Vector3(side * 0.8, 1.4, 1.2));
    skeleton.add(new THREE.Mesh(createHornTube([wrist, thumbTip], 0.18, 0.03, 6, 5), boneMat));

    const wingTips = [
      new THREE.Vector3(side * 22.8 - 0.8, 14.8, -19.2),
      new THREE.Vector3(side * 21.8 - 0.8, 10.8, -20.0),
      new THREE.Vector3(side * 18.8 - 0.8, 7.0, -20.8),
      new THREE.Vector3(side * 15.2 - 0.8, 4.2, -21.5),
      new THREE.Vector3(side * 11.8 - 0.8, 2.8, -22.2),
    ];

    for (const tip of wingTips) {
      const mid = wrist.clone().lerp(tip, 0.48);
      mid.y += 1.35;
      const sparGeo = createHornTube([wrist, mid, tip], 0.19, 0.035, 10, 6);
      const sparMesh = new THREE.Mesh(sparGeo, boneMat);
      sparMesh.castShadow = true;
      skeleton.add(sparMesh);
    }
  }

  return skeleton;
}

/**
 * Colossal Dragon Skull Throne embedded in the West Gold Hoard Alcove (Image 1).
 */
export function createHoardSkullThrone(
  boneMat: THREE.Material,
  stoneMat: THREE.Material,
  cavityMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const skull = createDragonSkullGroup(boneMat, cavityMat, {
    scale: 2.55,
    jawOpenRad: 0.72,
    hornSpread: 1.35,
  });
  skull.position.set(0, 3.3, 0);
  skull.rotation.y = Math.PI / 2;
  group.add(skull);

  // Carved basalt throne seated neatly inside the split lower jaw cavity
  const throne = new THREE.Group();
  throne.position.set(0.95, 0.35, 0);

  const seatBase = new THREE.Mesh(makeStoneBox(2.1, 1.1, 2.1, 3.4), stoneMat);
  seatBase.position.y = 0.55;
  seatBase.castShadow = true;
  seatBase.receiveShadow = true;
  throne.add(seatBase);

  const backRest = new THREE.Mesh(makeStoneBox(0.45, 2.7, 1.75, 3.4), stoneMat);
  backRest.position.set(-0.78, 1.9, 0);
  backRest.castShadow = true;
  throne.add(backRest);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(makeStoneBox(1.38, 0.52, 0.34, 3.0), stoneMat);
    arm.position.set(-0.08, 1.38, side * 0.84);
    throne.add(arm);
  }

  group.add(throne);
  return group;
}

/**
 * Anatomical fallen warrior skull for dungeon scatter (Image 1 & Image 4).
 */
export function createWarriorSkull(boneMat: THREE.Material, cavityMat: THREE.Material): THREE.Group {
  const skull = new THREE.Group();

  const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(0.175, 1), boneMat);
  cranium.scale.set(0.9, 1.0, 1.14);
  cranium.position.set(0, 0.145, -0.02);
  cranium.castShadow = true;
  skull.add(cranium);

  const face = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 1), boneMat);
  face.scale.set(0.92, 0.85, 0.98);
  face.position.set(0, 0.09, 0.085);
  skull.add(face);

  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.075, 6), boneMat);
    brow.rotation.z = Math.PI / 2 - side * 0.16;
    brow.position.set(side * 0.052, 0.152, 0.148);
    skull.add(brow);

    const orbit = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), cavityMat);
    orbit.scale.set(1.0, 0.9, 0.6);
    orbit.position.set(side * 0.048, 0.118, 0.165);
    skull.add(orbit);
  }

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.048, 4), cavityMat);
  nose.position.set(0, 0.082, 0.178);
  skull.add(nose);

  const jawGeo = createHornTube(
    [
      new THREE.Vector3(-0.075, 0.04, 0.04),
      new THREE.Vector3(-0.055, 0.015, 0.13),
      new THREE.Vector3(0, 0.01, 0.16),
      new THREE.Vector3(0.055, 0.015, 0.13),
      new THREE.Vector3(0.075, 0.04, 0.04),
    ],
    0.026,
    0.026,
    8,
    5,
  );
  skull.add(new THREE.Mesh(jawGeo, boneMat));

  return skull;
}

/**
 * Medium horned Drake / Wyvern trophy skull for cliff shrines and arena ruins.
 */
export function createDrakeTrophySkull(boneMat: THREE.Material, cavityMat: THREE.Material): THREE.Group {
  return createDragonSkullGroup(boneMat, cavityMat, {
    scale: 0.42,
    jawOpenRad: 0.32,
    hornSpread: 1.05,
  });
}

/**
 * Fallen skeletal warrior cluster (skull, partial ribcage, and long femur bones).
 */
export function createSkeletonRemains(boneMat: THREE.Material, cavityMat: THREE.Material): THREE.Group {
  const cluster = new THREE.Group();

  const skull = createWarriorSkull(boneMat, cavityMat);
  skull.position.set(0.35, 0.04, 0.15);
  skull.rotation.set(0.25, 0.65, -0.3);
  cluster.add(skull);

  // Fallen spine + partial ribs
  for (let i = 0; i < 4; i++) {
    const ribGeo = createHornTube(
      [
        new THREE.Vector3(-0.2 - i * 0.14, 0.04, 0),
        new THREE.Vector3(-0.2 - i * 0.14, 0.16, 0.18),
        new THREE.Vector3(-0.2 - i * 0.14, 0.02, 0.32),
      ],
      0.022,
      0.014,
      5,
      4,
    );
    cluster.add(new THREE.Mesh(ribGeo, boneMat));
  }

  // Scattered long bones (femurs / tibia)
  const boneGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.62, 6);
  const femurA = new THREE.Mesh(boneGeo, boneMat);
  femurA.position.set(-0.45, 0.03, -0.2);
  femurA.rotation.set(Math.PI / 2, 0.1, 0.55);
  cluster.add(femurA);

  const femurB = new THREE.Mesh(boneGeo, boneMat);
  femurB.position.set(0.1, 0.03, -0.35);
  femurB.rotation.set(Math.PI / 2, 0, -0.8);
  cluster.add(femurB);

  return cluster;
}

/**
 * Wrought-iron wall torch sconce with animated flame tongues and glowing ember core.
 */
export function createWallTorch(
  ironMat: THREE.Material,
  emberMat: THREE.Material,
  flameMat: THREE.Material,
): THREE.Group {
  const torch = new THREE.Group();

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.18), ironMat);
  plate.position.set(0, 0, -0.08);
  torch.add(plate);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.65, 8), ironMat);
  shaft.rotation.x = 0.48;
  shaft.position.set(0, 0.15, 0.14);
  torch.add(shaft);

  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.24, 8, 1, true), ironMat);
  basket.position.set(0, 0.42, 0.28);
  torch.add(basket);

  const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), emberMat);
  coal.position.set(0, 0.44, 0.28);
  torch.add(coal);

  const flameGeo = new THREE.PlaneGeometry(0.42, 0.76);
  const f1 = new THREE.Mesh(flameGeo, flameMat);
  f1.position.set(0, 0.74, 0.28);
  torch.add(f1);

  const f2 = new THREE.Mesh(flameGeo, flameMat);
  f2.position.set(0, 0.74, 0.28);
  f2.rotation.y = Math.PI / 2;
  torch.add(f2);

  return torch;
}

/**
 * Suspended wrought-iron fire brazier hanging on chains (Images 1 & 3).
 */
export function createHangingBrazier(
  ironMat: THREE.Material,
  emberMat: THREE.Material,
  flameMat: THREE.Material,
  chainHeight: number,
): THREE.Group {
  const brazier = new THREE.Group();

  const bowlPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.65, 0.15),
    new THREE.Vector2(1.05, 0.55),
    new THREE.Vector2(1.18, 0.75),
    new THREE.Vector2(0.98, 0.78),
    new THREE.Vector2(0.82, 0.48),
    new THREE.Vector2(0.0, 0.35),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlPts, 14);
  const bowl = new THREE.Mesh(bowlGeo, ironMat);
  bowl.castShadow = true;
  brazier.add(bowl);

  const coal = new THREE.Mesh(new THREE.SphereGeometry(0.76, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), emberMat);
  coal.position.y = 0.42;
  coal.scale.set(1, 0.45, 1);
  brazier.add(coal);

  const chainTopY = 2.4;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const start = new THREE.Vector3(Math.cos(a) * 1.08, 0.72, Math.sin(a) * 1.08);
    const end = new THREE.Vector3(0, chainTopY, 0);
    const rodLen = start.distanceTo(end);
    const chainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, rodLen, 6), ironMat);
    chainRod.position.copy(start).lerp(end, 0.5);
    chainRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    brazier.add(chainRod);
  }

  const mainChain = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, chainHeight, 6), ironMat);
  mainChain.position.y = chainTopY + chainHeight / 2;
  brazier.add(mainChain);

  const flameGeo = new THREE.PlaneGeometry(1.5, 2.1);
  const f1 = new THREE.Mesh(flameGeo, flameMat);
  f1.position.y = 1.45;
  brazier.add(f1);

  const f2 = new THREE.Mesh(flameGeo, flameMat);
  f2.position.y = 1.45;
  f2.rotation.y = Math.PI / 2;
  brazier.add(f2);

  return brazier;
}

/**
 * Suspended wrought-iron dungeon prisoner cage (Images 1 & 4).
 */
export function createHangingCage(ironMat: THREE.Material, chainHeight: number): THREE.Group {
  const cage = new THREE.Group();

  const ringGeo = new THREE.TorusGeometry(0.65, 0.055, 6, 14);
  ringGeo.rotateX(Math.PI / 2);

  const bottomRing = new THREE.Mesh(ringGeo, ironMat);
  bottomRing.position.y = 0;
  cage.add(bottomRing);

  const midRing = new THREE.Mesh(ringGeo, ironMat);
  midRing.position.y = 0.85;
  cage.add(midRing);

  const topRing = new THREE.Mesh(ringGeo, ironMat);
  topRing.position.y = 1.65;
  cage.add(topRing);

  const floorPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.07, 12), ironMat);
  cage.add(floorPlate);

  const barGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.68, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bar = new THREE.Mesh(barGeo, ironMat);
    bar.position.set(Math.cos(a) * 0.62, 0.84, Math.sin(a) * 0.62);
    bar.castShadow = true;
    cage.add(bar);
  }

  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, chainHeight, 6), ironMat);
  hook.position.y = 1.65 + chainHeight / 2;
  cage.add(hook);

  return cage;
}

/**
 * Faceted Obsidian Crystal Spire bound in iron collars (Image 3 Crucible perimeter).
 */
export function createObsidianSpire(
  obsidianMat: THREE.Material,
  ironMat: THREE.Material,
  emberMat: THREE.Material,
  height = 8.5,
): THREE.Group {
  const spire = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.65, 1.1, 7), ironMat);
  base.position.y = 0.55;
  base.receiveShadow = true;
  spire.add(base);

  const mainCrystal = new THREE.Mesh(new THREE.ConeGeometry(1.05, height, 6), obsidianMat);
  mainCrystal.position.y = height / 2 + 0.6;
  mainCrystal.castShadow = true;
  mainCrystal.receiveShadow = true;
  spire.add(mainCrystal);

  const shardA = new THREE.Mesh(new THREE.ConeGeometry(0.55, height * 0.55, 5), obsidianMat);
  shardA.position.set(0.68, height * 0.28 + 0.4, 0.42);
  shardA.rotation.z = -0.14;
  spire.add(shardA);

  const shardB = new THREE.Mesh(new THREE.ConeGeometry(0.48, height * 0.45, 5), obsidianMat);
  shardB.position.set(-0.62, height * 0.22 + 0.4, -0.35);
  shardB.rotation.z = 0.16;
  spire.add(shardB);

  for (const bandY of [1.8, 3.2]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.0, 0.22, 8), ironMat);
    band.position.y = bandY;
    spire.add(band);
  }

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.08, 6, 12), emberMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 1.08;
  spire.add(glowRing);

  return spire;
}

/**
 * Grand Runic Triumphal Archway with beveled stone voussoirs & glowing draconic glyphs (Image 2).
 */
export function createRunicArchway(stoneMat: THREE.Material, runeMat: THREE.Material): THREE.Group {
  const arch = new THREE.Group();

  const pierGeo = makeStoneBox(1.85, 6.8, 2.2, 3.8);
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(0, 3.4, side * 3.1);
    pier.castShadow = true;
    pier.receiveShadow = true;
    arch.add(pier);

    const runePanel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.2), runeMat);
    runePanel.position.set(-1.02, 3.2, side * 3.1);
    runePanel.rotation.y = -Math.PI / 2;
    arch.add(runePanel);

    const runePanelBack = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.2), runeMat);
    runePanelBack.position.set(1.02, 3.2, side * 3.1);
    runePanelBack.rotation.y = Math.PI / 2;
    arch.add(runePanelBack);
  }

  const archShape = new THREE.Shape();
  archShape.moveTo(-4.2, 0);
  archShape.lineTo(-4.2, 3.2);
  archShape.lineTo(4.2, 3.2);
  archShape.lineTo(4.2, 0);
  archShape.lineTo(2.4, 0);
  archShape.absarc(0, 0, 2.4, 0, Math.PI, false);
  archShape.lineTo(-4.2, 0);

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 2.1,
    bevelEnabled: true,
    bevelSize: 0.1,
    bevelThickness: 0.1,
    bevelSegments: 2,
  });
  archGeo.center();
  const archUv = archGeo.attributes.uv;
  for (let i = 0; i < archUv.count; i++) {
    archUv.setXY(i, archUv.getX(i) / 3.8, archUv.getY(i) / 3.8);
  }
  archUv.needsUpdate = true;
  archGeo.rotateY(Math.PI / 2);

  const crown = new THREE.Mesh(archGeo, stoneMat);
  crown.position.set(0, 7.3, 0);
  crown.castShadow = true;
  crown.receiveShadow = true;
  arch.add(crown);

  const cornice = new THREE.Mesh(makeStoneBox(2.7, 0.75, 9.4, 3.8), stoneMat);
  cornice.position.set(0, 9.28, 0);
  cornice.castShadow = true;
  arch.add(cornice);

  const keystoneRune = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), runeMat);
  keystoneRune.position.set(-1.24, 8.15, 0);
  keystoneRune.rotation.y = -Math.PI / 2;
  arch.add(keystoneRune);

  return arch;
}

/**
 * Banded Gold-Filled Treasure Chest (Image 1).
 */
export function createTreasureChest(
  woodMat: THREE.Material,
  ironMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const chest = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.68, 0.85), woodMat);
  body.position.y = 0.34;
  body.castShadow = true;
  body.receiveShadow = true;
  chest.add(body);

  for (const sx of [-0.52, 0.52]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.89), ironMat);
    strap.position.set(sx, 0.36, 0);
    chest.add(strap);
  }

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.36, 10, 1, false, 0, Math.PI), woodMat);
  lid.rotation.z = Math.PI / 2;
  lid.rotation.x = -0.75;
  lid.position.set(0, 0.72, -0.35);
  chest.add(lid);

  const goldPile = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), goldMat);
  goldPile.scale.set(1.15, 0.5, 0.7);
  goldPile.position.set(0, 0.68, 0.05);
  chest.add(goldPile);

  return chest;
}

/**
 * Leaning Warrior Shield & Broadsword Vignette (Image 1 foreground).
 */
export function createShieldAndSword(ironMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const vignette = new THREE.Group();

  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.08, 6), woodMat);
  shield.rotation.x = Math.PI / 2 - 0.25;
  shield.position.set(0, 0.55, 0);
  shield.castShadow = true;
  vignette.add(shield);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 6, 6), ironMat);
  rim.rotation.x = -0.25;
  rim.position.set(0, 0.55, 0.04);
  vignette.add(rim);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.025), ironMat);
  blade.position.set(0.55, 0.72, -0.05);
  blade.rotation.z = 0.22;
  blade.rotation.x = -0.15;
  blade.castShadow = true;
  vignette.add(blade);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.06), ironMat);
  guard.position.set(0.42, 1.25, -0.12);
  guard.rotation.z = 0.22;
  vignette.add(guard);

  return vignette;
}

/**
 * Fractured Ruined Arena Column (Image 2 combat island).
 */
export function createRuinedColumn(stoneMat: THREE.Material, height = 3.2): THREE.Group {
  const col = new THREE.Group();

  const plinth = new THREE.Mesh(makeStoneBox(1.7, 0.5, 1.7, 3.4), stoneMat);
  plinth.position.y = 0.25;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  col.add(plinth);

  const shaftGeo = normalizeCylinderUvs(new THREE.CylinderGeometry(0.66, 0.72, height, 12), 0.7, height, 3.6);
  const shaft = new THREE.Mesh(shaftGeo, stoneMat);
  shaft.position.y = height / 2 + 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  col.add(shaft);

  const brokenCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), stoneMat);
  brokenCap.scale.set(1, 0.45, 1);
  brokenCap.position.y = height + 0.45;
  brokenCap.rotation.set(0.35, 0.7, 0.2);
  col.add(brokenCap);

  return col;
}
