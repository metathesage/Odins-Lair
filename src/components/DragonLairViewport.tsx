import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildDragonLair, BuiltDragonLair } from '../lair/buildDragonLair';
import { LairAudioEngine } from '../lair/audioEngine';
import { findPrimaryGamepad, sampleGamepadInput } from '../lair/gamepadInput';
import {
  ChamberId,
  EYE_HEIGHT,
  LORE_HOTSPOTS,
  LoreHotspot,
  detectChamberAtPosition,
  getChamberById,
  resolvePlayerMovement,
  sampleWalkableGround,
} from '../lair/worldConfig';

export type ExplorationMode = 'orbit' | 'walk';

export interface RenderTelemetry {
  fps: number;
  drawCalls: number;
  triangles: number;
  isSoftwareGl: boolean;
}

export interface DragonLairViewportProps {
  entered: boolean;
  activeChamber: ChamberId;
  explorationMode: ExplorationMode;
  exposure: number;
  bloomEnabled: boolean;
  torchIntensity: number;
  fogDensity: number;
  walkSpeed: number;
  selectedHotspot: LoreHotspot | null;
  vistaRequestNonce: number;
  onEnterLair: () => void;
  onChamberDetected: (chamberId: ChamberId) => void;
  onHotspotSelect: (hotspot: LoreHotspot | null) => void;
  onStepVista: (direction: -1 | 1) => void;
  onToggleMode: () => void;
  onToggleAudio: () => void;
  onToggleHud: () => void;
  onControllerChange: (connected: boolean, name: string) => void;
  onTelemetryUpdate: (stats: RenderTelemetry) => void;
  audioEngine: LairAudioEngine;
}

// Pre-allocated math helpers outside the render loop (zero GC)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _orbitOffset = new THREE.Vector3();
const _spherical = new THREE.Spherical();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

function checkIsSoftwareRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function readSafeGamepad(): Gamepad | null {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const list = navigator.getGamepads();
    return findPrimaryGamepad(list) as Gamepad | null;
  } catch {
    return null;
  }
}

