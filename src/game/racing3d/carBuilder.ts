import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  Racing3DCaliperColorId,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DPaintFinishId,
  Racing3DRimColorId,
  Racing3DRimStyleId,
  Racing3DSpoilerId,
  Racing3DVehicleId,
  Racing3DWindowTintId,
} from '../../shared/racing3d/types.ts';
import {
  getRacing3DCaliperById,
  getRacing3DColorById,
  getRacing3DFinishById,
  getRacing3DRimById,
  getRacing3DRimStyleById,
  getRacing3DSpoilerById,
  getRacing3DVehicleById,
  getRacing3DWindowTintById,
} from '../../shared/racing3d/vehicles.ts';
import { getNumberDecalTexture } from './textures.ts';

export interface CarVisualHandles {
  root: THREE.Group; // Posición y orientación del chasis completo (Y = suelo bajo auto)
  chassisTiltGroup: THREE.Group; // Grupo suspendido que comprime/cabecea sobre ruedas
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Group[]; // 4 ruedas que giran en X
  brakeLightMat: THREE.MeshStandardMaterial;
  boostFlameGroup: THREE.Group;
  driftGlowLeft: THREE.Mesh;
  driftGlowRight: THREE.Mesh;
  dispose: () => void;
}

export interface BuildCarOptions {
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  finishId?: Racing3DPaintFinishId;
  rimStyleId?: Racing3DRimStyleId;
  rimColorId: Racing3DRimColorId;
  caliperColorId?: Racing3DCaliperColorId;
  spoilerId?: Racing3DSpoilerId;
  decalId: Racing3DDecalId;
  windowTintId?: Racing3DWindowTintId;
  raceNumber?: number;
  castShadow?: boolean;
  litePbr?: boolean;
}

// Recursos compartidos sin estado entre todos los vehículos (nunca se liberan al destruir un solo auto)
interface SharedCarAssets {
  carbonTrimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  engineMat: THREE.MeshStandardMaterial;
  brakeDiscMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  interiorMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightLedMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  flameMat: THREE.MeshBasicMaterial;
  flameInnerMat: THREE.MeshBasicMaterial;
  glowGeo: THREE.SphereGeometry;
  driftTierMats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  decalLightMat: THREE.MeshStandardMaterial;
  decalDarkMat: THREE.MeshStandardMaterial;
  bodyPaintCache: Map<string, THREE.Material>;
  glassCache: Map<string, THREE.Material>;
  rimCache: Map<string, THREE.MeshStandardMaterial>;
  wheelMetalCache: Map<string, THREE.MeshStandardMaterial>;
  caliperCache: Map<string, THREE.MeshStandardMaterial>;
}

let sharedAssetsCache: SharedCarAssets | null = null;
function getSharedCarAssets(): SharedCarAssets {
  if (sharedAssetsCache) return sharedAssetsCache;
  sharedAssetsCache = {
    carbonTrimMat: new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.52,
      metalness: 0.35,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.1,
    }),
    engineMat: new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      metalness: 0.88,
      roughness: 0.22,
    }),
    brakeDiscMat: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.22,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.86,
      metalness: 0.04,
    }),
    interiorMat: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.8,
      metalness: 0.1,
    }),
    headlightMat: new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfef08a,
      emissiveIntensity: 1.6,
      roughness: 0.15,
    }),
    headlightLedMat: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    }),
    shadowMat: new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
    flameMat: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    }),
    flameInnerMat: new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
    }),
    glowGeo: new THREE.SphereGeometry(0.3, 10, 10),
    driftTierMats: [
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, depthWrite: false }),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88, depthWrite: false }),
      new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.92, depthWrite: false }),
    ],
    decalLightMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.2,
    }),
    decalDarkMat: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.2,
    }),
    bodyPaintCache: new Map(),
    glassCache: new Map(),
    rimCache: new Map(),
    wheelMetalCache: new Map(),
    caliperCache: new Map(),
  };
  return sharedAssetsCache;
}

export function getDriftTierMaterial(tier: 1 | 2 | 3): THREE.MeshBasicMaterial {
  const shared = getSharedCarAssets();
  return shared.driftTierMats[tier - 1];
}

function paintVertexColor(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(nonIndexed.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      nonIndexed.deleteAttribute(name);
    }
  }
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  if (!nonIndexed.getAttribute('uv')) {
    const c = nonIndexed.getAttribute('position').count;
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c * 2), 2));
  }
  const count = nonIndexed.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function toMergeReadyGeo(src: THREE.BufferGeometry, worldRelMatrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  g.applyMatrix4(worldRelMatrix);
  return g;
}

