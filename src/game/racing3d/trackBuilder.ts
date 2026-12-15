import * as THREE from 'three';
import {
  getSample3DAtProgress,
  type Racing3DTrackDefinition,
  type TrackPropSeed,
  type TrackSample3D,
} from '../../shared/racing3d/tracks.ts';
import type { Racing3DGraphicsQuality } from '../../shared/racing3d/types.ts';
import {
  getBoostPadTexture,
  getCheckeredBannerTexture,
  getCurbTexture,
  getGroundTexture,
  getRampTexture,
  getRoadSurfaceTexture,
  getSkyDomeTexture,
} from './textures.ts';

export interface BuiltTrackSceneHandles {
  group: THREE.Group;
  boostMeshes: THREE.Mesh[];
  waterMesh: THREE.Mesh | null;
  dispose: () => void;
}

function buildRibbonStripGeometry(
  samples: readonly TrackSample3D[],
  offsetLeftFn: (s: TrackSample3D) => number,
  offsetRightFn: (s: TrackSample3D) => number,
  yLift = 0,
  uvRepeatPerSample = 0.25,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const normals = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i += 1) {
    const s = samples[i % n];
    const offL = offsetLeftFn(s);
    const offR = offsetRightFn(s);

    const lx = s.x + s.rx * offL + s.nx * yLift;
    const ly = s.y + s.ry * offL + s.ny * yLift;
    const lz = s.z + s.rz * offL + s.nz * yLift;

    const rx = s.x + s.rx * offR + s.nx * yLift;
    const ry = s.y + s.ry * offR + s.ny * yLift;
    const rz = s.z + s.rz * offR + s.nz * yLift;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = ly;
    positions[vi * 3 + 2] = lz;
    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = ry;
    positions[(vi + 1) * 3 + 2] = rz;

    normals[vi * 3] = s.nx;
    normals[vi * 3 + 1] = s.ny;
    normals[vi * 3 + 2] = s.nz;
    normals[(vi + 1) * 3] = s.nx;
    normals[(vi + 1) * 3 + 1] = s.ny;
    normals[(vi + 1) * 3 + 2] = s.nz;

    const vCoord = i * uvRepeatPerSample;
    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < n) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildWallRibbonGeometry(
  samples: readonly TrackSample3D[],
  side: -1 | 1,
  wallHeight = 1.15,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i += 1) {
    const s = samples[i % n];
    const lat = side * (s.halfWidth + s.shoulderWidth);
    const bx = s.x + s.rx * lat;
    const by = s.y + s.ry * lat - 0.25;
    const bz = s.z + s.rz * lat;

    const tx = bx + s.nx * wallHeight;
    const ty = by + s.ny * wallHeight;
    const tz = bz + s.nz * wallHeight;

    const vi = i * 2;
    positions[vi * 3] = bx;
    positions[vi * 3 + 1] = by;
    positions[vi * 3 + 2] = bz;
    positions[(vi + 1) * 3] = tx;
    positions[(vi + 1) * 3 + 1] = ty;
    positions[(vi + 1) * 3 + 2] = tz;

    uvs[vi * 2] = i * 0.25;
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2] = i * 0.25;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < n) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      if (side === -1) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTrackScene3D(
  track: Racing3DTrackDefinition,
  quality: Racing3DGraphicsQuality,
): BuiltTrackSceneHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const group = new THREE.Group();
  const pal = track.palette;

  // 1. Domo de cielo procedural (sin archivos externos)
  const skyGeo = trackRes(new THREE.SphereGeometry(1250, 24, 16));
  const skyTex = getSkyDomeTexture(pal.skyTopHex, pal.skyHorizonHex, pal.isNight);
  const skyMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // 2. Terreno base y plano de agua/lava
  const groundTex = getGroundTexture(pal.groundHex, pal.groundAccentHex);
  const groundGeo = trackRes(new THREE.PlaneGeometry(2400, 2400));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = pal.waterOrLavaHex ? pal.waterLevelY - 1.4 : -0.6;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  let waterMesh: THREE.Mesh | null = null;
  if (pal.waterOrLavaHex) {
    const waterGeo = trackRes(new THREE.PlaneGeometry(2400, 2400));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(pal.waterOrLavaHex),
        emissive: pal.waterEmissiveHex ? new THREE.Color(pal.waterEmissiveHex) : new THREE.Color(0x000000),
        emissiveIntensity: pal.waterEmissiveHex ? 0.85 : 0,
        roughness: pal.waterEmissiveHex ? 0.45 : 0.16,
        metalness: pal.waterEmissiveHex ? 0.1 : 0.45,
      }),
    );
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = pal.waterLevelY;
    group.add(waterMesh);
  }

  // 3. Calzada principal 3D continua con peralte
  const primarySurface = track.samples[0].surface;
  const roadTex = getRoadSurfaceTexture(primarySurface, pal.asphaltHex, pal.asphaltStripeHex);
  const roadGeo = trackRes(
    buildRibbonStripGeometry(
      track.samples,
      (s) => -s.halfWidth,
      (s) => s.halfWidth,
      0.02,
      0.32,
    ),
  );
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: pal.isNight ? 0.42 : 0.78,
      metalness: pal.isNight ? 0.22 : 0.05,
    }),
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Parte inferior de calzada (visible desde abajo en puentes y saltos)
  const deckUnderGeo = trackRes(
    buildRibbonStripGeometry(
      track.samples,
      (s) => s.halfWidth + s.shoulderWidth,
      (s) => -(s.halfWidth + s.shoulderWidth),
      -0.45,
      0.2,
    ),
  );
  const deckUnderMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.15,
    }),
  );
  group.add(new THREE.Mesh(deckUnderGeo, deckUnderMat));

  // 4. Pianos laterales (kerbs) izquierdo y derecho
  const curbTex = getCurbTexture(pal.curbPrimaryHex, pal.curbSecondaryHex);
  const curbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );

  const leftCurbGeo = trackRes(
    buildRibbonStripGeometry(
      track.samples,
      (s) => -(s.halfWidth + s.shoulderWidth),
      (s) => -s.halfWidth,
      0.01,
      0.45,
    ),
  );
  const rightCurbGeo = trackRes(
    buildRibbonStripGeometry(
      track.samples,
      (s) => s.halfWidth,
      (s) => s.halfWidth + s.shoulderWidth,
      0.01,
      0.45,
    ),
  );
  const leftCurbMesh = new THREE.Mesh(leftCurbGeo, curbMat);
  const rightCurbMesh = new THREE.Mesh(rightCurbGeo, curbMat);
  leftCurbMesh.receiveShadow = true;
  rightCurbMesh.receiveShadow = true;
  group.add(leftCurbMesh, rightCurbMesh);

  // 5. Barreras laterales de contención
  const barrierMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.barrierHex),
      emissive: pal.isNight ? new THREE.Color(pal.accentHex) : new THREE.Color(0x000000),
      emissiveIntensity: pal.isNight ? 0.25 : 0,
      roughness: 0.5,
      metalness: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  const leftWallGeo = trackRes(buildWallRibbonGeometry(track.samples, -1, 1.05));
  const rightWallGeo = trackRes(buildWallRibbonGeometry(track.samples, 1, 1.05));
  group.add(new THREE.Mesh(leftWallGeo, barrierMat), new THREE.Mesh(rightWallGeo, barrierMat));

  // 6. Arco de Salida / Meta con bandera a cuadros y semáforo
  const startSample = getSample3DAtProgress(track.samples, 0);
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(startSample.x, startSample.y, startSample.z);
  gantryGroup.rotation.y = Math.atan2(startSample.tx, startSample.tz);

  const pillarGeo = trackRes(new THREE.BoxGeometry(1.1, 8.5, 1.1));
  const pillarMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 }),
  );
  const span = startSample.halfWidth * 2 + 2.2;

  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(span * 0.5, 4.25, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(-span * 0.5, 4.25, 0);

  const beamGeo = trackRes(new THREE.BoxGeometry(span + 1.4, 2.2, 1.3));
  const bannerMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: getCheckeredBannerTexture(),
      roughness: 0.4,
    }),
  );
  const beam = new THREE.Mesh(beamGeo, bannerMat);
  beam.position.set(0, 7.6, 0);

  // Línea blanca/cuadros sobre el asfalto
  const finishLineGeo = trackRes(new THREE.PlaneGeometry(startSample.halfWidth * 2, 2.6));
  finishLineGeo.rotateX(-Math.PI / 2);
  const finishLine = new THREE.Mesh(finishLineGeo, bannerMat);
  finishLine.position.set(0, 0.06, 0);

  gantryGroup.add(leftPillar, rightPillar, beam, finishLine);
  group.add(gantryGroup);

  // 7. Pilares de puentes y arcos de túneles
  const pierGeo = trackRes(new THREE.CylinderGeometry(1.1, 1.5, 1, 10));
  const pierMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.1 }),
  );
  const tunnelArchMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: track.id === 'isla-volcanica' ? 0x18181b : 0x1e293b,
      roughness: 0.78,
      metalness: 0.2,
      side: THREE.DoubleSide,
    }),
  );
  const tunnelLightMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: pal.isNight ? new THREE.Color(pal.accentHex) : 0xfef3c7,
    }),
  );

  for (let i = 0; i < track.samples.length; i += 6) {
    const s = track.samples[i];
    if (s.isBridge && s.y > 3.5) {
      const pierH = Math.max(2, s.y - (pal.waterOrLavaHex ? pal.waterLevelY : -1) + 1.5);
      for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(pierGeo, pierMat);
        pier.scale.set(1, pierH, 1);
        pier.position.set(
          s.x + s.rx * side * (s.halfWidth * 0.75),
          s.y - pierH * 0.5 - 0.3,
          s.z + s.rz * side * (s.halfWidth * 0.75),
        );
        group.add(pier);
      }
    }
    if (s.isTunnel && i % 8 === 0) {
      const archGeo = trackRes(
        new THREE.TorusGeometry(s.halfWidth + s.shoulderWidth + 0.4, 1.15, 8, 16, Math.PI),
      );
      const arch = new THREE.Mesh(archGeo, tunnelArchMat);
      arch.position.set(s.x, s.y - 0.2, s.z);
      arch.rotation.order = 'YXZ';
      arch.rotation.y = Math.atan2(s.tx, s.tz);
      group.add(arch);

      const stripGeo = trackRes(new THREE.BoxGeometry(3.2, 0.22, 0.8));
      const strip = new THREE.Mesh(stripGeo, tunnelLightMat);
      strip.position.set(s.x, s.y + s.halfWidth + 1.2, s.z);
      strip.rotation.y = Math.atan2(s.tx, s.tz);
      group.add(strip);
    }
  }

  // 8. Zonas de Turbo y Rampas de salto
  const boostTex = getBoostPadTexture(pal.accentHex);
  const boostMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: boostTex,
    }),
  );
  const boostMeshes: THREE.Mesh[] = [];
  for (const pad of track.boostPads) {
    const padGeo = trackRes(new THREE.PlaneGeometry(pad.width, pad.length));
    padGeo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(padGeo, boostMat);
    mesh.position.set(pad.x, pad.y + 0.06, pad.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(pad.pitch, pad.yaw, pad.roll);
    group.add(mesh);
    boostMeshes.push(mesh);
  }

  const rampMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: getRampTexture(),
      roughness: 0.45,
      metalness: 0.2,
    }),
  );
  for (const ramp of track.ramps) {
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-ramp.length * 0.5, 0);
    wedgeShape.lineTo(ramp.length * 0.5, 0);
    wedgeShape.lineTo(ramp.length * 0.5, 1.45);
    wedgeShape.closePath();

    const wedgeGeo = trackRes(
      new THREE.ExtrudeGeometry(wedgeShape, {
        depth: ramp.width,
        bevelEnabled: false,
      }),
    );
    wedgeGeo.translate(0, 0, -ramp.width * 0.5);
    wedgeGeo.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(wedgeGeo, rampMat);
    mesh.position.set(ramp.x, ramp.y, ramp.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(ramp.pitch, ramp.yaw, ramp.roll);
    group.add(mesh);
  }

  // 9. Escenario 3D por bioma con InstancedMesh (muy alto rendimiento)
  buildInstancedBiomeProps(group, track.props, quality, trackRes);

  return {
    group,
    boostMeshes,
    waterMesh,
    dispose: () => {
      for (const r of disposables) {
        r.dispose();
      }
    },
  };
}

