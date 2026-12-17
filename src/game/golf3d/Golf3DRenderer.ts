import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GOLF_THEME_CATALOG, getGolfHoleById } from '../../shared/golf3d/courses.ts';
import {
  GOLF_BALL_RADIUS,
  estimateShotTrajectory,
  evaluateBarrierPose,
  evaluateMovingPlatformPose,
  evaluatePendulumPose,
  evaluatePusherPose,
  getEffectiveHoleWalls,
  getGolfForwardVec,
  type GolfEffectiveWall,
} from '../../shared/golf3d/physics.ts';
import type {
  Golf3DFrameState,
  GolfBallSnapshot,
  GolfDynamicObstacle,
  GolfHoleDefinition,
  GolfMatchPhase,
  GolfPlayerState,
  GolfSceneryProp,
} from '../../shared/golf3d/types.ts';
import { golfAudio } from './golfAudio.ts';

interface DynamicHandle {
  obs: GolfDynamicObstacle;
  root: THREE.Group;
  movingPart: THREE.Object3D;
}

interface BallVisual {
  playerId: string;
  mesh: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  ringMesh: THREE.Mesh;
  lastImpactSeq: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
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

function makeCheckerTexture(c1: string, c2: string, repeatX = 4, repeatY = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChevronTexture(bg: string, stripe: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = stripe;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (let y = 24; y <= 128; y += 52) {
      ctx.beginPath();
      ctx.moveTo(16, y + 26);
      ctx.lineTo(64, y);
      ctx.lineTo(112, y + 26);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#92400E';
    for (let y = 0; y < 128; y += 22) {
      ctx.fillRect(0, y, 128, 3);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 10; x < 128; x += 36) {
      ctx.fillRect(x, 0, 12, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSlopedDeckGeometry(width: number, length: number, yStart: number, yEnd: number, thickness: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const bStart = yStart - thickness;
  const bEnd = yEnd - thickness;

  // 8 vértices del prisma inclinado
  const corners = [
    [-hw, yStart, -hl], // 0: SW top
    [hw, yStart, -hl],  // 1: SE top
    [hw, yEnd, hl],     // 2: NE top
    [-hw, yEnd, hl],    // 3: NW top
    [-hw, bStart, -hl], // 4: SW bot
    [hw, bStart, -hl],  // 5: SE bot
    [hw, bEnd, hl],     // 6: NE bot
    [-hw, bEnd, hl],    // 7: NW bot
  ];

  const faces: [number, number, number, number][] = [
    [0, 3, 2, 1], // top
    [4, 5, 6, 7], // bottom
    [0, 1, 5, 4], // start (-Z)
    [3, 7, 6, 2], // end (+Z)
    [0, 4, 7, 3], // left (-X)
    [1, 2, 6, 5], // right (+X)
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  faces.forEach((quad, fIdx) => {
    const base = fIdx * 4;
    for (const vi of quad) {
      positions.push(...corners[vi]);
    }
    const uScale = fIdx < 2 ? 1 : 0.4;
    uvs.push(0, 0, 0, uScale, 1, uScale, 1, 0);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class Golf3DRenderer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly isSoftwareGl: boolean;

  private holeGroup = new THREE.Group();
  private holeDef: GolfHoleDefinition = getGolfHoleById('park-01');
  private effectiveWalls: GolfEffectiveWall[] = [];
  private dynamicHandles: DynamicHandle[] = [];
  private fanBlades: THREE.Object3D[] = [];
  private waterMeshes: THREE.Mesh[] = [];
  private flagPennant: THREE.Mesh | null = null;

  private readonly balls = new Map<string, BallVisual>();
  private readonly playerColors = new Map<string, string>();
  private readonly aimGroup = new THREE.Group();
  private readonly aimArrow: THREE.Mesh;
  private readonly trajectoryDots: THREE.InstancedMesh;
  private readonly dotDummy = new THREE.Object3D();

  private readonly maxParticles = 140;
  private readonly particles: ParticleSlot[] = [];
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleDummy = new THREE.Object3D();
  private particleCursor = 0;

  private disposableTextures: THREE.Texture[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];

  private phase: GolfMatchPhase = 'HOLE_INTRO';
  private activePlayerId: string | null = null;
  private showTrajectoryHint = true;
  private previewAimYaw = 0;
  private previewPower = 0.48;
  private cameraOverviewMode = false;

  private simTimeSec = 0;
  private targetSimTimeSec = 0;
  private lastSimRecvMs = performance.now();

  private camPos = new THREE.Vector3(0, 8, -14);
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camInitialized = false;

  private rafId: number | null = null;
  private lastRafMs = performance.now();
  private disposed = false;
  private contextLost = false;
  private resizeObserver: ResizeObserver | null = null;
  private onContextLostChanged?: (lost: boolean) => void;

  constructor(options: {
    container: HTMLElement;
    holeId: string;
    onContextLostChanged?: (lost: boolean) => void;
  }) {
    this.container = options.container;
    this.onContextLostChanged = options.onContextLostChanged;

    const width = Math.max(320, options.container.clientWidth || 1280);
    const height = Math.max(200, options.container.clientHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 220);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
    this.sunLight.position.set(16, 26, -14);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -20;
    this.sunLight.shadow.camera.right = 20;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    this.scene.add(this.holeGroup);

    // Indicador de puntería 3D
    const arrowGeo = new THREE.ConeGeometry(0.16, 0.55, 10);
    arrowGeo.rotateX(Math.PI / 2);
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    this.aimArrow = new THREE.Mesh(arrowGeo, arrowMat);
    this.aimGroup.add(this.aimArrow);
    this.aimGroup.visible = false;
    this.scene.add(this.aimGroup);

    // Puntos de trayectoria estimada (InstancedMesh)
    const dotGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
    });
    this.trajectoryDots = new THREE.InstancedMesh(dotGeo, dotMat, 28);
    this.trajectoryDots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trajectoryDots.count = 0;
    this.scene.add(this.trajectoryDots);

    // Partículas instanciadas
    const pGeo = new THREE.SphereGeometry(0.09, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      this.particleDummy.position.set(0, -100, 0);
      this.particleDummy.scale.setScalar(0);
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
    }
    this.scene.add(this.particleMesh);

    this.loadHole(options.holeId);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastRafMs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostChanged?.(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.onContextLostChanged?.(false);
  };

  setCameraOverviewMode(overview: boolean): void {
    this.cameraOverviewMode = overview;
  }

  loadHole(holeId: string): void {
    this.clearHoleScene();
    this.holeDef = getGolfHoleById(holeId);
    this.effectiveWalls = getEffectiveHoleWalls(this.holeDef);
    const theme = GOLF_THEME_CATALOG[this.holeDef.theme];

    this.scene.background = new THREE.Color(theme.skyBottomHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.013);
    this.hemiLight.color.set(theme.skyTopHex);
    this.hemiLight.groundColor.set(theme.groundHex);

    // Suelo base del mundo
    const floorGeo = new THREE.CircleGeometry(65, 40);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: theme.groundHex,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.46;
    floorMesh.receiveShadow = true;
    this.holeGroup.add(floorMesh);

    // Texturas procedurales por tipo de superficie
    const greenTex = makeCheckerTexture(theme.greenHex, this.shadeHex(theme.greenHex, -12), 4, 8);
    const iceTex = makeCheckerTexture('#7DD3FC', '#BAE6FD', 4, 6);
    const sandTex = makeCheckerTexture('#FDE047', '#FACC15', 3, 5);
    const roughTex = makeCheckerTexture('#14532D', '#166534', 4, 6);
    const woodTex = makeWoodTexture();
    const convTex = makeChevronTexture('#334155', '#F59E0B');
    const boostTex = makeChevronTexture('#1E1B4B', '#06B6D4');
    this.disposableTextures.push(greenTex, iceTex, sandTex, roughTex, woodTex, convTex, boostTex);

    const surfaceMats: Record<string, THREE.MeshStandardMaterial> = {
      green: new THREE.MeshStandardMaterial({ map: greenTex, roughness: 0.72, metalness: 0.05 }),
      ice: new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.14, metalness: 0.18 }),
      sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96, metalness: 0.0 }),
      rough: new THREE.MeshStandardMaterial({ map: roughTex, roughness: 0.94, metalness: 0.0 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.68, metalness: 0.06 }),
      bridge: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.64, metalness: 0.08 }),
      conveyor: new THREE.MeshStandardMaterial({ map: convTex, roughness: 0.45, metalness: 0.25 }),
      boost: new THREE.MeshStandardMaterial({
        map: boostTex,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
    };
    Object.values(surfaceMats).forEach((m) => this.disposableMaterials.push(m));

    // Construir cada tramo de pista
    for (const deck of this.holeDef.decks) {
      const geo = createSlopedDeckGeometry(
        deck.width,
        deck.length,
        deck.yStart,
        deck.yEnd,
        deck.thickness ?? 0.38,
      );
      this.disposableGeometries.push(geo);
      const mat = surfaceMats[deck.surfaceType] ?? surfaceMats.green;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(deck.x, 0, deck.z);
      mesh.rotation.y = deck.yaw;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.holeGroup.add(mesh);
    }

    // Construir paredes exactas compartidas con la física
    const wallMat = new THREE.MeshStandardMaterial({
      color: theme.wallHex,
      roughness: 0.55,
      metalness: 0.14,
    });
    const wallTrimMat = new THREE.MeshStandardMaterial({
      color: theme.accentHex,
      roughness: 0.38,
      metalness: 0.2,
    });
    this.disposableMaterials.push(wallMat, wallTrimMat);

    for (const w of this.effectiveWalls) {
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const avgBot = (w.y1Bottom + w.y2Bottom) * 0.5;
      const avgTop = (w.y1Top + w.y2Top) * 0.5;
      const h = Math.max(0.18, avgTop - avgBot);
      const tilt = Math.atan2(w.y2Top - w.y1Top, len);
      const geo = new THREE.BoxGeometry(w.thickness, h, len + w.thickness);
      this.disposableGeometries.push(geo);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set((w.x1 + w.x2) * 0.5, avgBot + h * 0.5, (w.z1 + w.z2) * 0.5);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.rotation.x = -tilt;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.holeGroup.add(mesh);
    }

    // Tee marker
    const teeGeo = new THREE.CylinderGeometry(0.45, 0.48, 0.03, 20);
    const teeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    this.disposableGeometries.push(teeGeo);
    this.disposableMaterials.push(teeMat);
    const teeMesh = new THREE.Mesh(teeGeo, teeMat);
    teeMesh.position.set(this.holeDef.tee.x, this.holeDef.tee.y - 0.145, this.holeDef.tee.z);
    teeMesh.receiveShadow = true;
    this.holeGroup.add(teeMesh);

    // Hoyo + Bandera
    this.buildCupAndFlag(theme.accentHex);

    // Bumpers
    for (const b of this.holeDef.bumpers) {
      const grp = new THREE.Group();
      grp.position.set(b.x, b.y, b.z);
      const bodyGeo = new THREE.CylinderGeometry(b.radius, b.radius * 1.06, b.height, 20);
      const ringGeo = new THREE.TorusGeometry(b.radius * 0.98, 0.06, 8, 22);
      ringGeo.rotateX(Math.PI / 2);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: b.colorHex ?? theme.accentHex,
        roughness: 0.3,
        metalness: 0.25,
      });
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: b.boostSpeed ? 0xfacc15 : 0x38bdf8,
        emissiveIntensity: 0.4,
        roughness: 0.25,
      });
      this.disposableGeometries.push(bodyGeo, ringGeo);
      this.disposableMaterials.push(bodyMat, ringMat);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = b.height * 0.5;
      body.castShadow = true;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = b.height * 0.52;
      grp.add(body, ring);
      this.holeGroup.add(grp);
    }

    // Zonas de peligro (agua / lava / vacío)
    for (const hz of this.holeDef.hazards) {
      const geo = new THREE.PlaneGeometry(hz.width, hz.length);
      geo.rotateX(-Math.PI / 2);
      const isLava = hz.kind === 'lava';
      const isVoid = hz.kind === 'void';
      const mat = new THREE.MeshStandardMaterial({
        color: isLava ? 0xf97316 : isVoid ? 0x090b10 : 0x0ea5e9,
        emissive: isLava ? 0xea580c : isVoid ? 0x020617 : 0x0284c7,
        emissiveIntensity: isLava ? 0.65 : isVoid ? 0.2 : 0.22,
        roughness: isLava ? 0.5 : 0.12,
        metalness: isVoid ? 0 : 0.2,
        transparent: !isVoid,
        opacity: isVoid ? 1 : 0.88,
      });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(hz.x, hz.y, hz.z);
      mesh.rotation.y = hz.yaw ?? 0;
      this.waterMeshes.push(mesh);
      this.holeGroup.add(mesh);
    }

    // Túneles
    for (const tun of this.holeDef.tunnels) {
      const grp = new THREE.Group();
      grp.position.set(tun.x, tun.y, tun.z);
      grp.rotation.y = tun.yaw;
      const tMat = new THREE.MeshStandardMaterial({
        color: tun.colorHex ?? theme.wallHex,
        roughness: 0.45,
        metalness: 0.25,
      });
      const wallThick = 0.22;
      const sideGeo = new THREE.BoxGeometry(wallThick, tun.height, tun.length);
      const roofGeo = new THREE.BoxGeometry(tun.width + wallThick * 2, 0.24, tun.length);
      const glowGeo = new THREE.BoxGeometry(tun.width + wallThick * 2 + 0.04, 0.12, 0.16);
      const glowMat = new THREE.MeshStandardMaterial({
        color: theme.accentHex,
        emissive: theme.accentHex,
        emissiveIntensity: 0.6,
      });
      this.disposableGeometries.push(sideGeo, roofGeo, glowGeo);
      this.disposableMaterials.push(tMat, glowMat);

      const leftSide = new THREE.Mesh(sideGeo, tMat);
      leftSide.position.set(-tun.width * 0.5 - wallThick * 0.5, tun.height * 0.5, 0);
      leftSide.castShadow = true;
      const rightSide = new THREE.Mesh(sideGeo, tMat);
      rightSide.position.set(tun.width * 0.5 + wallThick * 0.5, tun.height * 0.5, 0);
      rightSide.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, tMat);
      roof.position.set(0, tun.height + 0.12, 0);
      roof.castShadow = true;
      const arch1 = new THREE.Mesh(glowGeo, glowMat);
      arch1.position.set(0, tun.height + 0.2, -tun.length * 0.5);
      const arch2 = new THREE.Mesh(glowGeo, glowMat);
      arch2.position.set(0, tun.height + 0.2, tun.length * 0.5);
      grp.add(leftSide, rightSide, roof, arch1, arch2);
      this.holeGroup.add(grp);
    }

