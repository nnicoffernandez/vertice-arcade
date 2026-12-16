import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  getRacing3DTrackById,
  getSample3DAtProgress,
  type Racing3DTrackDefinition,
} from '../../shared/racing3d/tracks.ts';
import type {
  Racing3DCarSnapshot,
  Racing3DFrameState,
  Racing3DGraphicsQuality,
  Racing3DMatchPhase,
  Racing3DTrackId,
} from '../../shared/racing3d/types.ts';
import {
  buildRealisticCarMesh,
  getDriftTierMaterial,
  type CarVisualHandles,
} from './carBuilder.ts';
import {
  isRacing3DPerfHudEnabled,
  Racing3DPerfMonitor,
  type Racing3DPerfSnapshot,
} from './perfMonitor.ts';
import {
  SnapshotInterpolator3D,
  type InterpolatedCarPose,
} from './snapshotInterpolator.ts';
import { computeSplitScreenGrid } from './splitScreenLayout.ts';
import { buildTrackScene3D, type BuiltTrackSceneHandles } from './trackBuilder.ts';

interface CarRenderState {
  playerId: string;
  setupSignature: string;
  handles: CarVisualHandles;
  // Estado interpolado en escena
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  wheelSpin: number;
  suspOffset: number;
  driftSlipAngle: number;
  // Cámara 3ra persona propia
  camera: THREE.PerspectiveCamera;
  camPos: THREE.Vector3;
  camTarget: THREE.Vector3;
  camInit: boolean;
  camFov: number;
  particleTimer: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class Racing3DRenderer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly overviewCamera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly isSoftwareGl: boolean;

  private trackId: Racing3DTrackId;
  private trackDef: Racing3DTrackDefinition;
  private quality: Racing3DGraphicsQuality;
  private trackHandles: BuiltTrackSceneHandles | null = null;

  private readonly cars = new Map<string, CarRenderState>();
  private orderedPlayerIds: string[] = [];

  private readonly perfMonitor = new Racing3DPerfMonitor(isRacing3DPerfHudEnabled());
  private readonly interpolator = new SnapshotInterpolator3D(40, (mode) =>
    this.perfMonitor.recordInterpolationMode(mode),
  );
  private readonly poseScratch: InterpolatedCarPose = {
    snap: null as unknown as Racing3DCarSnapshot,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    steerAngle: 0,
    wheelSpin: 0,
    suspOffset: 0,
    driftSlipAngle: 0,
    speed: 0,
  };
  private readonly desiredCamPosScratch = new THREE.Vector3();
  private readonly desiredCamTargetScratch = new THREE.Vector3();
  private shadersDirty = true;

  private phase: Racing3DMatchPhase = 'GARAGE';
  private rafId: number | null = null;
  private lastRafMs = performance.now();
  private disposed = false;
  private contextLost = false;
  private frameCounter = 0;
  private lastShadowSize = 1024;
  private lastShadowCx = 1e9;
  private lastShadowCz = 1e9;

  // Pool instanciado único de humo/chispas/polvo (160 partículas totales = 1 draw call)
  private readonly maxParticles = 160;
  private readonly particles: ParticleSlot[] = [];
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleDummy = new THREE.Object3D();
  private particleCursor = 0;

  private width = 1280;
  private height = 720;
  private resizeObserver: ResizeObserver | null = null;
  private fpsAvg = 60;