function buildInstancedBiomeProps(
  parent: THREE.Group,
  seeds: readonly TrackPropSeed[],
  quality: Racing3DGraphicsQuality,
  trackRes: <T extends { dispose: () => void }>(r: T) => T,
): void {
  const stepKeep = quality === 'bajo' ? 2 : 1;
  const filtered = seeds.filter((_, idx) => idx % stepKeep === 0);

  const byKind = new Map<TrackPropSeed['kind'], TrackPropSeed[]>();
  for (const prop of filtered) {
    const list = byKind.get(prop.kind);
    if (list) list.push(prop);
    else byKind.set(prop.kind, [prop]);
  }

  const dummy = new THREE.Object3D();

  // Palmeras (tronco + copa)
  const palms = byKind.get('palm') ?? [];
  if (palms.length > 0) {
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.48, 8.5, 7));
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
    const crownGeo = trackRes(new THREE.ConeGeometry(3.4, 2.2, 7));
    const crownMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 }));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palms.length);
    palms.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 4.2 * p.scale, p.z);
      dummy.rotation.set(0.06, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 8.6 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    parent.add(trunkInst, crownInst);
  }

  // Pinos alpinos
  const pines = byKind.get('pine') ?? [];
  if (pines.length > 0) {
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.32, 0.45, 3.2, 6));
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 }));
    const coneGeo = trackRes(new THREE.ConeGeometry(2.6, 8.2, 7));
    const coneMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.8 }));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length);
    const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, pines.length);
    pines.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 1.6 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 6.4 * p.scale, p.z);
      dummy.updateMatrix();
      coneInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    coneInst.instanceMatrix.needsUpdate = true;
    parent.add(trunkInst, coneInst);
  }

  // Villas mediterráneas / Chalets / Rascacielos
  for (const kind of ['villa', 'chalet', 'tower'] as const) {
    const items = byKind.get(kind) ?? [];
    if (items.length === 0) continue;
    const isTower = kind === 'tower';
    const bGeo = trackRes(
      isTower ? new THREE.BoxGeometry(11, 42, 11) : new THREE.BoxGeometry(9, 6.5, 8),
    );
    const bMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: isTower ? 0x1e293b : kind === 'chalet' ? 0x92400e : 0xf8fafc,
        emissive: isTower ? 0x0ea5e9 : 0x000000,
        emissiveIntensity: isTower ? 0.22 : 0,
        roughness: isTower ? 0.3 : 0.8,
        metalness: isTower ? 0.55 : 0.05,
      }),
    );
    const inst = new THREE.InstancedMesh(bGeo, bMat, items.length);
    items.forEach((p, idx) => {
      const hScale = isTower ? 0.7 + (idx % 5) * 0.35 : p.scale;
      dummy.position.set(p.x, p.y + (isTower ? 21 * hScale : 3.2 * p.scale), p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, hScale, p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // Rocas / Mesas / Columnas basálticas
  for (const kind of ['rock', 'mesa', 'basalt'] as const) {
    const items = byKind.get(kind) ?? [];
    if (items.length === 0) continue;
    const geo = trackRes(
      kind === 'mesa'
        ? new THREE.CylinderGeometry(5.5, 8.2, 16, 7)
        : kind === 'basalt'
          ? new THREE.CylinderGeometry(2.0, 2.4, 15, 6)
          : new THREE.DodecahedronGeometry(3.2, 0),
    );
    const mat = trackRes(
      new THREE.MeshStandardMaterial({
        color: kind === 'mesa' ? 0xc2410c : kind === 'basalt' ? 0x27272a : 0x64748b,
        roughness: 0.92,
      }),
    );
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((p, idx) => {
      const sy = kind === 'mesa' ? 0.8 + (idx % 3) * 0.45 : p.scale;
      dummy.position.set(p.x, p.y + (kind === 'rock' ? 1.5 : 7 * sy), p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, sy, p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // Cactus del desierto
  const cacti = byKind.get('cactus') ?? [];
  if (cacti.length > 0) {
    const geo = trackRes(new THREE.CapsuleGeometry(0.45, 3.4, 4, 8));
    const mat = trackRes(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }));
    const inst = new THREE.InstancedMesh(geo, mat, cacti.length);
    cacti.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 2.1 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // Chimeneas de lava
  const vents = byKind.get('lava_vent') ?? [];
  if (vents.length > 0) {
    const geo = trackRes(new THREE.ConeGeometry(3.5, 7, 7));
    const mat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x18181b,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.8,
      }),
    );
    const inst = new THREE.InstancedMesh(geo, mat, vents.length);
    vents.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 3.2 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // Faroles / Carteles luminosos
  const lamps = [...(byKind.get('lamp') ?? []), ...(byKind.get('billboard') ?? [])];
  if (lamps.length > 0) {
    const poleGeo = trackRes(new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6));
    const poleMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 }));
    const bulbGeo = trackRes(new THREE.BoxGeometry(1.1, 0.36, 0.5));
    const bulbMat = trackRes(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length);
    lamps.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 3.1, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 6.3, p.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    parent.add(poleInst, bulbInst);
  }

  // Faro marítimo (Lighthouse)
  const lighthouses = byKind.get('lighthouse') ?? [];
  for (const lh of lighthouses) {
    const lhGroup = new THREE.Group();
    lhGroup.position.set(lh.x, lh.y, lh.z);
    lhGroup.rotation.y = lh.yaw;
    lhGroup.scale.setScalar(lh.scale);

    const towerGeo = trackRes(new THREE.CylinderGeometry(2.0, 3.4, 22, 14));
    const towerMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.6,
      }),
    );
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.y = 11;
    lhGroup.add(tower);

    // Franja blanca central
    const stripeGeo = trackRes(new THREE.CylinderGeometry(2.4, 2.8, 6.0, 14));
    const stripeMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 11;
    lhGroup.add(stripe);

    // Linterna superior con haz amarillo
    const lanternGeo = trackRes(new THREE.CylinderGeometry(2.2, 2.2, 4.0, 12));
    const lanternMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfef08a,
        emissiveIntensity: 2.5,
        roughness: 0.2,
      }),
    );
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.y = 23;
    lhGroup.add(lantern);

    // Cúpula superior
    const domeGeo = trackRes(new THREE.ConeGeometry(2.4, 2.6, 12));
    const domeMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 26;
    lhGroup.add(dome);

    parent.add(lhGroup);
  }

  // Yates / Veleros flotando en agua
  const yachts = byKind.get('yacht') ?? [];
  for (const y of yachts) {
    const yachtGroup = new THREE.Group();
    yachtGroup.position.set(y.x, y.y, y.z);
    yachtGroup.rotation.y = y.yaw;
    yachtGroup.scale.setScalar(y.scale);

    const hullGeo = trackRes(new THREE.BoxGeometry(4.2, 1.8, 12));
    const hullMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }));
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = 0.9;
    yachtGroup.add(hull);

    const cabinGeo = trackRes(new THREE.BoxGeometry(3.0, 1.5, 6.0));
    const cabinMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2 }));
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 2.2, -0.8);
    yachtGroup.add(cabin);

    const mastGeo = trackRes(new THREE.CylinderGeometry(0.08, 0.1, 9.5, 6));
    const mastMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 }));
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.set(0, 5.5, 0.5);
    yachtGroup.add(mast);

    parent.add(yachtGroup);
  }

  // Sombrillas de playa
  const umbrellas = byKind.get('umbrella') ?? [];
  if (umbrellas.length > 0) {
    const poleGeo = trackRes(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6));
    const poleMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xd4d4d8 }));
    const canopyGeo = trackRes(new THREE.ConeGeometry(1.6, 0.7, 8));
    const canopyMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, umbrellas.length);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, umbrellas.length);
    umbrellas.forEach((u, idx) => {
      dummy.position.set(u.x, u.y + 1.2, u.z);
      dummy.rotation.set(0.08, u.yaw, 0);
      dummy.scale.setScalar(u.scale);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(u.x, u.y + 2.3, u.z);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(idx, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    parent.add(poleInst, canopyInst);
  }

  // Gran arco de roca natural
  const arches = byKind.get('rock_arch') ?? [];
  for (const arch of arches) {
    const archGroup = new THREE.Group();
    archGroup.position.set(arch.x, arch.y, arch.z);
    archGroup.rotation.y = arch.yaw;
    archGroup.scale.setScalar(arch.scale);

    const archMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 }));
    const pylonGeo = trackRes(new THREE.CylinderGeometry(2.5, 3.8, 16, 8));
    const leftPylon = new THREE.Mesh(pylonGeo, archMat);
    leftPylon.position.set(-11, 8, 0);
    const rightPylon = new THREE.Mesh(pylonGeo, archMat);
    rightPylon.position.set(11, 8, 0);

    const spanGeo = trackRes(new THREE.BoxGeometry(26, 4.5, 6.0));
    const span = new THREE.Mesh(spanGeo, archMat);
    span.position.set(0, 16, 0);

    archGroup.add(leftPylon, rightPylon, span);
    parent.add(archGroup);
  }

  // Carteles de neón elevados cyberpunk
  const neonSigns = byKind.get('neon_sign') ?? [];
  for (const ns of neonSigns) {
    const signGroup = new THREE.Group();
    signGroup.position.set(ns.x, ns.y, ns.z);
    signGroup.rotation.y = ns.yaw;
    signGroup.scale.setScalar(ns.scale);

    const frameGeo = trackRes(new THREE.BoxGeometry(11, 5.0, 0.4));
    const frameMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
    const frame = new THREE.Mesh(frameGeo, frameMat);
    signGroup.add(frame);

    const neonGlowGeo = trackRes(new THREE.BoxGeometry(10.2, 4.2, 0.5));
    const neonGlowMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
      }),
    );
    const glow = new THREE.Mesh(neonGlowGeo, neonGlowMat);
    signGroup.add(glow);

    parent.add(signGroup);
  }
}