export function DragonLairViewport(props: DragonLairViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState<{ ready: boolean; percent: number; stage: string }>({
    ready: false,
    percent: 4,
    stage: 'Initializing WebGL2 Sanctum',
  });

  // Store latest React props inside refs so WebGL mounts exactly once
  const propsRef = useRef(props);
  propsRef.current = props;

  // Mutable transition & locomotion state synced via refs
  const transitionRef = useRef({
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  });

  const walkStateRef = useRef({
    x: 0,
    y: 0,
    z: 41.0,
    yaw: 0,
    pitch: -0.04,
    bobPhase: 0,
    lastStepHalf: 0,
    draggingLook: false,
    lastPointerX: 0,
    lastPointerY: 0,
  });

  const lastVistaNonceRef = useRef<number>(props.vistaRequestNonce);
  const lastModeRef = useRef<ExplorationMode>(props.explorationMode);
  const lastHotspotIdRef = useRef<string | null>(null);

  // Trigger camera transition when user clicks a Chamber Vista tab
  useEffect(() => {
    if (props.vistaRequestNonce !== lastVistaNonceRef.current) {
      lastVistaNonceRef.current = props.vistaRequestNonce;
      const vista = getChamberById(props.activeChamber);

      if (props.explorationMode === 'walk' && props.activeChamber !== 'overview') {
        const g = sampleWalkableGround(vista.spawnPos.x, vista.spawnPos.z);
        walkStateRef.current.x = vista.spawnPos.x;
        walkStateRef.current.z = vista.spawnPos.z;
        walkStateRef.current.y = g.y;
        walkStateRef.current.yaw = vista.spawnYaw;
        walkStateRef.current.pitch = -0.04;
        transitionRef.current.active = false;
      } else {
        transitionRef.current.targetPos.set(vista.cameraPos.x, vista.cameraPos.y, vista.cameraPos.z);
        transitionRef.current.targetLook.set(vista.lookAt.x, vista.lookAt.y, vista.lookAt.z);
        transitionRef.current.active = true;
      }
    }
  }, [props.vistaRequestNonce, props.activeChamber, props.explorationMode]);

  // Sync player spawn when switching between Orbit and Walk modes
  useEffect(() => {
    if (props.explorationMode !== lastModeRef.current) {
      lastModeRef.current = props.explorationMode;
      const vista = getChamberById(props.activeChamber === 'overview' ? 'crucible' : props.activeChamber);
      if (props.explorationMode === 'walk') {
        const g = sampleWalkableGround(vista.spawnPos.x, vista.spawnPos.z);
        walkStateRef.current.x = vista.spawnPos.x;
        walkStateRef.current.z = vista.spawnPos.z;
        walkStateRef.current.y = g.y;
        walkStateRef.current.yaw = vista.spawnYaw;
        walkStateRef.current.pitch = -0.04;
        transitionRef.current.active = false;
      } else {
        transitionRef.current.targetPos.set(vista.cameraPos.x, vista.cameraPos.y, vista.cameraPos.z);
        transitionRef.current.targetLook.set(vista.lookAt.x, vista.lookAt.y, vista.lookAt.z);
        transitionRef.current.active = true;
      }
    }
  }, [props.explorationMode, props.activeChamber]);

  // Glide to Lore Hotspot when clicked
  useEffect(() => {
    const id = props.selectedHotspot?.id ?? null;
    if (id && id !== lastHotspotIdRef.current && props.selectedHotspot) {
      lastHotspotIdRef.current = id;
      const h = props.selectedHotspot;
      transitionRef.current.targetPos.set(h.cameraPos.x, h.cameraPos.y, h.cameraPos.z);
      transitionRef.current.targetLook.set(h.lookAt.x, h.lookAt.y, h.lookAt.z);
      transitionRef.current.active = true;
    } else if (!id) {
      lastHotspotIdRef.current = null;
    }
  }, [props.selectedHotspot]);

  // Mount WebGLRenderer & Three.js Scene ONCE (async progressive initialization)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let composer: EffectComposer | null = null;
    let envTex: THREE.Texture | null = null;
    let lair: BuiltDragonLair | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const keys: Record<string, boolean> = {};
    const prevGamepadButtons: boolean[] = [];
    let reportedControllerName = '';
    let reportedControllerConnected = false;

    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        transitionRef.current.active = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const syncControllerConnection = () => {
      const gp = readSafeGamepad();
      const connected = Boolean(gp);
      const name = gp ? sampleGamepadInput(gp, []).controllerName : '';
      if (connected !== reportedControllerConnected || name !== reportedControllerName) {
        reportedControllerConnected = connected;
        reportedControllerName = name;
        propsRef.current.onControllerChange(connected, name);
      }
    };

    window.addEventListener('gamepadconnected', syncControllerConnection);
    window.addEventListener('gamepaddisconnected', syncControllerConnection);

    let cleanupDomListeners: (() => void) | null = null;

    async function initializeSanctum() {
      try {
        const width = Math.max(2, container!.clientWidth || window.innerWidth || 1280);
        const height = Math.max(2, container!.clientHeight || window.innerHeight || 720);

        // Create single WebGLRenderer (with low-overhead fallback if MSAA fails)
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance',
          });
        } catch {
          renderer = new THREE.WebGLRenderer({
            antialias: false,
            powerPreference: 'default',
          });
        }

        if (disposed) {
          renderer.dispose();
          return;
        }

        const activeRenderer = renderer;
        const isSoftwareGl = checkIsSoftwareRenderer(activeRenderer);

        activeRenderer.setSize(width, height);
        activeRenderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        activeRenderer.outputColorSpace = THREE.SRGBColorSpace;
        activeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        activeRenderer.toneMappingExposure = propsRef.current.exposure;
        activeRenderer.shadowMap.enabled = !isSoftwareGl;
        activeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
        activeRenderer.domElement.style.display = 'block';
        activeRenderer.domElement.style.width = '100%';
        activeRenderer.domElement.style.height = '100%';
        container!.appendChild(activeRenderer.domElement);

        const handleContextLost = (e: Event) => {
          e.preventDefault();
          setContextLost(true);
        };
        const handleContextRestored = () => {
          setContextLost(false);
        };
        activeRenderer.domElement.addEventListener('webglcontextlost', handleContextLost);
        activeRenderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

        const initialVista = getChamberById(propsRef.current.activeChamber);
        const camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 220);
        camera.position.set(initialVista.cameraPos.x, initialVista.cameraPos.y, initialVista.cameraPos.z);

        // Asynchronously build textures & 4-wing scene while keeping UI responsive
        lair = await buildDragonLair(
          activeRenderer,
          isSoftwareGl,
          (percent, stage) => {
            if (!disposed) {
              setLoadProgress({ ready: false, percent, stage });
            }
          },
          () => disposed,
        );

        if (disposed) {
          lair.dispose();
          return;
        }

        const { scene, animatedUniforms, flickerLights, hotspotMeshes, triangleCountEstimate } = lair;

        // Optional Studio IBL Environment Map for metallic gold, obsidian, and wet puddles
        try {
          const pmremGenerator = new THREE.PMREMGenerator(activeRenderer);
          envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
          scene.environment = envTex;
          pmremGenerator.dispose();
        } catch {
          // Scene degrades gracefully to directional + point lights if PMREM fails
        }

        // Orbit Controls
        controls = new OrbitControls(camera, activeRenderer.domElement);
        controls.target.set(initialVista.lookAt.x, initialVista.lookAt.y, initialVista.lookAt.z);
        controls.enableDamping = !isSoftwareGl;
        controls.dampingFactor = 0.06;
        controls.maxDistance = 88;
        controls.minDistance = 2.5;
        controls.maxPolarAngle = Math.PI * 0.85;
        controls.minPolarAngle = 0.08;
        controls.update();

        controls.addEventListener('start', () => {
          transitionRef.current.active = false;
        });

        // GPU Post-Processing (EffectComposer + UnrealBloomPass + OutputPass, skipped on software WebGL)
        let bloomPass: UnrealBloomPass | null = null;
        if (!isSoftwareGl) {
          try {
            composer = new EffectComposer(activeRenderer);
            composer.addPass(new RenderPass(scene, camera));
            bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.48, 0.42, 0.82);
            composer.addPass(bloomPass);
            composer.addPass(new OutputPass());
          } catch {
            composer?.dispose();
            composer = null;
            bloomPass = null;
          }
        }

        if (!isSoftwareGl) {
          try {
            activeRenderer.compile(scene, camera);
          } catch {
            // Shaders will compile lazily on first draw
          }
        }

        let downX = 0;
        let downY = 0;
        const onPointerDown = (e: PointerEvent) => {
          downX = e.clientX;
          downY = e.clientY;
          if (propsRef.current.explorationMode === 'walk') {
            walkStateRef.current.draggingLook = true;
            walkStateRef.current.lastPointerX = e.clientX;
            walkStateRef.current.lastPointerY = e.clientY;
          }
        };
        const onPointerMove = (e: PointerEvent) => {
          if (propsRef.current.explorationMode === 'walk' && walkStateRef.current.draggingLook) {
            const dx = e.clientX - walkStateRef.current.lastPointerX;
            const dy = e.clientY - walkStateRef.current.lastPointerY;
            walkStateRef.current.lastPointerX = e.clientX;
            walkStateRef.current.lastPointerY = e.clientY;
            walkStateRef.current.yaw -= dx * 0.0042;
            walkStateRef.current.pitch = THREE.MathUtils.clamp(walkStateRef.current.pitch - dy * 0.0035, -0.85, 0.92);
          }
        };
        const onPointerUp = (e: PointerEvent) => {
          walkStateRef.current.draggingLook = false;
          if (Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
            const rect = activeRenderer.domElement.getBoundingClientRect();
            _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            _raycaster.layers.set(1);
            _raycaster.setFromCamera(_pointerNdc, camera);
            const hits = _raycaster.intersectObjects(hotspotMeshes, false);
            if (hits.length > 0) {
              const spot = hits[0].object.userData.hotspot as LoreHotspot | undefined;
              if (spot) {
                propsRef.current.onHotspotSelect(spot);
              }
            }
          }
        };

        const onResize = () => {
          const w = Math.max(2, container!.clientWidth || window.innerWidth);
          const h = Math.max(2, container!.clientHeight || window.innerHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          activeRenderer.setSize(w, h);
          composer?.setSize(w, h);
          bloomPass?.resolution.set(w, h);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        activeRenderer.domElement.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('resize', onResize);

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(onResize);
          resizeObserver.observe(container!);
        }

        cleanupDomListeners = () => {
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          activeRenderer.domElement.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('resize', onResize);
          activeRenderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
          activeRenderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
          resizeObserver?.disconnect();
        };

        function afterDraw(cb: () => void) {
          const gl = activeRenderer.getContext() as WebGL2RenderingContext;
          const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
          gl.flush();
          if (!sync) {
            frameId = window.setTimeout(cb, 80);
            return;
          }
          const poll = () => {
            if (disposed) {
              gl.deleteSync(sync);
              return;
            }
            const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        }

        let lastNow = performance.now();
        let elapsed = 0;
        let lastChamberCheck = 0;
        let lastTelemetryTime = 0;
        let frameCounter = 0;
        let currentChamberReported: ChamberId = propsRef.current.activeChamber;

        const handleGamepadActions = () => {
          const rawGp = readSafeGamepad();
          const gp = sampleGamepadInput(rawGp, prevGamepadButtons);

          if (gp.connected !== reportedControllerConnected || gp.controllerName !== reportedControllerName) {
            reportedControllerConnected = gp.connected;
            reportedControllerName = gp.controllerName;
            propsRef.current.onControllerChange(gp.connected, gp.controllerName);
          }

          if (!gp.connected) return gp;

          const p = propsRef.current;

          if (gp.justPressed.confirm) {
            if (!p.entered) {
              p.onEnterLair();
            } else if (p.selectedHotspot) {
              p.onHotspotSelect(null);
            } else {
              const spot =
                LORE_HOTSPOTS.find((h) => h.chamberId === p.activeChamber) ?? LORE_HOTSPOTS[0];
              p.onHotspotSelect(spot);
            }
          }

          if (gp.justPressed.cancel && p.selectedHotspot) {
            p.onHotspotSelect(null);
          }

          if (gp.justPressed.toggleAudio) {
            p.onToggleAudio();
          }

          if (p.entered) {
            if (gp.justPressed.toggleMode) {
              p.onToggleMode();
            }
            if (gp.justPressed.prevVista) {
              p.onStepVista(-1);
            }
            if (gp.justPressed.nextVista) {
              p.onStepVista(1);
            }
            if (gp.justPressed.toggleHud) {
              p.onToggleHud();
            }
            if (gp.justPressed.prevHotspot || gp.justPressed.nextHotspot) {
              const currIdx = p.selectedHotspot
                ? LORE_HOTSPOTS.findIndex((h) => h.id === p.selectedHotspot!.id)
                : -1;
              const step = gp.justPressed.nextHotspot ? 1 : -1;
              const nextIdx = (currIdx + step + LORE_HOTSPOTS.length) % LORE_HOTSPOTS.length;
              p.onHotspotSelect(LORE_HOTSPOTS[nextIdx]);
            }
          }

          return gp;
        };

        function tick() {
          if (disposed || !controls) return;

          const now = performance.now();
          const rawDelta = (now - lastNow) / 1000;
          lastNow = now;
          const delta = Math.min(rawDelta, isSoftwareGl ? 0.16 : 0.08);
          elapsed += delta;
          frameCounter++;

          const p = propsRef.current;
          const gp = handleGamepadActions();

          // Sync graphics parameters dynamically
          activeRenderer.toneMappingExposure = p.exposure;
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.density = p.fogDensity;
          }
          if (bloomPass) {
            bloomPass.enabled = p.bloomEnabled;
          }

          // Advance GLSL shader uniforms (magma flow, flames, god rays, embers)
          for (let i = 0; i < animatedUniforms.length; i++) {
            animatedUniforms[i].uTime.value = elapsed;
          }

          // Subtle torch & magma flicker
          for (let i = 0; i < flickerLights.length; i++) {
            const fl = flickerLights[i];
            const flicker = 0.88 + 0.12 * Math.sin(elapsed * 7.2 + fl.phase) * Math.cos(elapsed * 4.3 + fl.phase * 1.7);
            fl.light.intensity = fl.baseIntensity * flicker * p.torchIntensity;
          }

          // Gentle rotation on Lore Hotspot crystals
          for (let i = 0; i < hotspotMeshes.length; i++) {
            hotspotMeshes[i].rotation.y = elapsed * 1.4 + i;
          }

          // Camera & Locomotion Update
          if (!p.entered) {
            // Gentle atmospheric drift down the Torchlit Portcullis Corridor on Entry Splash
            controls.enabled = false;
            const driftZ = 41.0 - Math.sin(elapsed * 0.25) * 1.5;
            camera.position.set(Math.sin(elapsed * 0.2) * 0.3, 1.82, driftZ);
            camera.lookAt(0, 2.0, 12.0);
          } else if (p.explorationMode === 'walk') {
            controls.enabled = false;
            const ws = walkStateRef.current;

            // Keyboard look turning (Q/E) + Right Analog Stick look
            if (keys['KeyQ']) ws.yaw += 1.6 * delta;
            if (keys['KeyE']) ws.yaw -= 1.6 * delta;
            if (gp.connected && (gp.lookX !== 0 || gp.lookY !== 0)) {
              ws.yaw -= gp.lookX * 2.15 * delta;
              ws.pitch = THREE.MathUtils.clamp(ws.pitch - gp.lookY * 1.45 * delta, -0.85, 0.92);
            }

            // Combined WASD / Arrows + Left Analog Stick movement
            let moveForward = gp.connected ? gp.moveY : 0;
            let moveRight = gp.connected ? gp.moveX : 0;
            if (keys['KeyW'] || keys['ArrowUp']) moveForward += 1;
            if (keys['KeyS'] || keys['ArrowDown']) moveForward -= 1;
            if (keys['KeyD'] || keys['ArrowRight']) moveRight += 1;
            if (keys['KeyA'] || keys['ArrowLeft']) moveRight -= 1;
            moveForward = THREE.MathUtils.clamp(moveForward, -1, 1);
            moveRight = THREE.MathUtils.clamp(moveRight, -1, 1);

            const sprinting = keys['ShiftLeft'] || keys['ShiftRight'] || gp.sprint;
            const speedMult = sprinting ? 1.75 : 1.0;
            const speed = p.walkSpeed * speedMult;

            if (Math.abs(moveForward) > 0.01 || Math.abs(moveRight) > 0.01) {
              _forward.set(-Math.sin(ws.yaw), 0, -Math.cos(ws.yaw)).normalize();
              _right.set(Math.cos(ws.yaw), 0, -Math.sin(ws.yaw)).normalize();
              _moveVec.set(0, 0, 0).addScaledVector(_forward, moveForward).addScaledVector(_right, moveRight);
              if (_moveVec.lengthSq() > 1) {
                _moveVec.normalize();
              }

              const res = resolvePlayerMovement(ws.x, ws.z, _moveVec.x * speed * delta, _moveVec.z * speed * delta);
              ws.x = res.x;
              ws.z = res.z;
              ws.y = THREE.MathUtils.damp(ws.y, res.y, 12, delta);

              if (res.moved) {
                ws.bobPhase += delta * (speedMult > 1 ? 11.5 : 8.2);
                const stepHalf = Math.floor(ws.bobPhase / Math.PI);
                if (stepHalf !== ws.lastStepHalf) {
                  ws.lastStepHalf = stepHalf;
                  p.audioEngine.triggerFootstep();
                }
              }
            }

            const bobOffset = Math.sin(ws.bobPhase) * 0.045;
            camera.position.set(ws.x, ws.y + EYE_HEIGHT + bobOffset, ws.z);

            const lookDist = 10;
            const lx = ws.x - Math.sin(ws.yaw) * Math.cos(ws.pitch) * lookDist;
            const ly = ws.y + EYE_HEIGHT + Math.sin(ws.pitch) * lookDist;
            const lz = ws.z - Math.cos(ws.yaw) * Math.cos(ws.pitch) * lookDist;
            camera.lookAt(lx, ly, lz);
          } else {
            // Orbit Exploration Mode
            controls.enabled = true;

            const hasGamepadCameraInput =
              gp.connected &&
              (gp.moveX !== 0 || gp.moveY !== 0 || gp.lookX !== 0 || gp.lookY !== 0 || gp.leftTrigger > 0.08 || gp.rightTrigger > 0.08);
            if (hasGamepadCameraInput) {
              transitionRef.current.active = false;
            }

            // Smoothly glide camera & target during Chamber Vista / Hotspot transitions
            if (transitionRef.current.active) {
              const tDelta = isSoftwareGl ? Math.max(delta, 0.14) : delta;
              const dampSpeed = isSoftwareGl ? 14.0 : 6.5;
              camera.position.x = THREE.MathUtils.damp(camera.position.x, transitionRef.current.targetPos.x, dampSpeed, tDelta);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, transitionRef.current.targetPos.y, dampSpeed, tDelta);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, transitionRef.current.targetPos.z, dampSpeed, tDelta);

              controls.target.x = THREE.MathUtils.damp(controls.target.x, transitionRef.current.targetLook.x, dampSpeed, tDelta);
              controls.target.y = THREE.MathUtils.damp(controls.target.y, transitionRef.current.targetLook.y, dampSpeed, tDelta);
              controls.target.z = THREE.MathUtils.damp(controls.target.z, transitionRef.current.targetLook.z, dampSpeed, tDelta);

              if (
                camera.position.distanceTo(transitionRef.current.targetPos) < 0.25 &&
                controls.target.distanceTo(transitionRef.current.targetLook) < 0.25
              ) {
                camera.position.copy(transitionRef.current.targetPos);
                controls.target.copy(transitionRef.current.targetLook);
                transitionRef.current.active = false;
                controls.update();
              }
            } else {
              // Keyboard + Left Stick Horizontal Pan
              const panSpeed = 13.0 * delta;
              let panFwd = gp.connected ? gp.moveY : 0;
              let panSide = gp.connected ? gp.moveX : 0;
              if (keys['KeyW'] || keys['ArrowUp']) panFwd += 1;
              if (keys['KeyS'] || keys['ArrowDown']) panFwd -= 1;
              if (keys['KeyD'] || keys['ArrowRight']) panSide += 1;
              if (keys['KeyA'] || keys['ArrowLeft']) panSide -= 1;
              panFwd = THREE.MathUtils.clamp(panFwd, -1, 1);
              panSide = THREE.MathUtils.clamp(panSide, -1, 1);

              if (Math.abs(panFwd) > 0.01 || Math.abs(panSide) > 0.01) {
                camera.getWorldDirection(_forward);
                _forward.y = 0;
                _forward.normalize();
                _right.set(-_forward.z, 0, _forward.x);
                _moveVec.set(0, 0, 0).addScaledVector(_forward, panFwd).addScaledVector(_right, panSide);
                if (_moveVec.lengthSq() > 1) {
                  _moveVec.normalize();
                }
                _moveVec.multiplyScalar(panSpeed);
                camera.position.add(_moveVec);
                controls.target.add(_moveVec);
              }

              // Right Stick Orbit + LT/RT Zoom
              if (
                gp.connected &&
                (gp.lookX !== 0 || gp.lookY !== 0 || gp.leftTrigger > 0.08 || gp.rightTrigger > 0.08)
              ) {
                _orbitOffset.copy(camera.position).sub(controls.target);
                _spherical.setFromVector3(_orbitOffset);
                _spherical.theta -= gp.lookX * 1.85 * delta;
                _spherical.phi = THREE.MathUtils.clamp(
                  _spherical.phi + gp.lookY * 1.35 * delta,
                  controls.minPolarAngle,
                  controls.maxPolarAngle,
                );
                const zoomDelta = (gp.leftTrigger - gp.rightTrigger) * 18.0 * delta;
                _spherical.radius = THREE.MathUtils.clamp(
                  _spherical.radius + zoomDelta,
                  controls.minDistance,
                  controls.maxDistance,
                );
                _orbitOffset.setFromSpherical(_spherical);
                camera.position.copy(controls.target).add(_orbitOffset);
              }

              controls.update();
            }

            if (transitionRef.current.active) {
              camera.lookAt(controls.target);
            }
          }

          // Throttled chamber location reporting (<= 4Hz, only on change)
          if (p.entered && elapsed - lastChamberCheck > 0.3 && p.activeChamber !== 'overview') {
            lastChamberCheck = elapsed;
            const refX = p.explorationMode === 'walk' ? walkStateRef.current.x : controls.target.x;
            const refZ = p.explorationMode === 'walk' ? walkStateRef.current.z : controls.target.z;
            const detected = detectChamberAtPosition(refX, refZ);
            if (detected !== currentChamberReported && !transitionRef.current.active) {
              currentChamberReported = detected;
              p.onChamberDetected(detected);
            }
          }

          // Render Frame (with fallback if composer fails mid-session)
          if (composer && p.bloomEnabled) {
            composer.render();
          } else {
            activeRenderer.render(scene, camera);
          }

          // Throttled Telemetry Update (1Hz)
          if (elapsed - lastTelemetryTime >= 1.0) {
            const dt = elapsed - lastTelemetryTime;
            const fps = Math.round(frameCounter / dt);
            frameCounter = 0;
            lastTelemetryTime = elapsed;
            p.onTelemetryUpdate({
              fps,
              drawCalls: activeRenderer.info.render.calls,
              triangles: triangleCountEstimate,
              isSoftwareGl,
            });
          }

          if (isSoftwareGl) {
            afterDraw(tick);
          } else {
            frameId = requestAnimationFrame(tick);
          }
        }

        // Draw first frame immediately and dismiss loading bar
        if (composer && propsRef.current.bloomEnabled) {
          composer.render();
        } else {
          activeRenderer.render(scene, camera);
        }

        setLoadProgress({ ready: true, percent: 100, stage: 'Sanctum Ready' });
        syncControllerConnection();

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      } catch (err) {
        if (!disposed) {
          const message = err instanceof Error ? err.message : 'Unable to initialize WebGL2 3D viewport.';
          setLoadError(message);
        }
      }
    }

    void initializeSanctum();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('gamepadconnected', syncControllerConnection);
      window.removeEventListener('gamepaddisconnected', syncControllerConnection);
      cleanupDomListeners?.();

      controls?.dispose();
      composer?.dispose();
      envTex?.dispose();
      lair?.dispose();
      renderer?.dispose();
      if (renderer && renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost || loadError) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#0c0a09] text-[#f3eee7] p-8 text-center">
        <h2 className="font-display text-2xl tracking-wide text-amber-400 mb-3">
          {contextLost ? 'WebGL Renderer Suspended' : '3D Sanctum Initialization Error'}
        </h2>
        <p className="text-sm text-stone-300 max-w-md mb-6">
          {loadError ??
            'The browser GPU context was interrupted or is unavailable on this device. Reload to reinitialize the 3D Sanctum.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm rounded-lg transition-colors cursor-pointer"
        >
          Reload Sanctum
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        ref={mountRef}
        data-testid="dragon-lair-canvas"
        className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Dragon Lair Viewport"
      />
      {!loadProgress.ready && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#080706]/96 px-6 text-center pointer-events-auto"
        >
          <p className="text-xs tracking-wider text-amber-400/90 font-medium mb-2">
            WebGL2 Real-Time Sanctum
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#f7f2ea] mb-5">
            Forging the Sanctum
          </h2>
          <div className="w-64 h-1.5 rounded-full bg-white/10 overflow-hidden mb-3">
            <div
              className="h-full bg-amber-500 transition-all duration-150 ease-out"
              style={{ width: `${loadProgress.percent}%` }}
            />
          </div>
          <p className="text-xs text-stone-400 font-mono-tabular">
            {loadProgress.stage} · {loadProgress.percent}%
          </p>
        </div>
      )}
    </>
  );
}