  constructor(options: {
    container: HTMLElement;
    trackId: Racing3DTrackId;
    quality: Racing3DGraphicsQuality;
  }) {
    this.container = options.container;
    this.trackId = options.trackId;
    this.quality = options.quality;
    this.trackDef = getRacing3DTrackById(options.trackId);

    this.renderer = new THREE.WebGLRenderer({
      antialias: options.quality !== 'bajo',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;

    // Detectar renderizador por software (SwiftShader / llvmpipe) sin penalizar drivers hardware Mesa en Linux
    let softwareGl = false;
    try {
      const gl = this.renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuName = debugInfo
        ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));
      softwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
    } catch {
      softwareGl = false;
    }
    this.isSoftwareGl = softwareGl;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();

    // Entorno PBR sutil para reflejos reales en carrocerías y vidrios
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d1, 1.85);
    this.sunLight.position.set(140, 210, 110);
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 650;
    const d = 260;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.overviewCamera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 1100);

    // Pool instanciado de partículas
    const pGeo = new THREE.SphereGeometry(0.36, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particles.push({
        active: false,
        x: 0,
        y: -500,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        size: 0,
        color: white.clone(),
      });
      this.particleDummy.position.set(0, -500, 0);
      this.particleDummy.scale.setScalar(0.001);
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, white);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    this.rebuildTrackScene();
    this.applyQualityAndSize();

    this.resizeObserver = new ResizeObserver(() => {
      this.applyQualityAndSize();
    });
    this.resizeObserver.observe(this.container);

    this.startLoop();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.applyQualityAndSize();
  };

  setTrackAndQuality(trackId: Racing3DTrackId, quality: Racing3DGraphicsQuality): void {
    const trackChanged = trackId !== this.trackId;
    const qualityChanged = quality !== this.quality;
    if (!trackChanged && !qualityChanged) return;

    this.trackId = trackId;
    this.quality = quality;
    this.trackDef = getRacing3DTrackById(trackId);
    this.rebuildTrackScene();
    this.applyQualityAndSize();
  }

  setPhase(phase: Racing3DMatchPhase): void {
    this.phase = phase;
  }

  pushFrame(frame: Racing3DFrameState): void {
    const t0 = performance.now();
    this.interpolator.pushFrame(frame, t0);
    this.phase = frame.phase;
    this.syncCarsWithSnapshots(frame.cars);
    if (this.perfMonitor.enabled) {
      this.perfMonitor.recordPushFrame(performance.now() - t0, t0);
    }
  }

  getAverageFps(): number {
    return Math.round(this.fpsAvg);
  }

  getPerfSnapshot(): Racing3DPerfSnapshot {
    return this.perfMonitor.getSnapshot();
  }

  private precompileShaders(): void {
    if (!this.shadersDirty || this.disposed || this.contextLost) return;
    this.shadersDirty = false;
    if (this.isSoftwareGl) return;

    // Activar temporalmente llamas de turbo y brillos de derrape para precompilar todos los programas GPU
    const prevStates: Array<{ flame: boolean; glowL: boolean; glowR: boolean }> = [];
    let firstCarCam: THREE.PerspectiveCamera | null = null;
    for (const car of this.cars.values()) {
      if (!firstCarCam) firstCarCam = car.camera;
      prevStates.push({
        flame: car.handles.boostFlameGroup.visible,
        glowL: car.handles.driftGlowLeft.visible,
        glowR: car.handles.driftGlowRight.visible,
      });
      car.handles.boostFlameGroup.visible = true;
      car.handles.driftGlowLeft.visible = true;
      car.handles.driftGlowRight.visible = true;
    }

    try {
      const targetCam = firstCarCam ?? this.overviewCamera;
      this.renderer.compile(this.scene, targetCam);
      if (firstCarCam) {
        this.renderer.compile(this.scene, this.overviewCamera);
      }
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    } catch {
      // Ignorar si el contexto WebGL aún está inicializando
    }

    let i = 0;
    for (const car of this.cars.values()) {
      const s = prevStates[i++];
      if (s) {
        car.handles.boostFlameGroup.visible = s.flame;
        car.handles.driftGlowLeft.visible = s.glowL;
        car.handles.driftGlowRight.visible = s.glowR;
      }
    }
  }

  private rebuildTrackScene(): void {
    if (this.trackHandles) {
      this.scene.remove(this.trackHandles.group);
      this.trackHandles.dispose();
      this.trackHandles = null;
    }

    const pal = this.trackDef.palette;
    this.scene.background = new THREE.Color(pal.skyHorizonHex);
    this.scene.fog = new THREE.FogExp2(pal.fogHex, pal.fogDensity);

    this.hemiLight.color.set(pal.ambientSkyHex);
    this.hemiLight.groundColor.set(pal.ambientGroundHex);
    this.hemiLight.intensity = pal.isNight ? 0.85 : 1.05;

    this.sunLight.color.set(pal.sunColorHex);
    this.sunLight.intensity = pal.sunIntensity;

    this.trackHandles = buildTrackScene3D(this.trackDef, this.quality);
    this.scene.add(this.trackHandles.group);
    this.shadersDirty = true;
  }

  private applyQualityAndSize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width || this.container.clientWidth || 1280));
    this.height = Math.max(200, Math.floor(rect.height || this.container.clientHeight || 720));

    const playerCount = Math.max(1, this.orderedPlayerIds.length);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    let targetPixelRatio = 1;
    if (this.isSoftwareGl) {
      targetPixelRatio = 0.75;
    } else if (this.quality === 'alto') {
      targetPixelRatio =
        playerCount >= 5 ? Math.min(dpr, 1.0) : playerCount >= 3 ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
    } else if (this.quality === 'medio') {
      targetPixelRatio = playerCount >= 3 ? 1.0 : Math.min(dpr, 1.25);
    } else {
      targetPixelRatio = 0.85;
    }

    const allowShadows =
      !this.isSoftwareGl &&
      this.quality !== 'bajo' &&
      (this.quality === 'alto' || playerCount <= 4);

    this.renderer.shadowMap.enabled = allowShadows;
    this.sunLight.castShadow = allowShadows;

    const desiredShadowSize = playerCount > 2 ? 768 : 1024;
    if (desiredShadowSize !== this.lastShadowSize) {
      this.lastShadowSize = desiredShadowSize;
      this.sunLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.lastShadowCx = 1e9;
    this.lastShadowCz = 1e9;

    this.perfMonitor.setRendererContextInfo({
      softwareGl: this.isSoftwareGl,
      pixelRatio: targetPixelRatio,
      playerCount,
    });

    this.renderer.setPixelRatio(targetPixelRatio);
    this.renderer.setSize(this.width, this.height, false);
  }

  private syncCarsWithSnapshots(snapshots: Racing3DCarSnapshot[]): void {
    const activeIds = new Set<string>();
    const prevOrderKey = this.orderedPlayerIds.join(',');
    const nextOrder: string[] = [];
    let anyCarRebuilt = false;

    const useLitePbr =
      this.isSoftwareGl || this.quality === 'bajo' || snapshots.length > 4;

    snapshots.forEach((snap, idx) => {
      activeIds.add(snap.playerId);
      nextOrder.push(snap.playerId);

      const sig = `${snap.vehicleId}|${snap.colorId}|${snap.finishId}|${snap.rimStyleId}|${snap.rimColorId}|${snap.caliperColorId}|${snap.spoilerId}|${snap.decalId}|${snap.windowTintId}|${idx}|${useLitePbr ? 'L' : 'F'}`;
      const existing = this.cars.get(snap.playerId);

      if (!existing || existing.setupSignature !== sig) {
        anyCarRebuilt = true;
        if (existing) {
          this.scene.remove(existing.handles.root);
          existing.handles.dispose();
        }
        const handles = buildRealisticCarMesh({
          vehicleId: snap.vehicleId,
          colorId: snap.colorId,
          finishId: snap.finishId,
          rimStyleId: snap.rimStyleId,
          rimColorId: snap.rimColorId,
          caliperColorId: snap.caliperColorId,
          spoilerId: snap.spoilerId,
          decalId: snap.decalId,
          windowTintId: snap.windowTintId,
          raceNumber: idx + 1,
          castShadow: !this.isSoftwareGl && this.quality !== 'bajo',
          litePbr: useLitePbr,
        });
        this.scene.add(handles.root);

        const camera = existing?.camera ?? new THREE.PerspectiveCamera(64, 16 / 9, 0.35, 950);
        const state: CarRenderState = {
          playerId: snap.playerId,
          setupSignature: sig,
          handles,
          x: snap.x,
          y: snap.y,
          z: snap.z,
          yaw: snap.yaw,
          pitch: snap.pitch,
          roll: snap.roll,
          steerAngle: snap.steerAngle,
          wheelSpin: snap.wheelSpin,
          suspOffset: snap.suspOffset,
          driftSlipAngle: snap.driftSlipAngle,
          camera,
          camPos: existing?.camPos ?? new THREE.Vector3(snap.x, snap.y + 4, snap.z - 8),
          camTarget: existing?.camTarget ?? new THREE.Vector3(snap.x, snap.y + 1.2, snap.z),
          camInit: false,
          camFov: 64,
          particleTimer: 0,
        };
        this.cars.set(snap.playerId, state);
      }
    });

    for (const [playerId, car] of this.cars.entries()) {
      if (!activeIds.has(playerId)) {
        this.scene.remove(car.handles.root);
        car.handles.dispose();
        this.cars.delete(playerId);
      }
    }

    this.orderedPlayerIds = nextOrder;
    if (nextOrder.join(',') !== prevOrderKey) {
      this.applyQualityAndSize();
    }
    if (anyCarRebuilt) {
      this.shadersDirty = true;
    }
  }

  private startLoop(): void {
    const rawGl = this.renderer.getContext();
    const gl2 =
      this.isSoftwareGl &&
      typeof WebGL2RenderingContext !== 'undefined' &&
      rawGl instanceof WebGL2RenderingContext
        ? rawGl
        : null;

    const scheduleNextAfterSoftwareFence = (onReady: FrameRequestCallback) => {
      if (!gl2) {
        this.rafId = requestAnimationFrame(onReady);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        this.rafId = requestAnimationFrame(onReady);
        return;
      }
      gl2.flush();
      const poll = () => {
        if (this.disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          this.rafId = requestAnimationFrame(poll);
        } else {
          gl2.deleteSync(sync);
          this.rafId = requestAnimationFrame(onReady);
        }
      };
      this.rafId = requestAnimationFrame(poll);
    };

    const tick = (rafTimestampMs: number) => {
      if (this.disposed) return;
      // Unificar base temporal con performance.now() utilizado en pushFrame()
      const nowMs = performance.now();
      const frameIntervalMs = Math.max(0.1, nowMs - this.lastRafMs);
      const dt = Math.min(0.05, Math.max(0.001, frameIntervalMs / 1000));
      this.lastRafMs = nowMs;

      const instantFps = 1000 / frameIntervalMs;
      this.fpsAvg = this.fpsAvg * 0.92 + instantFps * 0.08;
      this.frameCounter += 1;

      if (!this.contextLost) {
        if (this.shadersDirty && this.cars.size > 0) {
          this.precompileShaders();
        }
        const tUpdate0 = performance.now();
        this.updateScene(nowMs, dt);
        const tUpdate1 = performance.now();
        this.renderScene(nowMs || rafTimestampMs);
        const tRender1 = performance.now();

        if (this.perfMonitor.enabled) {
          this.perfMonitor.recordFrame({
            frameIntervalMs,
            updateMs: tUpdate1 - tUpdate0,
            renderMs: tRender1 - tUpdate1,
            drawCalls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
            programs: this.renderer.info.programs?.length ?? 0,
          });
          if (this.frameCounter % 15 === 0 && typeof window !== 'undefined') {
            (window as unknown as { __RACING3D_PERF__?: Racing3DPerfSnapshot }).__RACING3D_PERF__ =
              this.perfMonitor.getSnapshot();
          }
        }
      }

      if (gl2) {
        scheduleNextAfterSoftwareFence(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateScene(nowMs: number, dt: number): void {
    // Animar almohadillas turbo, cascadas y agua
    if (this.trackHandles) {
      if (this.trackHandles.boostMeshes.length > 0) {
        const mat = this.trackHandles.boostMeshes[0].material as THREE.MeshBasicMaterial;
        if (mat.map) {
          mat.map.offset.y = (mat.map.offset.y - dt * 1.9) % 1;
        }
      }
      for (const cTex of this.trackHandles.cascadeTextures) {
        cTex.offset.y = (cTex.offset.y + dt * 0.85) % 1;
      }
      if (this.trackHandles.waterMesh) {
        this.trackHandles.waterMesh.position.y =
          this.trackDef.palette.waterLevelY + Math.sin(nowMs * 0.0016) * 0.14;
      }
    }

    const latestFrame = this.interpolator.getLatestFrame();
    if (latestFrame) {
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      let activeCount = 0;

      for (const playerId of this.orderedPlayerIds) {
        const renderCar = this.cars.get(playerId);
        if (!renderCar) continue;
        if (!this.interpolator.evaluateCarInto(playerId, nowMs, this.poseScratch)) continue;

        const pose = this.poseScratch;
        const snap = pose.snap;

        renderCar.x = pose.x;
        renderCar.y = pose.y;
        renderCar.z = pose.z;
        renderCar.yaw = pose.yaw;
        renderCar.pitch = pose.pitch;
        renderCar.roll = pose.roll;
        renderCar.steerAngle = pose.steerAngle;
        renderCar.wheelSpin = pose.wheelSpin;
        renderCar.suspOffset = pose.suspOffset;
        renderCar.driftSlipAngle = pose.driftSlipAngle;

        sumX += pose.x;
        sumY += pose.y;
        sumZ += pose.z;
        activeCount += 1;

        const h = renderCar.handles;
        h.root.position.set(renderCar.x, renderCar.y, renderCar.z);
        h.root.rotation.set(
          renderCar.pitch,
          renderCar.yaw + renderCar.driftSlipAngle * 0.48,
          renderCar.roll,
        );
        h.chassisTiltGroup.position.y = renderCar.suspOffset;
        h.frontLeftPivot.rotation.y = renderCar.steerAngle;
        h.frontRightPivot.rotation.y = renderCar.steerAngle;
        for (const wheel of h.wheels) {
          wheel.rotation.x = renderCar.wheelSpin;
        }

        // Luces de freno traseras
        h.brakeLightMat.emissiveIntensity = snap.braking ? 3.2 : snap.reversing ? 1.8 : 0.45;

        // Llamas de Turbo
        const boostOn = snap.turboActive || snap.boostMs > 0;
        h.boostFlameGroup.visible = boostOn;
        if (boostOn) {
          const flicker = 0.85 + Math.sin(nowMs * 0.06 + renderCar.x) * 0.25;
          h.boostFlameGroup.scale.set(1, 1, snap.turboActive ? 1.25 * flicker : 0.9 * flicker);
        }

        // Chispas / brillo de nivel de derrape mediante materiales precompilados compartidos
        const showDriftGlow = snap.drifting && snap.driftTier > 0;
        h.driftGlowLeft.visible = showDriftGlow;
        h.driftGlowRight.visible = showDriftGlow;
        if (showDriftGlow) {
          const tier = snap.driftTier >= 3 ? 3 : snap.driftTier === 2 ? 2 : 1;
          const tierMat = getDriftTierMaterial(tier);
          if (h.driftGlowLeft.material !== tierMat) {
            h.driftGlowLeft.material = tierMat;
            h.driftGlowRight.material = tierMat;
          }
          const pulse = 0.8 + Math.sin(nowMs * 0.04) * 0.35;
          h.driftGlowLeft.scale.setScalar(pulse);
          h.driftGlowRight.scale.setScalar(pulse);
        }

        // Emitir partículas de humo/polvo/turbo
        renderCar.particleTimer += dt;
        const emitInterval = this.quality === 'bajo' ? 0.14 : 0.065;
        if (renderCar.particleTimer >= emitInterval && (snap.drifting || snap.offRoad || boostOn)) {
          renderCar.particleTimer = 0;
          const fx = Math.sin(renderCar.yaw);
          const fz = Math.cos(renderCar.yaw);
          const rx = -Math.cos(renderCar.yaw);
          const rz = Math.sin(renderCar.yaw);

          if (snap.drifting || snap.offRoad) {
            for (const side of [-0.95, 0.95]) {
              this.spawnParticle(
                renderCar.x - fx * 1.8 + rx * side,
                renderCar.y + 0.25,
                renderCar.z - fz * 1.8 + rz * side,
                (Math.random() - 0.5) * 2.2,
                1.2 + Math.random() * 1.4,
                (Math.random() - 0.5) * 2.2,
                snap.offRoad ? 0xd6b57c : 0xe2e8f0,
                snap.drifting ? 0.9 : 0.72,
                0.42,
              );
            }
          }
          if (boostOn) {
            this.spawnParticle(
              renderCar.x - fx * 2.4,
              renderCar.y + 0.42,
              renderCar.z - fz * 2.4,
              -fx * 5,
              0.8,
              -fz * 5,
              snap.turboActive ? 0x38bdf8 : 0xf59e0b,
              0.68,
              0.24,
            );
          }
        }

        // Actualizar cámara tercera persona del vehículo
        this.updateChaseCamera(renderCar, pose, dt, nowMs);
      }

      // Actualizar frustum de sombra solo cuando el pelotón se desplaza > 2.5m (evita trabajo redundante)
      if (this.sunLight.castShadow && activeCount > 0) {
        const cx = sumX / activeCount;
        const cy = sumY / activeCount;
        const cz = sumZ / activeCount;
        const movedSq = (cx - this.lastShadowCx) ** 2 + (cz - this.lastShadowCz) ** 2;
        const frameStride = activeCount > 4 || this.quality === 'medio' ? 2 : 1;
        if (this.lastShadowCx > 1e8 || (movedSq > 6.25 && this.frameCounter % frameStride === 0)) {
          this.lastShadowCx = cx;
          this.lastShadowCz = cz;
          this.sunLight.position.set(cx + 140, cy + 210, cz + 110);
          this.sunLight.target.position.set(cx, cy, cz);
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
    }

    this.updateParticles(dt);
  }

  private updateChaseCamera(
    renderCar: CarRenderState,
    pose: InterpolatedCarPose,
    dt: number,
    nowMs: number,
  ): void {
    const snap = pose.snap;
    const isPodium = this.phase === 'PODIUM';
    const fx = Math.sin(renderCar.yaw);
    const fz = Math.cos(renderCar.yaw);

    if (isPodium) {
      const orbitAngle = renderCar.yaw + Math.PI * 0.8 + nowMs * 0.00035;
      const dist = 7.6;
      this.desiredCamPosScratch.set(
        renderCar.x + Math.sin(orbitAngle) * dist,
        renderCar.y + 2.4,
        renderCar.z + Math.cos(orbitAngle) * dist,
      );
      this.desiredCamTargetScratch.set(renderCar.x, renderCar.y + 0.9, renderCar.z);
      renderCar.camPos.lerp(this.desiredCamPosScratch, Math.min(1, dt * 6));
      renderCar.camTarget.lerp(this.desiredCamTargetScratch, Math.min(1, dt * 8));
      renderCar.camera.position.copy(renderCar.camPos);
      renderCar.camera.lookAt(renderCar.camTarget);
      return;
    }

    const boostOn = snap.turboActive || snap.boostMs > 0;
    const speedRatio = Math.min(1.2, pose.speed / 65);
    const camDistance = 7.4 + speedRatio * 1.15 + (boostOn ? 0.65 : 0);
    const camHeight = 3.05 + speedRatio * 0.35;

    const desiredX = renderCar.x - fx * camDistance;
    const desiredY = Math.max(renderCar.y + 1.45, renderCar.y + camHeight - Math.sin(renderCar.pitch) * 1.6);
    const desiredZ = renderCar.z - fz * camDistance;

    const lookAhead = 9.5 + speedRatio * 5.0;
    const desiredTargetX = renderCar.x + fx * lookAhead;
    const desiredTargetY = renderCar.y + 1.25 + Math.sin(renderCar.pitch) * 2.0;
    const desiredTargetZ = renderCar.z + fz * lookAhead;

    if (!renderCar.camInit) {
      renderCar.camPos.set(desiredX, desiredY, desiredZ);
      renderCar.camTarget.set(desiredTargetX, desiredTargetY, desiredTargetZ);
      renderCar.camInit = true;
    } else {
      const posBlend = 1 - Math.exp(-11.5 * dt);
      const targetBlend = 1 - Math.exp(-15.0 * dt);
      this.desiredCamPosScratch.set(desiredX, desiredY, desiredZ);
      this.desiredCamTargetScratch.set(desiredTargetX, desiredTargetY, desiredTargetZ);
      renderCar.camPos.lerp(this.desiredCamPosScratch, posBlend);
      renderCar.camTarget.lerp(this.desiredCamTargetScratch, targetBlend);
    }

    // FOV dinámico sensible a velocidad y turbo
    const targetFov = 62 + speedRatio * 10 + (boostOn ? 8 : 0);
    renderCar.camFov = lerp(renderCar.camFov, targetFov, Math.min(1, dt * 7));
    if (Math.abs(renderCar.camera.fov - renderCar.camFov) > 0.14) {
      renderCar.camera.fov = renderCar.camFov;
      renderCar.camera.updateProjectionMatrix();
    }

    renderCar.camera.position.copy(renderCar.camPos);
    renderCar.camera.lookAt(renderCar.camTarget);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    size: number,
    maxAge: number,
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.size = size;
    slot.color.setHex(colorHex);
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.particleDummy.position.set(0, -500, 0);
        this.particleDummy.scale.setScalar(0.001);
        this.particleDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const lifeRatio = 1 - p.age / p.maxAge;
      this.particleDummy.position.set(p.x, p.y, p.z);
      this.particleDummy.scale.setScalar(p.size * (0.4 + lifeRatio * 0.9));
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private renderScene(nowMs: number): void {
    const w = this.width;
    const h = this.height;
    this.renderer.info.reset();

    if (this.phase === 'TRACK_INTRO' || this.orderedPlayerIds.length === 0) {
      // Toma panorámica aérea recorriendo el arco de salida y la grilla
      const startSample = getSample3DAtProgress(this.trackDef.samples, 0.985);
      const t = nowMs * 0.00075;
      const radius = 38;
      this.overviewCamera.aspect = w / h;
      this.overviewCamera.updateProjectionMatrix();
      this.overviewCamera.position.set(
        startSample.x + Math.sin(t) * radius,
        startSample.y + 18 + Math.sin(t * 1.4) * 3,
        startSample.z + Math.cos(t) * radius,
      );
      this.overviewCamera.lookAt(startSample.x, startSample.y + 2, startSample.z);

      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.render(this.scene, this.overviewCamera);
      return;
    }

    const grid = computeSplitScreenGrid(this.orderedPlayerIds.length);
    this.renderer.setScissorTest(true);

    // Limpiar fondo completo para casilleros auxiliares (3, 5, 7 jugadores)
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.setScissor(0, 0, w, h);
    this.renderer.clear();

    for (const slot of grid.slots) {
      if (slot.playerIndex === null) continue;
      const playerId = this.orderedPlayerIds[slot.playerIndex];
      const car = this.cars.get(playerId);
      if (!car) continue;

      const vx = Math.floor(slot.leftNorm * w);
      const vw = Math.ceil(slot.widthNorm * w);
      const vh = Math.ceil(slot.heightNorm * h);
      // WebGL usa origen abajo-izquierda, CSS usa arriba-izquierda
      const vy = Math.floor((1 - slot.topNorm - slot.heightNorm) * h);

      const aspect = Math.max(0.4, vw / Math.max(1, vh));
      if (Math.abs(car.camera.aspect - aspect) > 0.01) {
        car.camera.aspect = aspect;
        car.camera.updateProjectionMatrix();
      }

      this.renderer.setViewport(vx, vy, vw, vh);
      this.renderer.setScissor(vx, vy, vw, vh);
      this.renderer.render(this.scene, car.camera);
    }

    this.renderer.setScissorTest(false);
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);

    for (const car of this.cars.values()) {
      this.scene.remove(car.handles.root);
      car.handles.dispose();
    }
    this.cars.clear();

    if (this.trackHandles) {
      this.scene.remove(this.trackHandles.group);
      this.trackHandles.dispose();
      this.trackHandles = null;
    }

    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
