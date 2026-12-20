import * as THREE from 'three';

export interface MagmaMaterialOptions {
  flowSpeedX?: number;
  flowSpeedY?: number;
  uvScale?: number;
  emissiveBoost?: number;
}

/**
 * Custom GLSL animated molten magma shader:
 * Simulates dark cooled basaltic crust plates cracking apart over incandescent molten rivers.
 */
export function createMagmaMaterial(options: MagmaMaterialOptions = {}): THREE.ShaderMaterial {
  const { flowSpeedX = 0.03, flowSpeedY = 0.05, uvScale = 6.0, emissiveBoost = 1.65 } = options;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlowSpeed: { value: new THREE.Vector2(flowSpeedX, flowSpeedY) },
      uUvScale: { value: uvScale },
      uEmissiveBoost: { value: emissiveBoost },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec2 uFlowSpeed;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave = sin(pos.x * 0.45 + uTime * 1.4) * cos(pos.z * 0.45 + uTime * 1.1) * 0.08;
        pos.y += wave;
        vec4 world = modelMatrix * vec4(pos, 1.0);
        vWorldPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec2 uFlowSpeed;
      uniform float uUvScale;
      uniform float uEmissiveBoost;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv * uUvScale + uFlowSpeed * uTime;
        vec2 warp = vec2(
          fbm(uv + vec2(0.0, uTime * 0.08)),
          fbm(uv + vec2(5.2, 1.3 - uTime * 0.06))
        );
        float n = fbm(uv + warp * 1.6);

        // Ridge fissures where molten core breaks through cooled crust
        float fissure = 1.0 - abs(n * 2.0 - 1.0);
        float heat = pow(clamp(fissure, 0.0, 1.0), 2.4);
        float core = smoothstep(0.55, 0.96, heat);

        vec3 crustColor = vec3(0.06, 0.025, 0.02);
        vec3 redMagma = vec3(0.85, 0.14, 0.02);
        vec3 orangeMagma = vec3(1.0, 0.48, 0.06);
        vec3 whiteCore = vec3(1.0, 0.92, 0.62);

        vec3 col = mix(crustColor, redMagma, smoothstep(0.18, 0.48, heat));
        col = mix(col, orangeMagma, smoothstep(0.45, 0.78, heat));
        col = mix(col, whiteCore, core);

        gl_FragColor = vec4(col * uEmissiveBoost, 1.0);
      }
    `,
  });
}

/**
 * Volumetric sunbeam / cavern skylight god-ray cone shader.
 */
export function createGodRayMaterial(colorHex = 0xdbe9ff, baseOpacity = 0.15): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: baseOpacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;

      void main() {
        float edgeFade = pow(abs(dot(vNormalView, vViewDir)), 1.9);
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(vUv.x * 24.0 + uTime * 0.45);
        float alpha = edgeFade * verticalFade * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Animated roaring torch & brazier flame shader.
 */
export function createFlameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uTime * 7.5 + pos.y * 4.0 + position.x * 2.0) * 0.08 * vUv.y;
        pos.x += sway;
        pos.z += cos(uTime * 6.2 + pos.y * 3.5) * 0.06 * vUv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float xDist = abs(vUv.x - 0.5) * 2.0;
        float n = noise(vec2(vUv.x * 5.0, vUv.y * 4.0 - uTime * 5.5));
        float shape = (1.0 - vUv.y) * 1.15 - xDist * (0.9 + n * 0.45);
        float alpha = smoothstep(0.05, 0.48, shape) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        if (alpha < 0.02) discard;

        vec3 hot = vec3(1.0, 0.94, 0.65);
        vec3 mid = vec3(1.0, 0.48, 0.08);
        vec3 tip = vec3(0.8, 0.14, 0.02);

        vec3 col = mix(hot, mid, smoothstep(0.15, 0.6, vUv.y));
        col = mix(col, tip, smoothstep(0.55, 0.95, vUv.y));
        gl_FragColor = vec4(col * 1.8, alpha * 0.92);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * GPU-animated ember & sunlit dust mote particle system (zero per-frame CPU loop updates).
 */
export function createEmberParticleSystem(
  count: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
  colorHex: number,
  size: number,
  riseSpeed: number,
  glowTexture: THREE.Texture,
): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
    positions[i * 3 + 1] = bounds.minY + Math.random() * (bounds.maxY - bounds.minY);
    positions[i * 3 + 2] = bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ);
    seeds[i * 3] = Math.random();
    seeds[i * 3 + 1] = 0.5 + Math.random() * 0.9;
    seeds[i * 3 + 2] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const heightSpan = bounds.maxY - bounds.minY;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMinY: { value: bounds.minY },
      uHeightSpan: { value: heightSpan },
      uRiseSpeed: { value: riseSpeed },
      uSize: { value: size },
      uColor: { value: new THREE.Color(colorHex) },
      uMap: { value: glowTexture },
    },
    vertexShader: `
      attribute vec3 aSeed;
      varying float vAlpha;
      uniform float uTime;
      uniform float uMinY;
      uniform float uHeightSpan;
      uniform float uRiseSpeed;
      uniform float uSize;

      void main() {
        vec3 pos = position;
        float progress = fract((pos.y - uMinY + uTime * uRiseSpeed * aSeed.y) / uHeightSpan);
        pos.y = uMinY + progress * uHeightSpan;
        pos.x += sin(uTime * 1.4 + aSeed.z + progress * 6.0) * 0.55;
        pos.z += cos(uTime * 1.2 + aSeed.z + progress * 5.0) * 0.55;

        vAlpha = sin(progress * 3.14159265);
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uSize * (220.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      uniform vec3 uColor;
      uniform sampler2D uMap;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(uColor * tex.rgb * 1.6, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return { points, material };
}

export interface WorldPbrOptions {
  grainScale?: number;
  grainContrast?: number;
  lavaGlowStrength?: number;
  lavaGlowHeight?: number;
  wetFloorShading?: boolean;
}

/**
 * Injects world-space 3D procedural rock/bone micro-variation, soot weathering,
 * and volcanic magma underglow directly into Three.js MeshStandardMaterial via onBeforeCompile.
 */
export function enhanceMaterialWithWorldPbr<T extends THREE.MeshStandardMaterial>(
  material: T,
  options: WorldPbrOptions = {},
): T {
  const {
    grainScale = 0.65,
    grainContrast = 0.28,
    lavaGlowStrength = 0.35,
    lavaGlowHeight = 1.6,
    wetFloorShading = false,
  } = options;

  const cacheKey = `world-pbr-${grainScale}-${grainContrast}-${lavaGlowStrength}-${lavaGlowHeight}-${wetFloorShading ? 1 : 0}`;
  material.customProgramCacheKey = () => cacheKey;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrainScale = { value: grainScale };
    shader.uniforms.uGrainContrast = { value: grainContrast };
    shader.uniforms.uLavaGlowStrength = { value: lavaGlowStrength };
    shader.uniforms.uLavaGlowHeight = { value: lavaGlowHeight };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLairWorldPos;
        varying vec3 vLairWorldNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vLairWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vLairWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLairWorldPos;
        varying vec3 vLairWorldNormal;
        uniform float uGrainScale;
        uniform float uGrainContrast;
        uniform float uLavaGlowStrength;
        uniform float uLavaGlowHeight;

        float lairHash3(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float lairNoise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(lairHash3(i + vec3(0,0,0)), lairHash3(i + vec3(1,0,0)), f.x),
              mix(lairHash3(i + vec3(0,1,0)), lairHash3(i + vec3(1,1,0)), f.x),
              f.y
            ),
            mix(
              mix(lairHash3(i + vec3(0,0,1)), lairHash3(i + vec3(1,0,1)), f.x),
              mix(lairHash3(i + vec3(0,1,1)), lairHash3(i + vec3(1,1,1)), f.x),
              f.y
            ),
            f.z
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float macroN = lairNoise3(vLairWorldPos * uGrainScale);
        float strataN = lairNoise3(vec3(vLairWorldPos.x * uGrainScale * 0.45, vLairWorldPos.y * uGrainScale * 1.9, vLairWorldPos.z * uGrainScale * 0.45));
        float microN = lairNoise3(vLairWorldPos * uGrainScale * 3.8 + 11.3);
        float combinedN = macroN * 0.45 + strataN * 0.30 + microN * 0.25;
        float shadeMod = 1.0 + (combinedN - 0.5) * uGrainContrast * 2.15;
        float highCeilingShadow = 1.0 - smoothstep(10.0, 22.0, vLairWorldPos.y) * 0.34;
        diffuseColor.rgb *= clamp(shadeMod, 0.56, 1.32) * highCeilingShadow;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${
          wetFloorShading
            ? `float puddleWave = lairNoise3(vec3(vLairWorldPos.x * 0.26, 0.0, vLairWorldPos.z * 0.22));
               if (puddleWave > 0.52) {
                 roughnessFactor = min(roughnessFactor, 0.065);
               }`
            : ''
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uLavaGlowStrength > 0.001) {
          float distFromLava = clamp(1.0 - (vLairWorldPos.y + 1.2) / max(0.5, uLavaGlowHeight), 0.0, 1.0);
          float downFacing = clamp(0.62 - vLairWorldNormal.y * 0.65, 0.0, 1.0);
          float outsideCorridor = smoothstep(23.0, 18.0, vLairWorldPos.z);
          float lavaBounce = pow(distFromLava, 1.85) * downFacing * outsideCorridor * uLavaGlowStrength;
          totalEmissiveRadiance += vec3(1.0, 0.26, 0.04) * lavaBounce;
        }`,
      );
  };

  return material;
}