    // Obstáculos dinámicos
    this.buildDynamicObstacles();

    // Elementos especiales
    this.buildSpecialElements();

    // Decorado ambiental exterior
    for (const prop of this.holeDef.props) {
      this.buildSceneryProp(prop, theme.accentHex);
    }

    this.camInitialized = false;
  }

  private buildCupAndFlag(accentHex: string): void {
    const { cup } = this.holeDef;
    const grp = new THREE.Group();
    grp.position.set(cup.x, cup.y, cup.z);

    const holeGeo = new THREE.CylinderGeometry(cup.radius * 0.94, cup.radius * 0.94, 0.12, 24);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x05070b });
    const rimGeo = new THREE.RingGeometry(cup.radius * 0.9, cup.radius * 1.12, 28);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    const poleGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.35, 10);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.3 });
    const flagGeo = new THREE.PlaneGeometry(0.75, 0.44, 6, 2);
    const flagMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.5,
    });

    this.disposableGeometries.push(holeGeo, rimGeo, poleGeo, flagGeo);
    this.disposableMaterials.push(holeMat, rimMat, poleMat, flagMat);

    const holeMesh = new THREE.Mesh(holeGeo, holeMat);
    holeMesh.position.y = -0.04;
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = 0.015;
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    poleMesh.position.y = 1.18;
    poleMesh.castShadow = true;

    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.38, 2.1, 0);
    this.flagPennant = flagMesh;

    grp.add(holeMesh, rimMesh, poleMesh, flagMesh);
    this.holeGroup.add(grp);
  }

  private buildDynamicObstacles(): void {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.3 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
    this.disposableMaterials.push(metalMat, redMat, amberMat, creamMat);

    for (const obs of this.holeDef.dynamicObstacles) {
      const root = new THREE.Group();

      if (obs.kind === 'windmill') {
        root.position.set(obs.x, obs.y, obs.z);
        root.rotation.y = obs.yaw;
        const towerGeo = new THREE.BoxGeometry(obs.towerWidth, obs.towerHeight, obs.towerWidth);
        const roofGeo = new THREE.ConeGeometry(obs.towerWidth * 0.78, 0.9, 4);
        roofGeo.rotateY(Math.PI / 4);
        this.disposableGeometries.push(towerGeo, roofGeo);
        const tower = new THREE.Mesh(towerGeo, creamMat);
        tower.position.y = obs.towerHeight * 0.5;
        tower.castShadow = true;
        const roof = new THREE.Mesh(roofGeo, redMat);
        roof.position.y = obs.towerHeight + 0.45;
        roof.castShadow = true;
        root.add(tower, roof);

        const rotor = new THREE.Group();
        rotor.position.set(0, obs.pivotHeight, obs.towerWidth * 0.54);
        const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 14);
        hubGeo.rotateX(Math.PI / 2);
        const bladeGeo = new THREE.BoxGeometry(obs.bladeLength, obs.bladeWidth, 0.14);
        this.disposableGeometries.push(hubGeo, bladeGeo);
        rotor.add(new THREE.Mesh(hubGeo, metalMat));
        for (let b = 0; b < 4; b += 1) {
          const arm = new THREE.Group();
          arm.rotation.z = (b * Math.PI) / 2;
          const blade = new THREE.Mesh(bladeGeo, b % 2 === 0 ? redMat : amberMat);
          blade.position.x = obs.bladeLength * 0.5;
          blade.castShadow = true;
          arm.add(blade);
          rotor.add(arm);
        }
        root.add(rotor);
        this.holeGroup.add(root);
        this.dynamicHandles.push({ obs, root, movingPart: rotor });
      } else if (obs.kind === 'spinner') {
        root.position.set(obs.x, obs.y, obs.z);
        const hubGeo = new THREE.CylinderGeometry(0.28, 0.34, obs.height + 0.15, 16);
        const armGeo = new THREE.BoxGeometry(obs.armLength, obs.height * 0.72, obs.armWidth);
        this.disposableGeometries.push(hubGeo, armGeo);
        const hub = new THREE.Mesh(hubGeo, metalMat);
        hub.position.y = obs.height * 0.5;
        root.add(hub);

        const rotor = new THREE.Group();
        for (let a = 0; a < obs.arms; a += 1) {
          const sub = new THREE.Group();
          sub.rotation.y = -(a * Math.PI * 2) / obs.arms;
          const arm = new THREE.Mesh(armGeo, amberMat);
          arm.position.set(obs.armLength * 0.5, obs.height * 0.45, 0);
          arm.castShadow = true;
          sub.add(arm);
          rotor.add(sub);
        }
        root.add(rotor);
        this.holeGroup.add(root);
        this.dynamicHandles.push({ obs, root, movingPart: rotor });
      } else if (obs.kind === 'barrier') {
        const barGeo = new THREE.BoxGeometry(obs.width, obs.height, obs.depth);
        this.disposableGeometries.push(barGeo);
        const bar = new THREE.Mesh(barGeo, redMat);
        bar.position.set(obs.x, obs.y + obs.height * 0.5, obs.z);
        bar.rotation.y = obs.yaw;
        bar.castShadow = true;
        this.holeGroup.add(bar);
        this.dynamicHandles.push({ obs, root, movingPart: bar });
      } else if (obs.kind === 'pusher') {
        const ramGeo = new THREE.BoxGeometry(obs.width, obs.height, obs.depth);
        this.disposableGeometries.push(ramGeo);
        const ram = new THREE.Mesh(ramGeo, amberMat);
        ram.position.set(obs.x, obs.y + obs.height * 0.5, obs.z);
        ram.rotation.y = obs.dirYaw;
        ram.castShadow = true;
        this.holeGroup.add(ram);
        this.dynamicHandles.push({ obs, root, movingPart: ram });
      } else if (obs.kind === 'pendulum') {
        root.position.set(obs.x, obs.y, obs.z);
        root.rotation.y = obs.swingAxisYaw;
        const postGeo = new THREE.CylinderGeometry(0.08, 0.08, obs.pivotHeight + 0.3, 10);
        const beamGeo = new THREE.BoxGeometry(3.4, 0.16, 0.16);
        this.disposableGeometries.push(postGeo, beamGeo);
        const pL = new THREE.Mesh(postGeo, metalMat);
        pL.position.set(-1.6, obs.pivotHeight * 0.5, 0);
        const pR = new THREE.Mesh(postGeo, metalMat);
        pR.position.set(1.6, obs.pivotHeight * 0.5, 0);
        const beam = new THREE.Mesh(beamGeo, metalMat);
        beam.position.set(0, obs.pivotHeight, 0);
        root.add(pL, pR, beam);

        const swingPivot = new THREE.Group();
        swingPivot.position.set(0, obs.pivotHeight, 0);
        const rodGeo = new THREE.CylinderGeometry(0.05, 0.05, obs.armLength, 10);
        const headGeo = new THREE.SphereGeometry(obs.headRadius, 16, 16);
        this.disposableGeometries.push(rodGeo, headGeo);
        const rod = new THREE.Mesh(rodGeo, metalMat);
        rod.position.y = -obs.armLength * 0.5;
        const head = new THREE.Mesh(headGeo, redMat);
        head.position.y = -obs.armLength;
        head.castShadow = true;
        swingPivot.add(rod, head);
        root.add(swingPivot);
        this.holeGroup.add(root);
        this.dynamicHandles.push({ obs, root, movingPart: swingPivot });
      } else if (obs.kind === 'moving_platform') {
        const platGeo = new THREE.BoxGeometry(obs.width, 0.34, obs.length);
        const trimGeo = new THREE.BoxGeometry(obs.width + 0.12, 0.08, obs.length + 0.12);
        const platMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.2 });
        const trimMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
        });
        this.disposableGeometries.push(platGeo, trimGeo);
        this.disposableMaterials.push(platMat, trimMat);
        const platGroup = new THREE.Group();
        const body = new THREE.Mesh(platGeo, platMat);
        body.position.y = -0.17;
        body.receiveShadow = true;
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.y = -0.05;
        platGroup.add(body, trim);
        platGroup.rotation.y = obs.yaw;
        this.holeGroup.add(platGroup);
        this.dynamicHandles.push({ obs, root, movingPart: platGroup });
      }
    }
  }

  private buildSpecialElements(): void {
    for (const sp of this.holeDef.specials) {
      if (sp.kind === 'cannon') {
        const grp = new THREE.Group();
        grp.position.set(sp.x, sp.y, sp.z);
        grp.rotation.y = sp.aimYaw;
        const baseGeo = new THREE.CylinderGeometry(0.55, 0.68, 0.24, 16);
        const barrelGeo = new THREE.CylinderGeometry(0.28, 0.34, 1.35, 16);
        barrelGeo.rotateX(Math.PI / 2 - sp.launchPitch);
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
        const barrelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.28 });
        this.disposableGeometries.push(baseGeo, barrelGeo);
        this.disposableMaterials.push(baseMat, barrelMat);
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.y = 0.12;
        const barrel = new THREE.Mesh(barrelGeo, barrelMat);
        barrel.position.set(0, 0.48, 0.18);
        barrel.castShadow = true;
        grp.add(base, barrel);
        this.holeGroup.add(grp);
      } else if (sp.kind === 'fan') {
        const grp = new THREE.Group();
        grp.position.set(sp.x, sp.y, sp.z);
        grp.rotation.y = sp.yaw;
        const shroudGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.38, 18, 1, true);
        shroudGeo.rotateX(Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.4 });
        const zoneGeo = new THREE.PlaneGeometry(sp.width * 0.7, sp.length);
        zoneGeo.rotateX(-Math.PI / 2);
        const zoneMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.16,
        });
        const bladeGeo = new THREE.BoxGeometry(1.15, 0.18, 0.06);
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
        this.disposableGeometries.push(shroudGeo, zoneGeo, bladeGeo);
        this.disposableMaterials.push(mat, zoneMat, bladeMat);

        const shroud = new THREE.Mesh(shroudGeo, mat);
        shroud.position.set(0, 0.75, -sp.length * 0.5);
        const rotor = new THREE.Group();
        rotor.position.set(0, 0.75, -sp.length * 0.5);
        const b1 = new THREE.Mesh(bladeGeo, bladeMat);
        const b2 = new THREE.Mesh(bladeGeo, bladeMat);
        b2.rotation.z = Math.PI / 2;
        rotor.add(b1, b2);
        this.fanBlades.push(rotor);

        const zone = new THREE.Mesh(zoneGeo, zoneMat);
        zone.position.set(0, 0.03, 0);
        grp.add(shroud, rotor, zone);
        this.holeGroup.add(grp);
      } else if (sp.kind === 'bounce_pad') {
        const padGeo = new THREE.CylinderGeometry(sp.radius, sp.radius * 1.08, 0.12, 22);
        const padMat = new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xe11d48,
          emissiveIntensity: 0.45,
          roughness: 0.28,
        });
        this.disposableGeometries.push(padGeo);
        this.disposableMaterials.push(padMat);
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(sp.x, sp.y + 0.06, sp.z);
        this.holeGroup.add(pad);
      }
    }
  }

  private buildSceneryProp(prop: GolfSceneryProp, accentHex: string): void {
    const s = prop.scale ?? 1;
    const grp = new THREE.Group();
    grp.position.set(prop.x, prop.y, prop.z);
    grp.scale.setScalar(s);
    grp.rotation.y = prop.yaw ?? 0;

    if (prop.kind === 'tree' || prop.kind === 'pine') {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.25, 1.4, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
      const crownGeo =
        prop.kind === 'pine'
          ? new THREE.ConeGeometry(1.05, 2.5, 8)
          : new THREE.DodecahedronGeometry(1.05, 1);
      const crownMat = new THREE.MeshStandardMaterial({
        color: prop.kind === 'pine' ? 0x166534 : 0x22c55e,
        roughness: 0.78,
      });
      this.disposableGeometries.push(trunkGeo, crownGeo);
      this.disposableMaterials.push(trunkMat, crownMat);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.7;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.y = prop.kind === 'pine' ? 2.1 : 1.95;
      crown.castShadow = true;
      grp.add(trunk, crown);
    } else if (prop.kind === 'palm') {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.8, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
      const leafGeo = new THREE.BoxGeometry(1.6, 0.08, 0.42);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
      this.disposableGeometries.push(trunkGeo, leafGeo);
      this.disposableMaterials.push(trunkMat, leafMat);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.4;
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      grp.add(trunk);
      for (let i = 0; i < 5; i += 1) {
        const l = new THREE.Mesh(leafGeo, leafMat);
        const a = (i * Math.PI * 2) / 5;
        l.position.set(Math.cos(a) * 0.7 - 0.15, 2.72, Math.sin(a) * 0.7);
        l.rotation.y = -a;
        l.rotation.z = -0.25;
        grp.add(l);
      }
    } else if (prop.kind === 'rock' || prop.kind === 'volcano_spire') {
      const geo =
        prop.kind === 'volcano_spire'
          ? new THREE.ConeGeometry(1.1, 2.8, 7)
          : new THREE.DodecahedronGeometry(0.85, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: prop.kind === 'volcano_spire' ? 0x27272a : 0x64748b,
        roughness: 0.88,
      });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = prop.kind === 'volcano_spire' ? 1.4 : 0.6;
      mesh.castShadow = true;
      grp.add(mesh);
    } else if (prop.kind === 'crystal') {
      const geo = new THREE.OctahedronGeometry(0.85, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.25,
      });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 1.05;
      mesh.scale.set(0.75, 1.5, 0.75);
      mesh.castShadow = true;
      grp.add(mesh);
    } else if (prop.kind === 'gear') {
      const geo = new THREE.TorusGeometry(0.95, 0.22, 8, 12);
      const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.32 });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 1.25;
      grp.add(mesh);
    } else if (prop.kind === 'tower') {
      const bodyGeo = new THREE.CylinderGeometry(0.85, 0.95, 3.0, 12);
      const roofGeo = new THREE.ConeGeometry(1.05, 1.25, 12);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.5 });
      this.disposableGeometries.push(bodyGeo, roofGeo);
      this.disposableMaterials.push(bodyMat, roofMat);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 1.5;
      body.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 3.6;
      grp.add(body, roof);
    } else if (prop.kind === 'neon_arch') {
      const geo = new THREE.TorusGeometry(1.4, 0.14, 10, 24, Math.PI);
      const mat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.7,
      });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const arch = new THREE.Mesh(geo, mat);
      arch.position.y = 0.2;
      grp.add(arch);
    } else if (prop.kind === 'toy_block') {
      const geo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
      const mat = new THREE.MeshStandardMaterial({
        color: prop.colorHex ?? accentHex,
        roughness: 0.35,
      });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.7;
      mesh.castShadow = true;
      grp.add(mesh);
    } else if (prop.kind === 'lantern') {
      const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.6, 8);
      const bulbGeo = new THREE.SphereGeometry(0.22, 10, 10);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 });
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.9,
      });
      this.disposableGeometries.push(postGeo, bulbGeo);
      this.disposableMaterials.push(postMat, bulbMat);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 0.8;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = 1.65;
      grp.add(post, bulb);
    } else {
      const geo = new THREE.SphereGeometry(0.7, 10, 10);
      const mat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
      this.disposableGeometries.push(geo);
      this.disposableMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.5;
      mesh.scale.set(1.2, 0.8, 1.1);
      grp.add(mesh);
    }

    this.holeGroup.add(grp);
  }

  syncMatchState(
    phase: GolfMatchPhase,
    players: readonly GolfPlayerState[],
    activePlayerId: string | null,
    showTrajectoryHint: boolean,
  ): void {
    this.phase = phase;
    this.activePlayerId = activePlayerId;
    this.showTrajectoryHint = showTrajectoryHint;

    const validIds = new Set(players.map((p) => p.playerId));
    for (const [id, vis] of this.balls) {
      if (!validIds.has(id)) {
        this.scene.remove(vis.mesh, vis.shadowDisc, vis.ringMesh);
        this.balls.delete(id);
      }
    }

    for (const p of players) {
      this.playerColors.set(p.playerId, p.colorHex);
      if (!this.balls.has(p.playerId)) {
        const geo = new THREE.SphereGeometry(GOLF_BALL_RADIUS, 20, 20);
        const mat = new THREE.MeshPhysicalMaterial({
          color: p.colorHex,
          roughness: 0.22,
          metalness: 0.06,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;

        const shadowGeo = new THREE.CircleGeometry(GOLF_BALL_RADIUS * 1.15, 16);
        shadowGeo.rotateX(-Math.PI / 2);
        const shadowMat = new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.28,
        });
        const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);

        const ringGeo = new THREE.RingGeometry(GOLF_BALL_RADIUS * 1.35, GOLF_BALL_RADIUS * 1.78, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: p.colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);

        this.scene.add(mesh, shadowDisc, ringMesh);
        this.balls.set(p.playerId, {
          playerId: p.playerId,
          mesh,
          shadowDisc,
          ringMesh,
          lastImpactSeq: 0,
          x: this.holeDef.tee.x,
          y: this.holeDef.tee.y,
          z: this.holeDef.tee.z,
          vx: 0,
          vz: 0,
        });
      }
    }
  }

  ingestFrame(frame: Golf3DFrameState): void {
    this.activePlayerId = frame.activePlayerId;
    this.previewAimYaw = frame.previewAimYaw;
    this.previewPower = frame.previewPower;
    this.targetSimTimeSec = frame.simTimeMs / 1000;
    this.lastSimRecvMs = performance.now();
    if (Math.abs(this.targetSimTimeSec - this.simTimeSec) > 0.4) {
      this.simTimeSec = this.targetSimTimeSec;
    }

    for (const snap of frame.balls) {
      const vis = this.balls.get(snap.playerId);
      if (!vis) continue;
      this.applyBallSnapshot(vis, snap);
    }
  }

  private applyBallSnapshot(vis: BallVisual, snap: GolfBallSnapshot): void {
    vis.x = snap.x;
    vis.y = snap.y;
    vis.z = snap.z;
    vis.vx = snap.vx;
    vis.vz = snap.vz;

    vis.mesh.visible = !snap.holed && !snap.inCannon;
    vis.shadowDisc.visible = !snap.holed && !snap.inCannon;
    vis.ringMesh.visible = !snap.holed && !snap.inCannon && vis.playerId === this.activePlayerId && this.phase === 'AIMING';

    if (snap.impactSeq !== vis.lastImpactSeq) {
      vis.lastImpactSeq = snap.impactSeq;
      const color = this.playerColors.get(vis.playerId) ?? '#FFFFFF';
      if (snap.lastImpactType === 'putt') {
        golfAudio.playPutt(this.previewPower);
        this.spawnBurst(snap.x, snap.y, snap.z, '#FFFFFF', 8, 2.2);
      } else if (snap.lastImpactType === 'wall') {
        golfAudio.playWallHit();
        this.spawnBurst(snap.x, snap.y, snap.z, '#FDE047', 6, 2.0);
      } else if (snap.lastImpactType === 'bumper' || snap.lastImpactType === 'bounce') {
        golfAudio.playBumperBoing();
        this.spawnBurst(snap.x, snap.y, snap.z, '#FB7185', 14, 3.6);
      } else if (snap.lastImpactType === 'cannon') {
        golfAudio.playCannonBoom();
        this.spawnBurst(snap.x, snap.y, snap.z, '#F97316', 18, 4.5);
      } else if (snap.lastImpactType === 'water') {
        golfAudio.playWaterSplash();
        this.spawnBurst(snap.x, snap.y + 0.1, snap.z, '#38BDF8', 16, 3.8);
      } else if (snap.lastImpactType === 'cup') {
        golfAudio.playCupSink();
        this.spawnBurst(this.holeDef.cup.x, this.holeDef.cup.y + 0.3, this.holeDef.cup.z, color, 26, 4.8);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: string, count: number, speed: number): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i += 1) {
      const slot = this.particles[this.particleCursor % this.maxParticles];
      this.particleCursor += 1;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(a) * spd;
      slot.vy = 1.8 + Math.random() * speed * 0.7;
      slot.vz = Math.sin(a) * spd;
      slot.age = 0;
      slot.maxAge = 0.38 + Math.random() * 0.35;
      slot.size = 0.8 + Math.random() * 0.8;
      slot.color.copy(col);
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (this.contextLost) return;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastRafMs) / 1000));
    this.lastRafMs = nowMs;

    const sinceRecv = Math.min(0.15, (nowMs - this.lastSimRecvMs) / 1000);
    const renderSimSec = this.targetSimTimeSec + sinceRecv;
    this.simTimeSec += (renderSimSec - this.simTimeSec) * Math.min(1, dt * 15);

    this.updateDynamicObstacleMeshes(this.simTimeSec);
    this.updateBallsAndAim(dt, this.simTimeSec);
    this.updateParticles(dt);
    this.updateCamera(dt, nowMs / 1000);

    this.renderer.render(this.scene, this.camera);
  };

  private updateDynamicObstacleMeshes(tSec: number): void {
    for (const h of this.dynamicHandles) {
      const obs = h.obs;
      if (obs.kind === 'windmill') {
        h.movingPart.rotation.z = obs.phaseOffset + tSec * obs.speedRad;
      } else if (obs.kind === 'spinner') {
        h.movingPart.rotation.y = -(obs.phaseOffset + tSec * obs.speedRad);
      } else if (obs.kind === 'barrier') {
        const p = evaluateBarrierPose(obs, tSec);
        h.movingPart.position.set(p.x, p.y + obs.height * 0.5, p.z);
      } else if (obs.kind === 'pusher') {
        const p = evaluatePusherPose(obs, tSec);
        h.movingPart.position.set(p.x, p.y + obs.height * 0.5, p.z);
      } else if (obs.kind === 'pendulum') {
        const p = evaluatePendulumPose(obs, tSec);
        h.movingPart.rotation.z = p.angle;
      } else if (obs.kind === 'moving_platform') {
        const p = evaluateMovingPlatformPose(obs, tSec);
        h.movingPart.position.set(p.x, p.y, p.z);
      }
    }
    for (const fan of this.fanBlades) {
      fan.rotation.z += 0.25;
    }
    if (this.flagPennant) {
      this.flagPennant.rotation.y = Math.sin(tSec * 4.2) * 0.18;
    }
  }

  private updateBallsAndAim(dt: number, tSec: number): void {
    for (const vis of this.balls.values()) {
      vis.mesh.position.x += (vis.x - vis.mesh.position.x) * Math.min(1, dt * 24);
      vis.mesh.position.y += (vis.y - vis.mesh.position.y) * Math.min(1, dt * 24);
      vis.mesh.position.z += (vis.z - vis.mesh.position.z) * Math.min(1, dt * 24);

      const speed = Math.hypot(vis.vx, vis.vz);
      if (speed > 0.08) {
        vis.mesh.rotation.x += (vis.vz / GOLF_BALL_RADIUS) * dt;
        vis.mesh.rotation.z -= (vis.vx / GOLF_BALL_RADIUS) * dt;
      }

      vis.shadowDisc.position.set(vis.mesh.position.x, vis.mesh.position.y - GOLF_BALL_RADIUS + 0.014, vis.mesh.position.z);
      vis.ringMesh.position.set(vis.mesh.position.x, vis.mesh.position.y - GOLF_BALL_RADIUS + 0.02, vis.mesh.position.z);
      const pulse = 1 + Math.sin(tSec * 6) * 0.12;
      vis.ringMesh.scale.setScalar(pulse);
    }

    const activeBall = this.activePlayerId ? this.balls.get(this.activePlayerId) : null;
    if (this.phase === 'AIMING' && activeBall && activeBall.mesh.visible) {
      const fwd = getGolfForwardVec(this.previewAimYaw);
      const arrowLen = 0.7 + this.previewPower * 1.45;
      this.aimGroup.visible = true;
      this.aimGroup.position.set(
        activeBall.x + fwd.x * arrowLen,
        activeBall.y + 0.04,
        activeBall.z + fwd.z * arrowLen,
      );
      this.aimGroup.rotation.y = this.previewAimYaw;

      const mat = this.aimArrow.material as THREE.MeshStandardMaterial;
      if (this.previewPower < 0.4) {
        mat.color.setHex(0x22c55e);
        mat.emissive.setHex(0x16a34a);
      } else if (this.previewPower < 0.75) {
        mat.color.setHex(0xfacc15);
        mat.emissive.setHex(0xeab308);
      } else {
        mat.color.setHex(0xef4444);
        mat.emissive.setHex(0xdc2626);
      }

      if (this.showTrajectoryHint) {
        const pts = estimateShotTrajectory({
          hole: this.holeDef,
          effectiveWalls: this.effectiveWalls,
          startX: activeBall.x,
          startY: activeBall.y,
          startZ: activeBall.z,
          aimYaw: this.previewAimYaw,
          power: this.previewPower,
          maxDurationSec: 0.95,
        });
        const count = Math.min(28, pts.length);
        this.trajectoryDots.count = count;
        for (let i = 0; i < count; i += 1) {
          const p = pts[i];
          const fade = 1 - i / Math.max(1, count);
          this.dotDummy.position.set(p.x, p.y + 0.04, p.z);
          this.dotDummy.scale.setScalar(0.55 + fade * 0.65);
          this.dotDummy.updateMatrix();
          this.trajectoryDots.setMatrixAt(i, this.dotDummy.matrix);
        }
        this.trajectoryDots.instanceMatrix.needsUpdate = true;
      } else {
        this.trajectoryDots.count = 0;
      }
    } else {
      this.aimGroup.visible = false;
      this.trajectoryDots.count = 0;
    }
  }

  private updateParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.particleDummy.scale.setScalar(0);
        this.particleDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const scale = p.size * (1 - p.age / p.maxAge);
      this.particleDummy.position.set(p.x, p.y, p.z);
      this.particleDummy.scale.setScalar(Math.max(0.01, scale));
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateCamera(dt: number, elapsedSec: number): void {
    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const cup = this.holeDef.cup;
    const tee = this.holeDef.tee;
    const activeBall = this.activePlayerId ? this.balls.get(this.activePlayerId) : null;

    if (this.cameraOverviewMode || this.phase === 'SETUP') {
      const midX = (tee.x + cup.x) * 0.5;
      const midZ = (tee.z + cup.z) * 0.5;
      desiredPos.set(midX + Math.sin(elapsedSec * 0.25) * 10, 17.5, midZ - 15.5);
      desiredTarget.set(midX, 0.2, midZ);
    } else if (this.phase === 'HOLE_INTRO') {
      desiredPos.set(cup.x + Math.sin(elapsedSec * 0.7) * 7.5, 11.5, cup.z - 12);
      desiredTarget.set((tee.x + cup.x) * 0.5, 0.4, (tee.z + cup.z) * 0.5);
    } else if (this.phase === 'AIMING' && activeBall) {
      const fwd = getGolfForwardVec(this.previewAimYaw);
      desiredPos.set(
        activeBall.x - fwd.x * 6.4,
        activeBall.y + 4.4,
        activeBall.z - fwd.z * 6.4,
      );
      desiredTarget.set(
        activeBall.x + fwd.x * 4.5,
        activeBall.y + 0.2,
        activeBall.z + fwd.z * 4.5,
      );
    } else if (this.phase === 'SHOT_IN_FLIGHT' && activeBall) {
      const spd = Math.hypot(activeBall.vx, activeBall.vz);
      const dirX = spd > 0.2 ? activeBall.vx / spd : getGolfForwardVec(this.previewAimYaw).x;
      const dirZ = spd > 0.2 ? activeBall.vz / spd : getGolfForwardVec(this.previewAimYaw).z;
      desiredPos.set(
        activeBall.x - dirX * 5.8,
        Math.max(3.6, activeBall.y + 4.1),
        activeBall.z - dirZ * 5.8,
      );
      desiredTarget.set(activeBall.x + dirX * 2.4, activeBall.y + 0.2, activeBall.z + dirZ * 2.4);
    } else {
      desiredPos.set(cup.x + Math.cos(elapsedSec * 0.5) * 7.5, 6.2, cup.z + Math.sin(elapsedSec * 0.5) * 7.5);
      desiredTarget.set(cup.x, cup.y + 0.3, cup.z);
    }

    if (!this.camInitialized) {
      this.camPos.copy(desiredPos);
      this.camTarget.copy(desiredTarget);
      this.camInitialized = true;
    } else {
      const smooth = Math.min(1, dt * 4.8);
      this.camPos.lerp(desiredPos, smooth);
      this.camTarget.lerp(desiredTarget, smooth);
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth || 1280);
    const height = Math.max(200, this.container.clientHeight || 720);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private clearHoleScene(): void {
    this.holeGroup.clear();
    this.dynamicHandles = [];
    this.fanBlades = [];
    this.waterMeshes = [];
    this.flagPennant = null;

    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
    this.disposableGeometries = [];
    this.disposableMaterials = [];
    this.disposableTextures = [];
  }

  private shadeHex(hex: string, delta: number): string {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
    const b = Math.max(0, Math.min(255, (num & 255) + delta));
    return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.clearHoleScene();

    for (const vis of this.balls.values()) {
      vis.mesh.geometry.dispose();
      (vis.mesh.material as THREE.Material).dispose();
      vis.shadowDisc.geometry.dispose();
      (vis.shadowDisc.material as THREE.Material).dispose();
      vis.ringMesh.geometry.dispose();
      (vis.ringMesh.material as THREE.Material).dispose();
    }
    this.balls.clear();

    this.aimArrow.geometry.dispose();
    (this.aimArrow.material as THREE.Material).dispose();
    this.trajectoryDots.geometry.dispose();
    (this.trajectoryDots.material as THREE.Material).dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();

    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