function mergeStaticGroupByMaterial(
  group: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
): void {
  group.updateMatrixWorld(true);
  const invGroup = group.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();
  const matIds = new Map<THREE.Material, number>();
  let nextMatId = 1;

  const collect = (obj: THREE.Object3D) => {
    if (obj.userData.skipMerge) return;
    if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
      const mat = obj.material as THREE.Material;
      if (!Array.isArray(mat)) {
        let mid = matIds.get(mat);
        if (!mid) {
          mid = nextMatId++;
          matIds.set(mat, mid);
        }
        const key = `${mid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: obj.castShadow,
            receiveShadow: obj.receiveShadow,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(obj);
      }
    }
    for (const child of obj.children) {
      collect(child);
    }
  };

  for (const child of group.children) {
    collect(child);
  }

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of bucket.meshes) {
      relMatrix.multiplyMatrices(invGroup, m.matrixWorld);
      geos.push(toMergeReadyGeo(m.geometry, relMatrix));
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    disposables.push(merged);
    for (const m of bucket.meshes) {
      m.parent?.remove(m);
    }
    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    group.add(mergedMesh);
  }

  // Limpiar subgrupos vacíos que hayan quedado sin hijos (p.ej. steeringWheel tras fusionar sus mallas)
  for (let i = group.children.length - 1; i >= 0; i -= 1) {
    const c = group.children[i];
    if (c.type === 'Group' && !c.userData.skipMerge && c.children.length === 0) {
      group.remove(c);
    }
  }
}

/**
 * Construye un automóvil 3D de alta gama con carrocerías radicalmente diferentes:
 * - Coupé Deportivo: capó alargado, habitáculo retrasado, doble riñón/trapecio, interior detallado.
 * - Superauto Exótico: cuña afilada de motor central, tomas de aire laterales profundas, colector V10 visible.
 * - Muscle Car Americano: capó musculoso con toma de aire (scoop), parrilla profunda con faros cuádruples, caderas anchas.
 * Con 7 acabados PBR, 6 modelos de llanta procedural, cálipers coloreados, cristales tintados y alerones modulares.
 */
export function buildRealisticCarMesh(options: BuildCarOptions): CarVisualHandles {
  const def = getRacing3DVehicleById(options.vehicleId);
  const colorOpt = getRacing3DColorById(options.colorId);
  const finishOpt = getRacing3DFinishById(options.finishId ?? 'brillante');
  const rimColorOpt = getRacing3DRimById(options.rimColorId);
  const rimStyleOpt = getRacing3DRimStyleById(options.rimStyleId ?? 'cinco-radios');
  const caliperOpt = getRacing3DCaliperById(options.caliperColorId ?? 'rojo');
  const tintOpt = getRacing3DWindowTintById(options.windowTintId ?? 'oscuro');
  const spoilerOpt = getRacing3DSpoilerById(options.spoilerId ?? 'serie');
  const d = def.dimensions;
  const castShadow = options.castShadow ?? true;
  const litePbr = options.litePbr ?? false;
  const shared = getSharedCarAssets();

  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  // 1. MATERIALES CALIBRADOS PBR FÍSICOS COMPARTIDOS EN CACHÉ (cero programas duplicados entre autos)
  const paintKey = `${colorOpt.id}|${finishOpt.id}|${litePbr ? 'L' : 'F'}`;
  let bodyPaintMat = shared.bodyPaintCache.get(paintKey);
  if (!bodyPaintMat) {
    bodyPaintMat = litePbr
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(colorOpt.hex),
          metalness: Math.min(0.95, finishOpt.metalness + 0.12),
          roughness: Math.max(0.08, finishOpt.roughness * 0.72),
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorOpt.hex),
          metalness: finishOpt.metalness,
          roughness: finishOpt.roughness,
          clearcoat: finishOpt.clearcoat ?? 0.8,
          clearcoatRoughness: finishOpt.clearcoatRoughness ?? 0.08,
          sheen: finishOpt.sheen ?? 0.0,
          ...(finishOpt.sheen ? { sheenColor: new THREE.Color(0xe0e7ff) } : {}),
          iridescence: finishOpt.iridescence ?? 0.0,
          iridescenceIOR: 1.6,
        });
    shared.bodyPaintCache.set(paintKey, bodyPaintMat);
  }

  const carbonTrimMat = shared.carbonTrimMat;

  const glassKey = `${tintOpt.id}|${litePbr ? 'L' : 'F'}`;
  let glassMat = shared.glassCache.get(glassKey);
  if (!glassMat) {
    glassMat = litePbr
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(tintOpt.hex),
          metalness: 0.68,
          roughness: 0.08,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tintOpt.hex),
          metalness: 0.15,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          transparent: true,
          opacity: tintOpt.opacity,
          reflectivity: 0.95,
          depthWrite: false,
        });
    shared.glassCache.set(glassKey, glassMat);
  }

  const chromeMat = shared.chromeMat;
  const engineMat = shared.engineMat;

  let rimMat = shared.rimCache.get(rimColorOpt.id);
  if (!rimMat) {
    rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(rimColorOpt.hex),
      metalness: rimColorOpt.metalness,
      roughness: rimColorOpt.roughness,
    });
    shared.rimCache.set(rimColorOpt.id, rimMat);
  }

  let wheelMetalMat = shared.wheelMetalCache.get(rimColorOpt.id);
  if (!wheelMetalMat) {
    wheelMetalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      metalness: Math.max(0.75, rimColorOpt.metalness),
      roughness: Math.min(0.26, rimColorOpt.roughness + 0.06),
    });
    shared.wheelMetalCache.set(rimColorOpt.id, wheelMetalMat);
  }

  let caliperMat = shared.caliperCache.get(caliperOpt.id);
  if (!caliperMat) {
    caliperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(caliperOpt.hex),
      metalness: 0.72,
      roughness: 0.28,
    });
    shared.caliperCache.set(caliperOpt.id, caliperMat);
  }

  const tireMat = shared.tireMat;
  const interiorMat = shared.interiorMat;
  const headlightMat = shared.headlightMat;
  const headlightLedMat = shared.headlightLedMat;

  const brakeLightMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    }),
  );

  const decalMat =
    options.colorId === 'blanco-perla' || options.colorId === 'plateado-mercurio'
      ? shared.decalDarkMat
      : shared.decalLightMat;

  // Sombra de contacto suave en el suelo
  const shadowGeo = trackRes(new THREE.CircleGeometry(d.width * 0.75, 20));
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.scale(1, 1, d.length / d.width);
  const contactShadow = new THREE.Mesh(shadowGeo, shared.shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Grupo de carrocería suspendida con cabeceo e inclinación
  const chassisTiltGroup = new THREE.Group();
  root.add(chassisTiltGroup);

  const halfLen = d.length * 0.5;
  const halfWid = d.width * 0.5;
  const groundClearance = Math.max(0.16, d.wheelRadius * 0.44);
  const beltHeight = groundClearance + d.height * 0.44;
  const hoodHeight = beltHeight - d.hoodSlope * 0.45;
  const roofY = groundClearance + d.height;

  // Determinar arquitectura visual central
  const isSupercar = def.archetype === 'italian_supercar' || def.archetype === 'hypercar';
  const isMuscle = def.archetype === 'muscle_v8';
  // Coupe / GT / Sedan / Hatch / JDM
  const isCoupe = !isSupercar && !isMuscle;

  let bodyExtrudeWidth = d.width * 0.86;

  // ==========================================
  // 2. CONSTRUCCIÓN DE LA CARROCERÍA SEGÚN ARQUITECTURA
  // ==========================================

  if (isSupercar) {
    // -------------------------------------------------------------
    // SUPERAUTO EXÓTICO (Cuña extrema de motor central italiano)
    // -------------------------------------------------------------
    const bodyShape = new THREE.Shape();
    const noseY = groundClearance + 0.11;
    const tailY = groundClearance + 0.24;

    bodyShape.moveTo(-halfLen + 0.12, tailY);
    bodyShape.lineTo(halfLen - 0.2, noseY - 0.02);
    bodyShape.lineTo(halfLen, noseY + 0.11);
    bodyShape.lineTo(halfLen - 0.22, hoodHeight - 0.1);
    bodyShape.lineTo(halfLen * 0.28, beltHeight - 0.05); // Morro afilado hacia adelante
    bodyShape.lineTo(-halfLen * 0.36, beltHeight + 0.06); // Caída hacia motor trasero
    bodyShape.lineTo(-halfLen + 0.06, beltHeight + 0.03);
    bodyShape.lineTo(-halfLen, tailY + 0.18);
    bodyShape.closePath();

    bodyExtrudeWidth = d.width * 0.88;
    const bodyGeo = trackRes(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: bodyExtrudeWidth,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.06,
        bevelSegments: 3,
      }),
    );
    bodyGeo.translate(0, 0, -bodyExtrudeWidth * 0.5);
    bodyGeo.rotateY(-Math.PI / 2);

    const lowerBodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
    lowerBodyMesh.castShadow = castShadow;
    lowerBodyMesh.receiveShadow = true;
    chassisTiltGroup.add(lowerBodyMesh);

    // Morro afilado (shark nose) central
    const noseGeo = trackRes(new THREE.ConeGeometry(0.36, 0.58, 4));
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.rotateZ(Math.PI / 4);
    const noseMesh = new THREE.Mesh(noseGeo, bodyPaintMat);
    noseMesh.position.set(0, noseY + 0.06, halfLen - 0.05);
    chassisTiltGroup.add(noseMesh);

    // Extractores de aire de capó (twin nostrils) en fibra de carbono
    const nostrilGeo = trackRes(new THREE.BoxGeometry(0.26, 0.03, 0.44));
    for (const sx of [-0.34, 0.34]) {
      const nostril = new THREE.Mesh(nostrilGeo, carbonTrimMat);
      nostril.position.set(sx, hoodHeight - 0.05, halfLen * 0.48);
      nostril.rotation.x = 0.22;
      chassisTiltGroup.add(nostril);
    }

    // Cabina burbuja adelantada (cab-forward canopy)
    const cabinLen = d.length * 0.44;
    const cabinShiftZ = 0.22;
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-cabinLen * 0.58, beltHeight - 0.06);
    cabinShape.lineTo(cabinLen * 0.56, beltHeight - 0.06);
    cabinShape.lineTo(cabinLen * 0.18, roofY - 0.03);
    cabinShape.lineTo(-cabinLen * 0.24, roofY - 0.03);
    cabinShape.closePath();

    const cabinWidth = d.width * 0.7;
    const cabinGeo = trackRes(
      new THREE.ExtrudeGeometry(cabinShape, {
        depth: cabinWidth,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.05,
        bevelSegments: 2,
      }),
    );
    cabinGeo.translate(0, 0, -cabinWidth * 0.5);
    cabinGeo.rotateY(-Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
    cabinMesh.position.z = cabinShiftZ;
    chassisTiltGroup.add(cabinMesh);

    // Techo carbono / pintura sobre cabina
    const roofTopLen = cabinLen * 0.42;
    const roofGeo = trackRes(new THREE.BoxGeometry(cabinWidth * 0.92, 0.05, roofTopLen));
    const roofMat = options.decalId === 'techo-oscuro' ? carbonTrimMat : bodyPaintMat;
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, roofY + 0.02, cabinShiftZ - cabinLen * 0.04);
    chassisTiltGroup.add(roofMesh);

    // TOMAS DE AIRE LATERALES PROFUNDAS (Side radiator scoops)
    const scoopGeo = trackRes(new THREE.BoxGeometry(0.18, 0.32, 0.65));
    const scoopIntakeGeo = trackRes(new THREE.BoxGeometry(0.12, 0.24, 0.48));
    for (const side of [-1, 1]) {
      // Cavidad exterior esculpida
      const scoop = new THREE.Mesh(scoopGeo, bodyPaintMat);
      scoop.position.set(side * (halfWid - 0.08), groundClearance + 0.28, -halfLen * 0.08);
      scoop.rotation.y = side * 0.16;
      chassisTiltGroup.add(scoop);

      // Rejilla interna de admisión oscura
      const intake = new THREE.Mesh(scoopIntakeGeo, carbonTrimMat);
      intake.position.set(side * (halfWid - 0.04), groundClearance + 0.28, -halfLen * 0.06);
      intake.rotation.y = side * 0.16;
      chassisTiltGroup.add(intake);
    }

    // CUBIERTA TRASERA DEL MOTOR CENTRAL CON COLECTORES V10 SIMULADOS
    const engineDeckGeo = trackRes(new THREE.BoxGeometry(d.width * 0.62, 0.08, d.length * 0.28));
    const engineDeck = new THREE.Mesh(engineDeckGeo, carbonTrimMat);
    engineDeck.position.set(0, beltHeight + 0.04, -halfLen * 0.42);
    chassisTiltGroup.add(engineDeck);

    // Colectores de admisión metálicos expuestos bajo lamas
    const manifoldBankGeo = trackRes(new THREE.CylinderGeometry(0.04, 0.04, 0.58, 8));
    manifoldBankGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const manifold = new THREE.Mesh(manifoldBankGeo, engineMat);
      manifold.position.set(side * 0.16, beltHeight + 0.09, -halfLen * 0.42);
      chassisTiltGroup.add(manifold);
    }
    // Lamas aerodinámicas de refrigeración sobre el motor
    const louverGeo = trackRes(new THREE.BoxGeometry(d.width * 0.52, 0.02, 0.06));
    for (let l = 0; l < 4; l += 1) {
      const louver = new THREE.Mesh(louverGeo, glassMat);
      louver.position.set(0, beltHeight + 0.12, -halfLen * (0.28 + l * 0.07));
      louver.rotation.x = 0.25;
      chassisTiltGroup.add(louver);
    }

    // Faros afilados en flecha LED
    const arrowHlGeo = trackRes(new THREE.BoxGeometry(0.38, 0.08, 0.18));
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(arrowHlGeo, headlightLedMat);
      hl.position.set(side * (halfWid - 0.32), hoodHeight - 0.08, halfLen - 0.14);
      hl.rotation.y = side * 0.38;
      hl.rotation.z = -side * 0.1;
      chassisTiltGroup.add(hl);
    }

    // Luces traseras: tira continua LED horizontal de alta tecnología
    const rearBarGeo = trackRes(new THREE.BoxGeometry(d.width * 0.82, 0.08, 0.06));
    const rearBar = new THREE.Mesh(rearBarGeo, brakeLightMat);
    rearBar.position.set(0, beltHeight + 0.02, -halfLen - 0.02);
    chassisTiltGroup.add(rearBar);

    // Difusor cuádruple de competición con 4 aletas verticales
    const superDiffuserGeo = trackRes(new THREE.BoxGeometry(d.width * 0.9, 0.18, 0.32));
    const superDiffuser = new THREE.Mesh(superDiffuserGeo, carbonTrimMat);
    superDiffuser.position.set(0, groundClearance + 0.06, -halfLen + 0.06);
    chassisTiltGroup.add(superDiffuser);

    const strakeGeo = trackRes(new THREE.BoxGeometry(0.04, 0.16, 0.28));
    for (const sx of [-0.62, -0.22, 0.22, 0.62]) {
      const strake = new THREE.Mesh(strakeGeo, carbonTrimMat);
      strake.position.set(sx, groundClearance + 0.05, -halfLen + 0.08);
      chassisTiltGroup.add(strake);
    }

    // Escapes altos dobles o cuádruples centrales
    const pipeGeo = trackRes(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10));
    pipeGeo.rotateX(Math.PI / 2);
    for (const px of [-0.22, -0.07, 0.07, 0.22]) {
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(px, groundClearance + 0.24, -halfLen - 0.04);
      chassisTiltGroup.add(pipe);
    }
  } else if (isMuscle) {
    // -------------------------------------------------------------
    // MUSCLE CAR AMERICANO (Cuerpo robusto, scoop elevado, faros 4x)
    // -------------------------------------------------------------
    const bodyShape = new THREE.Shape();
    const noseY = groundClearance + 0.16;
    const tailY = groundClearance + 0.26;

    bodyShape.moveTo(-halfLen + 0.06, tailY);
    bodyShape.lineTo(halfLen - 0.08, noseY);
    bodyShape.lineTo(halfLen, noseY + 0.26); // Frente vertical imponente
    bodyShape.lineTo(halfLen - 0.08, hoodHeight + 0.04);
    bodyShape.lineTo(halfLen * 0.26, beltHeight + 0.04); // Capó largo y plano
    bodyShape.lineTo(-halfLen * 0.44, beltHeight + 0.05); // Hombros anchos traseros
    bodyShape.lineTo(-halfLen + 0.04, beltHeight + 0.06);
    bodyShape.lineTo(-halfLen, tailY + 0.22);
    bodyShape.closePath();

    bodyExtrudeWidth = d.width * 0.88;
    const bodyGeo = trackRes(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: bodyExtrudeWidth,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2,
      }),
    );
    bodyGeo.translate(0, 0, -bodyExtrudeWidth * 0.5);
    bodyGeo.rotateY(-Math.PI / 2);

    const lowerBodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
    lowerBodyMesh.castShadow = castShadow;
    lowerBodyMesh.receiveShadow = true;
    chassisTiltGroup.add(lowerBodyMesh);

    // TOMA DE AIRE ELEVADA EN EL CAPÓ (Cowl-induction / Shaker scoop)
    const scoopGeo = trackRes(new THREE.BoxGeometry(0.48, 0.12, 0.72));
    const scoopMesh = new THREE.Mesh(scoopGeo, carbonTrimMat);
    scoopMesh.position.set(0, hoodHeight + 0.1, halfLen * 0.44);
    scoopMesh.rotation.x = -0.06;
    chassisTiltGroup.add(scoopMesh);

    // Rejilla frontal del scoop
    const scoopVentGeo = trackRes(new THREE.BoxGeometry(0.44, 0.06, 0.08));
    const scoopVent = new THREE.Mesh(scoopVentGeo, chromeMat);
    scoopVent.position.set(0, hoodHeight + 0.1, halfLen * 0.44 + 0.36);
    chassisTiltGroup.add(scoopVent);

    // Cabina fastback muscular con pilares C anchos
    const cabinLen = d.length * 0.48;
    const cabinShiftZ = -0.12;
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-cabinLen * 0.58, beltHeight - 0.04);
    cabinShape.lineTo(cabinLen * 0.54, beltHeight - 0.04);
    cabinShape.lineTo(cabinLen * 0.22, roofY);
    cabinShape.lineTo(-cabinLen * 0.36, roofY);
    cabinShape.closePath();

    const cabinWidth = d.width * 0.74;
    const cabinGeo = trackRes(
      new THREE.ExtrudeGeometry(cabinShape, {
        depth: cabinWidth,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.05,
        bevelSegments: 2,
      }),
    );
    cabinGeo.translate(0, 0, -cabinWidth * 0.5);
    cabinGeo.rotateY(-Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
    cabinMesh.position.z = cabinShiftZ;
    chassisTiltGroup.add(cabinMesh);

    // Techo muscular
    const roofTopLen = cabinLen * 0.52;
    const roofGeo = trackRes(new THREE.BoxGeometry(cabinWidth * 0.94, 0.06, roofTopLen));
    const roofMat = options.decalId === 'techo-oscuro' ? carbonTrimMat : bodyPaintMat;
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, roofY + 0.03, cabinShiftZ - cabinLen * 0.05);
    chassisTiltGroup.add(roofMesh);

    // PARRILLA FRONTAL ANCHA Y PROFUNDA RECESADA
    const grilleBoxGeo = trackRes(new THREE.BoxGeometry(d.width * 0.86, 0.26, 0.12));
    const grilleBox = new THREE.Mesh(grilleBoxGeo, carbonTrimMat);
    grilleBox.position.set(0, groundClearance + 0.26, halfLen + 0.01);
    chassisTiltGroup.add(grilleBox);

    // 4 FAROS REDONDOS HALO (Twin circular lamps on each side)
    const haloGeo = trackRes(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14));
    haloGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      for (const offset of [0.48, 0.72]) {
        const lamp = new THREE.Mesh(haloGeo, headlightMat);
        lamp.position.set(side * (halfWid * offset), groundClearance + 0.26, halfLen + 0.06);
        chassisTiltGroup.add(lamp);

        // Anillo cromado de bisel
        const ringGeo = trackRes(new THREE.TorusGeometry(0.11, 0.02, 8, 16));
        const ring = new THREE.Mesh(ringGeo, chromeMat);
        ring.position.set(side * (halfWid * offset), groundClearance + 0.26, halfLen + 0.07);
        chassisTiltGroup.add(ring);
      }
    }

    // Luces traseras horizontales triples
    const muscleTailGeo = trackRes(new THREE.BoxGeometry(0.38, 0.14, 0.08));
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(muscleTailGeo, brakeLightMat);
      tl.position.set(side * (halfWid - 0.36), beltHeight - 0.04, -halfLen - 0.02);
      chassisTiltGroup.add(tl);
    }

    // Salidas de escape gruesas cromadas dobles o cuádruples
    const pipeGeo = trackRes(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 12));
    pipeGeo.rotateX(Math.PI / 2);
    for (const px of [-0.64, -0.46, 0.46, 0.64]) {
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(px, groundClearance + 0.07, -halfLen - 0.06);
      chassisTiltGroup.add(pipe);
    }
  } else {
    // -------------------------------------------------------------
    // COUPÉ DEPORTIVO ALEMÁN / GT (Capó largo, cabina compacta)
    // -------------------------------------------------------------
    const bodyShape = new THREE.Shape();
    const noseY = groundClearance + 0.14;
    const tailY = groundClearance + 0.22;

    bodyShape.moveTo(-halfLen + 0.08, tailY);
    bodyShape.lineTo(halfLen - 0.12, noseY);
    bodyShape.lineTo(halfLen, noseY + 0.2);
    bodyShape.lineTo(halfLen - 0.18, hoodHeight);
    bodyShape.lineTo(halfLen * 0.3, beltHeight);
    bodyShape.lineTo(-halfLen * 0.45, beltHeight + 0.03);
    bodyShape.lineTo(-halfLen + 0.06, beltHeight + 0.01);
    bodyShape.lineTo(-halfLen, tailY + 0.2);
    bodyShape.closePath();

    bodyExtrudeWidth = d.width * 0.86;
    const bodyGeo = trackRes(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: bodyExtrudeWidth,
        bevelEnabled: true,
        bevelThickness: 0.09,
        bevelSize: 0.06,
        bevelSegments: 3,
      }),
    );
    bodyGeo.translate(0, 0, -bodyExtrudeWidth * 0.5);
    bodyGeo.rotateY(-Math.PI / 2);

    const lowerBodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
    lowerBodyMesh.castShadow = castShadow;
    lowerBodyMesh.receiveShadow = true;
    chassisTiltGroup.add(lowerBodyMesh);

    // Nervaduras longitudinales esculpidas sobre el capó
    const bulgeGeo = trackRes(new THREE.BoxGeometry(0.12, 0.04, d.length * 0.35));
    for (const sx of [-0.3, 0.3]) {
      const bulge = new THREE.Mesh(bulgeGeo, bodyPaintMat);
      bulge.position.set(sx, hoodHeight + 0.02, halfLen * 0.46);
      bulge.rotation.x = d.hoodSlope * 0.6;
      chassisTiltGroup.add(bulge);
    }

    // Cabina acristalada con línea Hofmeister kink deportiva
    const cabinLen = d.length * d.cabinLengthRatio;
    const cabinShiftZ = -0.14;
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-cabinLen * 0.56, beltHeight - 0.05);
    cabinShape.lineTo(cabinLen * 0.56, beltHeight - 0.05);
    cabinShape.lineTo(cabinLen * 0.24, roofY);
    cabinShape.lineTo(-cabinLen * 0.3, roofY);
    cabinShape.closePath();

    const cabinWidth = d.width * 0.72;
    const cabinGeo = trackRes(
      new THREE.ExtrudeGeometry(cabinShape, {
        depth: cabinWidth,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.05,
        bevelSegments: 2,
      }),
    );
    cabinGeo.translate(0, 0, -cabinWidth * 0.5);
    cabinGeo.rotateY(-Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
    cabinMesh.position.z = cabinShiftZ;
    chassisTiltGroup.add(cabinMesh);

    // Techo pintura / carbono
    const roofTopLen = cabinLen * 0.48;
    const roofGeo = trackRes(new THREE.BoxGeometry(cabinWidth * 0.94, 0.06, roofTopLen));
    const roofMat = options.decalId === 'techo-oscuro' ? carbonTrimMat : bodyPaintMat;
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, roofY + 0.03, cabinShiftZ - cabinLen * 0.03);
    chassisTiltGroup.add(roofMesh);

    // PARRILLA FRONTAL DEPORTIVA DE DOBLE TRAPECIO
    const grilleGeo = trackRes(new THREE.BoxGeometry(0.34, 0.18, 0.06));
    for (const sx of [-0.22, 0.22]) {
      const grille = new THREE.Mesh(grilleGeo, carbonTrimMat);
      grille.position.set(sx, groundClearance + 0.2, halfLen + 0.02);
      chassisTiltGroup.add(grille);
    }

    // FAROS DELANTEROS LED DUAL PROJECTOR
    const headlightGeo = trackRes(new THREE.BoxGeometry(0.36, 0.1, 0.12));
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(headlightGeo, headlightMat);
      hl.position.set(side * (halfWid - 0.34), hoodHeight - 0.06, halfLen - 0.08);
      hl.rotation.y = side * 0.22;
      chassisTiltGroup.add(hl);
    }

    // LUCES TRASERAS DE FRENO DINÁMICAS
    const tailLightGeo = trackRes(new THREE.BoxGeometry(0.44, 0.11, 0.09));
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(tailLightGeo, brakeLightMat);
      tl.position.set(side * (halfWid - 0.34), beltHeight - 0.08, -halfLen - 0.02);
      chassisTiltGroup.add(tl);
    }

    // Escapes deportivos integrados en el difusor
    const pipeGeo = trackRes(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10));
    pipeGeo.rotateX(Math.PI / 2);
    for (const px of [-0.48, 0.48]) {
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(px, groundClearance + 0.06, -halfLen - 0.05);
      chassisTiltGroup.add(pipe);
    }
  }

  // ==========================================
  // 3. DETALLE DE INTERIOR VISIBLE TRAS EL CRISTAL
  // ==========================================
  // Asientos deportivos con cabeceros
  const seatGeo = trackRes(new THREE.BoxGeometry(0.32, 0.38, 0.26));
  const headrestGeo = trackRes(new THREE.BoxGeometry(0.2, 0.18, 0.16));
  const cabinCenterZ = isSupercar ? 0.2 : isMuscle ? -0.1 : -0.12;

  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(seatGeo, interiorMat);
    seat.position.set(side * 0.34, groundClearance + 0.28, cabinCenterZ - 0.05);
    const headrest = new THREE.Mesh(headrestGeo, interiorMat);
    headrest.position.set(side * 0.34, groundClearance + 0.52, cabinCenterZ - 0.05);
    chassisTiltGroup.add(seat, headrest);
  }

  // Volante deportivo de tres radios
  const wheelRimGeo = trackRes(new THREE.TorusGeometry(0.14, 0.022, 8, 16));
  const wheelHubGeo = trackRes(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8));
  wheelHubGeo.rotateX(Math.PI / 2);
  const steeringWheel = new THREE.Mesh(wheelRimGeo, interiorMat);
  steeringWheel.position.set(0.34, groundClearance + 0.44, cabinCenterZ + 0.34);
  steeringWheel.rotation.x = -0.35;
  const wheelHub = new THREE.Mesh(wheelHubGeo, chromeMat);
  steeringWheel.add(wheelHub);
  chassisTiltGroup.add(steeringWheel);

  // ==========================================
  // 4. GUARDABARROS, SPLITTER, FALDONES Y DIFUSOR
  // ==========================================
  const wheelZFront = d.wheelbase * 0.5;
  const wheelZRear = -d.wheelbase * 0.5;

  // Splitter frontal en carbono
  const splitterGeo = trackRes(new THREE.BoxGeometry(d.width * 0.96, 0.07, 0.42));
  const splitter = new THREE.Mesh(splitterGeo, carbonTrimMat);
  splitter.position.set(0, groundClearance - 0.02, halfLen - 0.12);
  chassisTiltGroup.add(splitter);

  // Faldones laterales aerodinámicos
  const skirtGeo = trackRes(new THREE.BoxGeometry(0.14, 0.11, d.wheelbase - d.wheelRadius * 1.8));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirt.position.set(side * (halfWid - 0.05), groundClearance + 0.02, 0);
    chassisTiltGroup.add(skirt);
  }

  // Difusor base trasero (si no es supercar que ya tiene el suyo)
  if (!isSupercar) {
    const diffuserGeo = trackRes(new THREE.BoxGeometry(d.width * 0.88, 0.16, 0.24));
    const diffuser = new THREE.Mesh(diffuserGeo, carbonTrimMat);
    diffuser.position.set(0, groundClearance + 0.05, -halfLen + 0.04);
    chassisTiltGroup.add(diffuser);
  }

  // Espejos retrovisores aerodinámicos
  const mirrorGeo = trackRes(new THREE.BoxGeometry(0.22, 0.11, 0.16));
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
    mirror.position.set(side * (halfWid + 0.04), beltHeight + 0.12, cabinCenterZ + 0.38);
    chassisTiltGroup.add(mirror);
  }

  // ==========================================
  // 5. ALERÓN TRASERO MODULAR
  // ==========================================
  const chosenSpoiler = spoilerOpt.id;

  if (chosenSpoiler !== 'sin_aleron') {
    if (chosenSpoiler === 'lip') {
      // Lip discreto de carbono
      const lipGeo = trackRes(new THREE.BoxGeometry(d.width * 0.86, 0.08, 0.2));
      const lip = new THREE.Mesh(lipGeo, carbonTrimMat);
      lip.position.set(0, beltHeight + 0.07, -halfLen + 0.14);
      lip.rotation.x = 0.24;
      chassisTiltGroup.add(lip);
    } else if (chosenSpoiler === 'cola_pato') {
      // Ducktail agresivo levantado
      const duckGeo = trackRes(new THREE.BoxGeometry(d.width * 0.88, 0.2, 0.24));
      const duck = new THREE.Mesh(duckGeo, bodyPaintMat);
      duck.position.set(0, beltHeight + 0.12, -halfLen + 0.14);
      duck.rotation.x = 0.42;
      chassisTiltGroup.add(duck);
    } else if (chosenSpoiler === 'aleta_tiburon') {
      // Aleta central vertical de competición
      const finGeo = trackRes(new THREE.BoxGeometry(0.04, 0.32, d.length * 0.42));
      const fin = new THREE.Mesh(finGeo, carbonTrimMat);
      fin.position.set(0, roofY + 0.04, -halfLen * 0.22);
      chassisTiltGroup.add(fin);
    } else if (chosenSpoiler === 'gt_ala' || (chosenSpoiler === 'serie' && isSupercar)) {
      // Gran ala GT de carbono con dos pilares y derivas laterales
      const wingY = beltHeight + 0.36;
      const wingSpan = d.width * 0.98;
      const wingGeo = trackRes(new THREE.BoxGeometry(wingSpan, 0.06, 0.34));
      const wing = new THREE.Mesh(wingGeo, carbonTrimMat);
      wing.position.set(0, wingY, -halfLen + 0.18);
      wing.rotation.x = 0.15;
      chassisTiltGroup.add(wing);

      const pylonGeo = trackRes(new THREE.BoxGeometry(0.06, wingY - beltHeight + 0.04, 0.18));
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(pylonGeo, carbonTrimMat);
        pylon.position.set(side * 0.44, (wingY + beltHeight) * 0.5, -halfLen + 0.18);
        chassisTiltGroup.add(pylon);

        const endplateGeo = trackRes(new THREE.BoxGeometry(0.05, 0.24, 0.44));
        const endplate = new THREE.Mesh(endplateGeo, bodyPaintMat);
        endplate.position.set(side * (wingSpan * 0.5), wingY, -halfLen + 0.18);
        chassisTiltGroup.add(endplate);
      }
    } else if (chosenSpoiler === 'serie' && isMuscle) {
      // Spoiler ducktail integrado serie muscle
      const muscleLipGeo = trackRes(new THREE.BoxGeometry(d.width * 0.88, 0.15, 0.22));
      const muscleLip = new THREE.Mesh(muscleLipGeo, bodyPaintMat);
      muscleLip.position.set(0, beltHeight + 0.08, -halfLen + 0.12);
      muscleLip.rotation.x = 0.32;
      chassisTiltGroup.add(muscleLip);
    } else if (chosenSpoiler === 'serie') {
      // Spoiler sport coupé de fábrica
      const sportWingGeo = trackRes(new THREE.BoxGeometry(d.width * 0.88, 0.06, 0.26));
      const sportWing = new THREE.Mesh(sportWingGeo, carbonTrimMat);
      sportWing.position.set(0, beltHeight + 0.2, -halfLen + 0.16);
      sportWing.rotation.x = 0.12;
      chassisTiltGroup.add(sportWing);

      const pylonGeo = trackRes(new THREE.BoxGeometry(0.05, 0.18, 0.12));
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(pylonGeo, carbonTrimMat);
        pylon.position.set(side * 0.38, beltHeight + 0.1, -halfLen + 0.16);
        chassisTiltGroup.add(pylon);
      }
    }
  }

  // ==========================================
  // 6. CALCOMANÍAS Y ADHESIVOS
  // ==========================================
  if (options.decalId === 'franja-doble') {
    const stripeGeo = trackRes(new THREE.BoxGeometry(0.18, 0.02, d.length * 0.72));
    for (const sx of [-0.16, 0.16]) {
      const stripe = new THREE.Mesh(stripeGeo, decalMat);
      stripe.position.set(sx, beltHeight + 0.03, halfLen * 0.2);
      chassisTiltGroup.add(stripe);
    }
  } else if (options.decalId === 'lateral-gt') {
    const sideStripeGeo = trackRes(new THREE.BoxGeometry(0.03, 0.12, d.wheelbase * 0.82));
    for (const side of [-1, 1]) {
      const st = new THREE.Mesh(sideStripeGeo, decalMat);
      st.position.set(side * (bodyExtrudeWidth * 0.5 + 0.06), groundClearance + 0.24, 0);
      chassisTiltGroup.add(st);
    }
  } else if (options.decalId === 'numero-pro') {
    const badgeTex = getNumberDecalTexture(String(options.raceNumber ?? 1).padStart(2, '0'));
    const badgeMat = trackRes(new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true }));
    const badgeGeo = trackRes(new THREE.PlaneGeometry(0.56, 0.56));
    const hoodBadge = new THREE.Mesh(badgeGeo, badgeMat);
    hoodBadge.rotation.x = -Math.PI / 2 + d.hoodSlope * 0.55;
    hoodBadge.position.set(0, hoodHeight + 0.05, halfLen * 0.46);
    chassisTiltGroup.add(hoodBadge);
  } else if (options.decalId === 'geometria-cyber') {
    // Patrón geométrico angular de líneas vectoriales en laterales
    const cyberGeo = trackRes(new THREE.BoxGeometry(0.04, 0.05, 0.9));
    for (const side of [-1, 1]) {
      const cyb1 = new THREE.Mesh(cyberGeo, decalMat);
      cyb1.position.set(side * (bodyExtrudeWidth * 0.5 + 0.06), groundClearance + 0.32, 0.1);
      cyb1.rotation.x = 0.25;
      const cyb2 = new THREE.Mesh(cyberGeo, decalMat);
      cyb2.position.set(side * (bodyExtrudeWidth * 0.5 + 0.06), groundClearance + 0.22, -0.2);
      cyb2.rotation.x = -0.2;
      chassisTiltGroup.add(cyb1, cyb2);
    }
  } else if (options.decalId === 'capo-carbono') {
    // Capó en fibra de carbono oscura contrastante
    const carbonHoodGeo = trackRes(new THREE.BoxGeometry(d.width * 0.72, 0.02, d.length * 0.36));
    const carbonHood = new THREE.Mesh(carbonHoodGeo, carbonTrimMat);
    carbonHood.position.set(0, hoodHeight + 0.03, halfLen * 0.44);
    carbonHood.rotation.x = d.hoodSlope * 0.5;
    chassisTiltGroup.add(carbonHood);
  }

  // ==========================================
  // 7. LLAMAS DE TURBO Y DESTELLOS DE DERRAPE
  // ==========================================
  const boostFlameGroup = new THREE.Group();
  boostFlameGroup.userData.skipMerge = true;
  boostFlameGroup.visible = false;
  const flameOuterGeo = trackRes(new THREE.ConeGeometry(0.12, 0.8, 10));
  flameOuterGeo.rotateX(-Math.PI / 2);
  const flameMat = shared.flameMat;
  const flameInnerGeo = trackRes(new THREE.ConeGeometry(0.065, 0.5, 8));
  flameInnerGeo.rotateX(-Math.PI / 2);
  const flameInnerMat = shared.flameInnerMat;

  const flameOffsets = isSupercar
    ? [-0.22, -0.07, 0.07, 0.22]
    : isMuscle
      ? [-0.64, -0.46, 0.46, 0.64]
      : [-0.48, 0.48];
  const flameY = isSupercar ? groundClearance + 0.24 : groundClearance + 0.06;

  for (const px of flameOffsets) {
    const outer = new THREE.Mesh(flameOuterGeo, flameMat);
    outer.position.set(px, flameY, -halfLen - 0.52);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.set(px, flameY, -halfLen - 0.38);
    boostFlameGroup.add(outer, inner);
  }
  mergeStaticGroupByMaterial(boostFlameGroup, disposables);
  chassisTiltGroup.add(boostFlameGroup);

  // Destellos de derrape compartiendo materiales sin mutaciones por frame
  const driftGlowMat = shared.driftTierMats[0];
  const driftGlowLeft = new THREE.Mesh(shared.glowGeo, driftGlowMat);
  const driftGlowRight = new THREE.Mesh(shared.glowGeo, driftGlowMat);
  driftGlowLeft.position.set(d.trackWidth * 0.5, 0.14, wheelZRear - 0.2);
  driftGlowRight.position.set(-d.trackWidth * 0.5, 0.14, wheelZRear - 0.2);
  driftGlowLeft.visible = false;
  driftGlowRight.visible = false;
  root.add(driftGlowLeft, driftGlowRight);

  // ==========================================
  // 8. RUEDAS CON 6 ESTILOS DE LLANTA Y CÁLIPERS ESTACIONARIOS (2 DRAW CALLS POR RUEDA)
  // ==========================================
  const spokeStyle = rimStyleOpt.id;
  const colDisc = new THREE.Color(0x94a3b8);
  const colHub = new THREE.Color(0xe2e8f0);
  const colRim = new THREE.Color(rimColorOpt.hex);

  const createWheelAssembly = (isRear: boolean, isLeft: boolean): THREE.Group => {
    const wg = new THREE.Group();
    const wheelWidth = isRear && isMuscle ? d.wheelWidth * 1.25 : d.wheelWidth;

    // 1. Neumático de perfil bajo (único draw call de goma)
    const tireGeo = trackRes(
      new THREE.CylinderGeometry(d.wheelRadius, d.wheelRadius, wheelWidth, 20),
    );
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    wg.add(tire);

    // 2. Conjunto metálico fusionado (disco + núcleo + aro + radios) con vertex colors = 1 draw call
    const metalParts: THREE.BufferGeometry[] = [];
    const pushMetalPart = (rawGeo: THREE.BufferGeometry, col: THREE.Color) => {
      metalParts.push(paintVertexColor(rawGeo, col));
      rawGeo.dispose();
    };

    const discGeo = new THREE.CylinderGeometry(d.wheelRadius * 0.72, d.wheelRadius * 0.72, 0.035, 14);
    discGeo.rotateZ(Math.PI / 2);
    discGeo.translate(isLeft ? -0.04 : 0.04, 0, 0);
    pushMetalPart(discGeo, colDisc);

    const rimRadius = d.wheelRadius * 0.68;
    const rimGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, wheelWidth + 0.015, 14);
    rimGeo.rotateZ(Math.PI / 2);
    pushMetalPart(rimGeo, colRim);

    const hubGeo = new THREE.CylinderGeometry(d.wheelRadius * 0.22, d.wheelRadius * 0.22, wheelWidth + 0.03, 10);
    hubGeo.rotateZ(Math.PI / 2);
    pushMetalPart(hubGeo, colHub);

    if (spokeStyle === 'multirradio') {
      for (let s = 0; s < 5; s += 1) {
        const spokeGeo = new THREE.BoxGeometry(wheelWidth + 0.02, rimRadius * 1.86, 0.04);
        spokeGeo.rotateX((s * Math.PI) / 5);
        pushMetalPart(spokeGeo, colRim);
      }
    } else if (spokeStyle === 'cinco-radios') {
      for (let s = 0; s < 5; s += 1) {
        const spokeGeo = new THREE.BoxGeometry(wheelWidth + 0.025, rimRadius * 1.88, 0.09);
        spokeGeo.rotateX((s * Math.PI * 2) / 5);
        pushMetalPart(spokeGeo, colRim);
      }
    } else if (spokeStyle === 'agresiva-estrella') {
      for (let i = 0; i < 5; i += 1) {
        const baseAngle = (i * Math.PI * 2) / 5;
        for (const vAngle of [-0.12, 0.12]) {
          const vSpokeGeo = new THREE.BoxGeometry(wheelWidth + 0.02, rimRadius * 0.94, 0.045);
          vSpokeGeo.rotateX(-(baseAngle + vAngle));
          vSpokeGeo.translate(
            0,
            (rimRadius * 0.46) * Math.cos(baseAngle + vAngle),
            (rimRadius * 0.46) * Math.sin(baseAngle + vAngle),
          );
          pushMetalPart(vSpokeGeo, colRim);
        }
      }
    } else if (spokeStyle === 'competicion-gt') {
      const turbofanDiscGeo = new THREE.CylinderGeometry(rimRadius * 0.92, rimRadius * 0.92, wheelWidth + 0.025, 16);
      turbofanDiscGeo.rotateZ(Math.PI / 2);
      pushMetalPart(turbofanDiscGeo, colRim);

      const slotGeo = trackRes(new THREE.BoxGeometry(wheelWidth + 0.03, 0.08, 0.04));
      for (let sl = 0; sl < 8; sl += 1) {
        const slot = new THREE.Mesh(slotGeo, carbonTrimMat);
        const angle = (sl * Math.PI * 2) / 8;
        slot.position.set(0, (rimRadius * 0.65) * Math.cos(angle), (rimRadius * 0.65) * Math.sin(angle));
        slot.rotation.x = -angle;
        wg.add(slot);
      }
    } else if (spokeStyle === 'clasica-dish') {
      const innerDishGeo = new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.55, wheelWidth + 0.01, 14);
      innerDishGeo.rotateZ(Math.PI / 2);
      pushMetalPart(innerDishGeo, colHub);

      for (let s = 0; s < 5; s += 1) {
        const spokeGeo = new THREE.BoxGeometry(wheelWidth * 0.6, rimRadius * 1.5, 0.08);
        spokeGeo.rotateX((s * Math.PI * 2) / 5);
        pushMetalPart(spokeGeo, colRim);
      }
    } else {
      for (let b = 0; b < 3; b += 1) {
        const bladeGeo = new THREE.BoxGeometry(wheelWidth + 0.03, rimRadius * 0.95, 0.16);
        const angle = (b * Math.PI * 2) / 3;
        bladeGeo.rotateZ(0.15);
        bladeGeo.rotateX(-angle);
        bladeGeo.translate(
          0,
          (rimRadius * 0.44) * Math.cos(angle),
          (rimRadius * 0.44) * Math.sin(angle),
        );
        pushMetalPart(bladeGeo, colRim);
      }
    }

    const mergedMetal = mergeGeometries(metalParts, false);
    for (const g of metalParts) g.dispose();
    if (mergedMetal) {
      trackRes(mergedMetal);
      wg.add(new THREE.Mesh(mergedMetal, wheelMetalMat));
    }

    if (wg.children.length > 2) {
      mergeStaticGroupByMaterial(wg, disposables);
    }
    return wg;
  };

  // Fusionar submallas estáticas de la carrocería por material para reducir drásticamente draw calls
  mergeStaticGroupByMaterial(chassisTiltGroup, disposables);

  // Cálipers estacionarios (no giran con la rueda): delanteros en pivotes de dirección, traseros fusionados en raíz
  const caliperGeo = trackRes(new THREE.BoxGeometry(0.065, 0.16, 0.24));

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(d.trackWidth * 0.5, d.wheelRadius, wheelZFront);
  const wheelFL = createWheelAssembly(false, true);
  const caliperFL = new THREE.Mesh(caliperGeo, caliperMat);
  caliperFL.position.set(-0.04, d.wheelRadius * 0.42, 0);
  caliperFL.rotation.z = 0.2;
  frontLeftPivot.add(wheelFL, caliperFL);
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-d.trackWidth * 0.5, d.wheelRadius, wheelZFront);
  const wheelFR = createWheelAssembly(false, false);
  const caliperFR = new THREE.Mesh(caliperGeo, caliperMat);
  caliperFR.position.set(0.04, d.wheelRadius * 0.42, 0);
  caliperFR.rotation.z = -0.2;
  frontRightPivot.add(wheelFR, caliperFR);
  root.add(frontRightPivot);

  const wheelRL = createWheelAssembly(true, true);
  wheelRL.position.set(d.trackWidth * 0.5, d.wheelRadius, wheelZRear);
  root.add(wheelRL);

  const wheelRR = createWheelAssembly(true, false);
  wheelRR.position.set(-d.trackWidth * 0.5, d.wheelRadius, wheelZRear);
  root.add(wheelRR);

  const rearCaliperGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const isLeft = side === 1;
    const g = caliperGeo.clone();
    g.rotateZ(isLeft ? 0.2 : -0.2);
    g.translate(side * d.trackWidth * 0.5 + (isLeft ? -0.04 : 0.04), d.wheelRadius * 1.42, wheelZRear);
    rearCaliperGeos.push(g);
  }
  const mergedRearCalipers = mergeGeometries(rearCaliperGeos, false);
  for (const g of rearCaliperGeos) g.dispose();
  if (mergedRearCalipers) {
    root.add(new THREE.Mesh(trackRes(mergedRearCalipers), caliperMat));
  }

  return {
    root,
    chassisTiltGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [wheelFL, wheelFR, wheelRL, wheelRR],
    brakeLightMat,
    boostFlameGroup,
    driftGlowLeft,
    driftGlowRight,
    dispose: () => {
      for (const r of disposables) {
        r.dispose();
      }
    },
  };
}
