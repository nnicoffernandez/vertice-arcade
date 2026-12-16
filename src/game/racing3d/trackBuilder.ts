import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getSample3DAtProgress,
  sampleTerrainGridHeight,
  type Racing3DTrackDefinition,
  type TrackPropKind,
  type TrackPropSeed,
  type TrackSample3D,
  type TrackTerrainGrid3D,
} from '../../shared/racing3d/tracks.ts';
import type { Racing3DGraphicsQuality, Racing3DTrackId } from '../../shared/racing3d/types.ts';
import {
  getBoostPadTexture,
  getCascadeStreamTexture,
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
  cascadeTextures: THREE.CanvasTexture[];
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

function buildSculptedTerrainGeometry(
  trackId: Racing3DTrackId,
  grid: TrackTerrainGrid3D,
  waterLevelY: number,
): THREE.BufferGeometry {
  const { cols, rows, heights, minX, maxX, minZ, maxZ } = grid;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array((cols - 1) * (rows - 1) * 6);

  const cellW = (maxX - minX) / (cols - 1);
  const cellH = (maxZ - minZ) / (rows - 1);
  const tmpColor = new THREE.Color();

  for (let r = 0; r < rows; r += 1) {
    const wz = minZ + r * cellH;
    const vCoord = r / (rows - 1);
    for (let c = 0; c < cols; c += 1) {
      const wx = minX + c * cellW;
      const uCoord = c / (cols - 1);
      const idx = r * cols + c;
      const y = heights[idx];

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = uCoord * 24;
      uvs[idx * 2 + 1] = vCoord * 24;

      // Pendiente local aproximada para colorear acantilados y estratos
      const hL = heights[r * cols + Math.max(0, c - 1)];
      const hR = heights[r * cols + Math.min(cols - 1, c + 1)];
      const hD = heights[Math.max(0, r - 1) * cols + c];
      const hU = heights[Math.min(rows - 1, r + 1) * cols + c];
      const slope = Math.hypot((hR - hL) / (2 * cellW), (hU - hD) / (2 * cellH));

      if (trackId === 'costa-del-sol') {
        if (y < waterLevelY + 2.0) {
          tmpColor.setHex(0xefd396); // Arena dorada de playa
        } else if (slope > 0.36 || y > 15.5) {
          tmpColor.setHex(0xcab596); // Roca caliza soleada
        } else {
          tmpColor.setHex(y > 6.5 ? 0x65a30d : 0x84cc16); // Maquis / césped mediterráneo
        }
      } else if (trackId === 'montana-extrema') {
        if (y < waterLevelY + 2.2) {
          tmpColor.setHex(0x475569); // Lecho rocoso húmedo
        } else if (slope > 0.34) {
          tmpColor.setHex(0x64748b); // Granito alpino escarpado
        } else {
          tmpColor.setHex(y > 14 ? 0xf8fafc : 0xe2e8f0); // Nieve alpina
        }
      } else if (trackId === 'desierto-rojo') {
        if (slope > 0.28 || y > 11.5) {
          const band = Math.sin(y * 0.72);
          tmpColor.setHex(band > 0.25 ? 0xc2410c : band < -0.25 ? 0x9a3412 : 0xb45309);
        } else {
          tmpColor.setHex(y < 1.0 ? 0xb45309 : 0xe09145);
        }
      } else {
        // Isla volcánica
        if (y < waterLevelY + 1.8) {
          tmpColor.setHex(0x7c2d12); // Borde incandescente de magma
        } else if (slope > 0.38 || y > 18) {
          tmpColor.setHex(0x18181b); // Obsidiana / basalto
        } else {
          tmpColor.setHex(0x27272a); // Ceniza volcánica
        }
      }

      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
    }
  }

  let ptr = 0;
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = e;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Construye una bóveda de túnel continua extruida a lo largo de un tramo isTunnel,
 * alineada a la pendiente (tx,ty,tz) y peralte (rx,ry,rz) de cada muestra.
 */
function buildContinuousTunnelTubeGeometry(
  samples: readonly TrackSample3D[],
  startIdx: number,
  endIdx: number,
): THREE.BufferGeometry {
  const segSamples: TrackSample3D[] = [];
  for (let i = startIdx; i <= endIdx; i += 1) {
    segSamples.push(samples[i]);
  }
  const ringPts = 11;
  const rows = segSamples.length;
  const positions = new Float32Array(rows * ringPts * 3);
  const uvs = new Float32Array(rows * ringPts * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r += 1) {
    const s = segSamples[r];
    const radius = s.halfWidth + s.shoulderWidth + 0.55;
    for (let p = 0; p < ringPts; p += 1) {
      const theta = (p / (ringPts - 1)) * Math.PI; // 0 (derecha) -> PI (izquierda)
      const localRight = Math.cos(theta) * radius;
      const localUp = Math.sin(theta) * (radius * 0.78) - 0.35;
      const vi = r * ringPts + p;

      positions[vi * 3] = s.x + s.rx * localRight + s.nx * localUp;
      positions[vi * 3 + 1] = s.y + s.ry * localRight + s.ny * localUp;
      positions[vi * 3 + 2] = s.z + s.rz * localRight + s.nz * localUp;
      uvs[vi * 2] = p / (ringPts - 1);
      uvs[vi * 2 + 1] = r * 0.35;

      if (r < rows - 1 && p < ringPts - 1) {
        const a = vi;
        const b = vi + 1;
        const c = vi + ringPts;
        const d = vi + ringPts + 1;
        indices.push(a, c, b, b, c, d);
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
  const cascadeTextures: THREE.CanvasTexture[] = [];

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

  // 2. Terreno 3D (Metrópolis Neón conserva su plano urbano exacto original; los demás usan terreno esculpido)
  const groundTex = getGroundTexture(pal.groundHex, pal.groundAccentHex);
  if (track.terrainGrid) {
    const sculptedGeo = trackRes(
      buildSculptedTerrainGeometry(track.id, track.terrainGrid, pal.waterLevelY),
    );
    const sculptedMat = trackRes(
      new THREE.MeshStandardMaterial({
        map: groundTex,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.03,
      }),
    );
    const sculptedMesh = new THREE.Mesh(sculptedGeo, sculptedMat);
    sculptedMesh.receiveShadow = true;
    group.add(sculptedMesh);

    // Faldón lejano de horizonte para evitar cualquier borde visible al mirar lejos
    const outerPlaneGeo = trackRes(new THREE.PlaneGeometry(2800, 2800));
    outerPlaneGeo.rotateX(-Math.PI / 2);
    const outerMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(pal.groundAccentHex),
        roughness: 0.96,
      }),
    );
    const outerFloor = new THREE.Mesh(outerPlaneGeo, outerMat);
    outerFloor.position.y = track.terrainGrid.baseGroundY - 2.6;
    group.add(outerFloor);
  } else {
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
  }

  let waterMesh: THREE.Mesh | null = null;
  if (pal.waterOrLavaHex) {
    const waterGeo = trackRes(new THREE.PlaneGeometry(2800, 2800));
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

  // 6. Arco de Salida / Meta con bandera a cuadros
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

  const finishLineGeo = trackRes(new THREE.PlaneGeometry(startSample.halfWidth * 2, 2.6));
  finishLineGeo.rotateX(-Math.PI / 2);
  const finishLine = new THREE.Mesh(finishLineGeo, bannerMat);
  finishLine.position.set(0, 0.06, 0);

  gantryGroup.add(leftPillar, rightPillar, beam, finishLine);
  group.add(gantryGroup);

  // 7. Pilares de puentes y túneles (Metrópolis Neón conserva su estilo exacto; los 4 mejorados usan túneles continuos y puentes reforzados)
  const pierGeo = trackRes(new THREE.CylinderGeometry(1.1, 1.5, 1, 10));
  const pierMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.1 }),
  );
  const tunnelArchMat = trackRes(
    new THREE.MeshStandardMaterial({
      color:
        track.id === 'isla-volcanica'
          ? 0x18181b
          : track.id === 'desierto-rojo'
            ? 0x9a3412
            : track.id === 'montana-extrema'
              ? 0x475569
              : 0x1e293b,
      roughness: 0.82,
      metalness: track.terrainGrid ? 0.08 : 0.2,
      side: THREE.DoubleSide,
    }),
  );
  const tunnelLightMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: pal.isNight ? new THREE.Color(pal.accentHex) : 0xfef3c7,
    }),
  );

  const structDummy = new THREE.Object3D();

  if (!track.terrainGrid) {
    // Metrópolis Neón: mantener exactamente los arcos y pilares originales agrupados en InstancedMesh / Merge
    const pierTransforms: { px: number; py: number; pz: number; h: number }[] = [];
    const archGeos: THREE.BufferGeometry[] = [];
    const stripTransforms: { x: number; y: number; z: number; yaw: number }[] = [];

    for (let i = 0; i < track.samples.length; i += 6) {
      const s = track.samples[i];
      if (s.isBridge && s.y > 3.5) {
        const pierH = Math.max(2, s.y - (pal.waterOrLavaHex ? pal.waterLevelY : -1) + 1.5);
        for (const side of [-1, 1]) {
          pierTransforms.push({
            px: s.x + s.rx * side * (s.halfWidth * 0.75),
            py: s.y - pierH * 0.5 - 0.3,
            pz: s.z + s.rz * side * (s.halfWidth * 0.75),
            h: pierH,
          });
        }
      }
      if (s.isTunnel && i % 8 === 0) {
        const rawArch = new THREE.TorusGeometry(s.halfWidth + s.shoulderWidth + 0.4, 1.15, 8, 16, Math.PI);
        structDummy.position.set(s.x, s.y - 0.2, s.z);
        structDummy.rotation.order = 'YXZ';
        structDummy.rotation.set(0, Math.atan2(s.tx, s.tz), 0);
        structDummy.scale.setScalar(1);
        structDummy.updateMatrix();
        const readyArch = toTrackMergeReadyGeo(rawArch, structDummy.matrix);
        rawArch.dispose();
        archGeos.push(readyArch);

        stripTransforms.push({
          x: s.x,
          y: s.y + s.halfWidth + 1.2,
          z: s.z,
          yaw: Math.atan2(s.tx, s.tz),
        });
      }
    }

    if (pierTransforms.length > 0) {
      const pierInst = new THREE.InstancedMesh(pierGeo, pierMat, pierTransforms.length);
      pierTransforms.forEach((pt, idx) => {
        structDummy.position.set(pt.px, pt.py, pt.pz);
        structDummy.rotation.set(0, 0, 0);
        structDummy.scale.set(1, pt.h, 1);
        structDummy.updateMatrix();
        pierInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(pierInst));
    }

    if (archGeos.length > 0) {
      const mergedArch = mergeGeometries(archGeos, false);
      for (const g of archGeos) g.dispose();
      if (mergedArch) {
        group.add(new THREE.Mesh(trackRes(mergedArch), tunnelArchMat));
      }
    }

    if (stripTransforms.length > 0) {
      const stripGeo = trackRes(new THREE.BoxGeometry(3.2, 0.22, 0.8));
      const stripInst = new THREE.InstancedMesh(stripGeo, tunnelLightMat, stripTransforms.length);
      stripTransforms.forEach((st, idx) => {
        structDummy.position.set(st.x, st.y, st.z);
        structDummy.rotation.set(0, st.yaw, 0);
        structDummy.scale.setScalar(1);
        structDummy.updateMatrix();
        stripInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(stripInst));
    }
  } else {
    // Circuitos mejorados: pilares anclados al terreno real + vigas transversales + barandales de puente en InstancedMesh
    const crossBeamGeo = trackRes(new THREE.BoxGeometry(1, 1.2, 1.2));
    const railPostGeo = trackRes(new THREE.BoxGeometry(0.45, 2.2, 0.45));
    const railMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.45, roughness: 0.4 }),
    );

    const pierItems: { x: number; y: number; z: number; h: number }[] = [];
    const beamItems: { x: number; y: number; z: number; yaw: number; w: number }[] = [];
    const postItems: { x: number; y: number; z: number; yaw: number }[] = [];

    for (let i = 0; i < track.samples.length; i += 8) {
      const s = track.samples[i];
      if (!s.isBridge) continue;
      const leftPx = s.x - s.rx * (s.halfWidth * 0.75);
      const leftPz = s.z - s.rz * (s.halfWidth * 0.75);
      const rightPx = s.x + s.rx * (s.halfWidth * 0.75);
      const rightPz = s.z + s.rz * (s.halfWidth * 0.75);
      const minFootY = Math.min(
        sampleTerrainGridHeight(track.terrainGrid, leftPx, leftPz),
        sampleTerrainGridHeight(track.terrainGrid, rightPx, rightPz),
      );
      const pierH = Math.max(3, s.y - minFootY + 2.5);
      const yaw = Math.atan2(s.tx, s.tz);

      pierItems.push(
        { x: leftPx, y: s.y - pierH * 0.5 - 0.35, z: leftPz, h: pierH },
        { x: rightPx, y: s.y - pierH * 0.5 - 0.35, z: rightPz, h: pierH },
      );
      beamItems.push({ x: s.x, y: s.y - 1.1, z: s.z, yaw, w: s.halfWidth * 1.65 });

      const edgeDist = s.halfWidth + s.shoulderWidth + 0.15;
      for (const side of [-1, 1]) {
        postItems.push({
          x: s.x + s.rx * side * edgeDist,
          y: s.y + 1.35,
          z: s.z + s.rz * side * edgeDist,
          yaw,
        });
      }
    }

    if (pierItems.length > 0) {
      const pierInst = new THREE.InstancedMesh(pierGeo, pierMat, pierItems.length);
      pierItems.forEach((p, idx) => {
        structDummy.position.set(p.x, p.y, p.z);
        structDummy.rotation.set(0, 0, 0);
        structDummy.scale.set(1.25, p.h, 1.25);
        structDummy.updateMatrix();
        pierInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(pierInst));
    }

    if (beamItems.length > 0) {
      const beamInst = new THREE.InstancedMesh(crossBeamGeo, pierMat, beamItems.length);
      beamItems.forEach((b, idx) => {
        structDummy.position.set(b.x, b.y, b.z);
        structDummy.rotation.set(0, b.yaw, 0);
        structDummy.scale.set(b.w, 1, 1);
        structDummy.updateMatrix();
        beamInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(beamInst));
    }

    if (postItems.length > 0) {
      const postInst = new THREE.InstancedMesh(railPostGeo, railMat, postItems.length);
      postItems.forEach((p, idx) => {
        structDummy.position.set(p.x, p.y, p.z);
        structDummy.rotation.set(0, p.yaw, 0);
        structDummy.scale.setScalar(1);
        structDummy.updateMatrix();
        postInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(postInst));
    }

    // Túneles continuos cubiertos + portales fusionados + luces interiores en InstancedMesh
    const tunnelGeos: THREE.BufferGeometry[] = [];
    const tunnelLights: { x: number; y: number; z: number; pitch: number; yaw: number; roll: number }[] = [];
    const identityMat = new THREE.Matrix4();

    let runStart = -1;
    for (let i = 0; i <= track.samples.length; i += 1) {
      const inTunnel = i < track.samples.length && track.samples[i].isTunnel;
      if (inTunnel && runStart === -1) {
        runStart = i;
      } else if (!inTunnel && runStart !== -1) {
        const runEnd = i - 1;
        if (runEnd - runStart >= 2) {
          const rawTube = buildContinuousTunnelTubeGeometry(track.samples, runStart, runEnd);
          tunnelGeos.push(toTrackMergeReadyGeo(rawTube, identityMat));
          rawTube.dispose();

          // Portales sólidos de entrada y salida fusionados a la misma malla del túnel
          for (const portalIdx of [runStart, runEnd]) {
            const ps = track.samples[portalIdx];
            const rawPortal = new THREE.TorusGeometry(
              ps.halfWidth + ps.shoulderWidth + 0.6,
              1.85,
              8,
              18,
              Math.PI,
            );
            structDummy.position.set(ps.x, ps.y - 0.35, ps.z);
            structDummy.rotation.order = 'YXZ';
            structDummy.rotation.set(-ps.slopeRad, Math.atan2(ps.tx, ps.tz), ps.bankRad);
            structDummy.scale.setScalar(1);
            structDummy.updateMatrix();
            tunnelGeos.push(toTrackMergeReadyGeo(rawPortal, structDummy.matrix));
            rawPortal.dispose();
          }

          for (let ti = runStart + 2; ti < runEnd - 1; ti += 5) {
            const ts = track.samples[ti];
            const roofH = (ts.halfWidth + ts.shoulderWidth + 0.55) * 0.78 - 0.55;
            tunnelLights.push({
              x: ts.x + ts.nx * roofH,
              y: ts.y + ts.ny * roofH,
              z: ts.z + ts.nz * roofH,
              pitch: -ts.slopeRad,
              yaw: Math.atan2(ts.tx, ts.tz),
              roll: ts.bankRad,
            });
          }
        }
        runStart = -1;
      }
    }

    if (tunnelGeos.length > 0) {
      const mergedTunnel = mergeGeometries(tunnelGeos, false);
      for (const g of tunnelGeos) g.dispose();
      if (mergedTunnel) {
        group.add(new THREE.Mesh(trackRes(mergedTunnel), tunnelArchMat));
      }
    }

    if (tunnelLights.length > 0) {
      const stripGeo = trackRes(new THREE.BoxGeometry(3.8, 0.25, 1.4));
      const stripInst = new THREE.InstancedMesh(stripGeo, tunnelLightMat, tunnelLights.length);
      tunnelLights.forEach((tl, idx) => {
        structDummy.position.set(tl.x, tl.y, tl.z);
        structDummy.rotation.order = 'YXZ';
        structDummy.rotation.set(tl.pitch, tl.yaw, tl.roll);
        structDummy.scale.setScalar(1);
        structDummy.updateMatrix();
        stripInst.setMatrixAt(idx, structDummy.matrix);
      });
      group.add(finalizeInstancedMesh(stripInst));
    }
  }

  // 8. Zonas de Turbo (InstancedMesh único) y Rampas de salto (malla fusionada única)
  const boostTex = getBoostPadTexture(pal.accentHex);
  const boostMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: boostTex,
    }),
  );
  const boostMeshes: THREE.Mesh[] = [];
  if (track.boostPads.length > 0) {
    const unitPadGeo = trackRes(new THREE.PlaneGeometry(1, 1));
    unitPadGeo.rotateX(-Math.PI / 2);
    const boostInst = new THREE.InstancedMesh(unitPadGeo, boostMat, track.boostPads.length);
    track.boostPads.forEach((pad, idx) => {
      structDummy.position.set(pad.x, pad.y + 0.06, pad.z);
      structDummy.rotation.order = 'YXZ';
      structDummy.rotation.set(pad.pitch, pad.yaw, pad.roll);
      structDummy.scale.set(pad.width, 1, pad.length);
      structDummy.updateMatrix();
      boostInst.setMatrixAt(idx, structDummy.matrix);
    });
    group.add(finalizeInstancedMesh(boostInst));
    boostMeshes.push(boostInst);
  }

  if (track.ramps.length > 0) {
    const rampMat = trackRes(
      new THREE.MeshStandardMaterial({
        map: getRampTexture(),
        roughness: 0.45,
        metalness: 0.2,
      }),
    );
    const rampGeos: THREE.BufferGeometry[] = [];
    for (const ramp of track.ramps) {
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(-ramp.length * 0.5, 0);
      wedgeShape.lineTo(ramp.length * 0.5, 0);
      wedgeShape.lineTo(ramp.length * 0.5, 1.45);
      wedgeShape.closePath();

      const rawWedge = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: ramp.width,
        bevelEnabled: false,
      });
      rawWedge.translate(0, 0, -ramp.width * 0.5);
      rawWedge.rotateY(-Math.PI / 2);

      structDummy.position.set(ramp.x, ramp.y, ramp.z);
      structDummy.rotation.order = 'YXZ';
      structDummy.rotation.set(ramp.pitch, ramp.yaw, ramp.roll);
      structDummy.scale.setScalar(1);
      structDummy.updateMatrix();
      rampGeos.push(toTrackMergeReadyGeo(rawWedge, structDummy.matrix));
      rawWedge.dispose();
    }
    const mergedRamps = mergeGeometries(rampGeos, false);
    for (const g of rampGeos) g.dispose();
    if (mergedRamps) {
      group.add(new THREE.Mesh(trackRes(mergedRamps), rampMat));
    }
  }

  // 9. Escenario 3D por bioma
  if (!track.terrainGrid) {
    buildLegacyMetropolisProps(group, track.props, quality, trackRes);
  } else {
    buildEnhancedBiomeProps(group, track, quality, trackRes, cascadeTextures);
  }

  return {
    group,
    boostMeshes,
    waterMesh,
    cascadeTextures,
    dispose: () => {
      for (const r of disposables) {
        r.dispose();
      }
    },
  };
}

function toTrackMergeReadyGeo(
  src: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
): THREE.BufferGeometry {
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
  g.applyMatrix4(matrix);
  return g;
}

function mergeGroupChildrenByMaterial(
  targetGroup: THREE.Group,
  trackRes: <T extends { dispose: () => void }>(r: T) => T,
): void {
  targetGroup.updateMatrixWorld(true);
  const rootInv = targetGroup.matrixWorld.clone().invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];

  for (const child of targetGroup.children) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
    const relMatrix = new THREE.Matrix4().multiplyMatrices(rootInv, child.matrixWorld);
    const ready = toTrackMergeReadyGeo(child.geometry, relMatrix);
    const list = buckets.get(child.material);
    if (list) list.push(ready);
    else buckets.set(child.material, [ready]);
    toRemove.push(child);
  }

  if (toRemove.length <= 1) {
    for (const geos of buckets.values()) {
      for (const g of geos) g.dispose();
    }
    return;
  }

  for (const m of toRemove) {
    targetGroup.remove(m);
  }
  for (const [mat, geos] of buckets) {
    if (geos.length === 1) {
      targetGroup.add(new THREE.Mesh(trackRes(geos[0]), mat));
    } else {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (merged) {
        targetGroup.add(new THREE.Mesh(trackRes(merged), mat));
      }
    }
  }
}

/**
 * Conserva exactamente el renderizado original de props para Metrópolis Neón.
 */
function buildLegacyMetropolisProps(
  parent: THREE.Group,
  seeds: readonly TrackPropSeed[],
  quality: Racing3DGraphicsQuality,
  trackRes: <T extends { dispose: () => void }>(r: T) => T,
): void {
  const stepKeep = quality === 'bajo' ? 2 : 1;
  const filtered = seeds.filter((_, idx) => idx % stepKeep === 0);

  const byKind = new Map<TrackPropKind, TrackPropSeed[]>();
  for (const prop of filtered) {
    const list = byKind.get(prop.kind);
    if (list) list.push(prop);
    else byKind.set(prop.kind, [prop]);
  }

  const dummy = new THREE.Object3D();

  const towers = byKind.get('tower') ?? [];
  if (towers.length > 0) {
    const bGeo = trackRes(new THREE.BoxGeometry(11, 42, 11));
    const bMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.22,
        roughness: 0.3,
        metalness: 0.55,
      }),
    );
    const inst = new THREE.InstancedMesh(bGeo, bMat, towers.length);
    towers.forEach((p, idx) => {
      const hScale = 0.7 + (idx % 5) * 0.35;
      dummy.position.set(p.x, p.y + 21 * hScale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, hScale, p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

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
    parent.add(finalizeInstancedMesh(poleInst), finalizeInstancedMesh(bulbInst));
  }

  const neonSigns = byKind.get('neon_sign') ?? [];
  if (neonSigns.length > 0) {
    const frameGeo = trackRes(new THREE.BoxGeometry(11, 5.0, 0.4));
    const frameMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
    const neonGlowGeo = trackRes(new THREE.BoxGeometry(10.2, 4.2, 0.5));
    const neonGlowMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
      }),
    );
    const frameInst = new THREE.InstancedMesh(frameGeo, frameMat, neonSigns.length);
    const glowInst = new THREE.InstancedMesh(neonGlowGeo, neonGlowMat, neonSigns.length);
    neonSigns.forEach((ns, idx) => {
      dummy.position.set(ns.x, ns.y, ns.z);
      dummy.rotation.set(0, ns.yaw, 0);
      dummy.scale.setScalar(ns.scale);
      dummy.updateMatrix();
      frameInst.setMatrixAt(idx, dummy.matrix);
      glowInst.setMatrixAt(idx, dummy.matrix);
    });
    parent.add(finalizeInstancedMesh(frameInst), finalizeInstancedMesh(glowInst));
  }
}

function finalizeInstancedMesh(inst: THREE.InstancedMesh): THREE.InstancedMesh {
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

/**
 * Construye modelos compuestos de alta calidad (con cimientos arraigados al terreno, variación cromática
 * por instancia e InstancedMesh eficiente) para los 4 circuitos naturales mejorados.
 */
function buildEnhancedBiomeProps(
  parent: THREE.Group,
  track: Racing3DTrackDefinition,
  quality: Racing3DGraphicsQuality,
  trackRes: <T extends { dispose: () => void }>(r: T) => T,
  cascadeTextures: THREE.CanvasTexture[],
): void {
  const stepKeep = quality === 'bajo' ? 2 : 1;
  // Conservar siempre los landmarks únicos aunque la calidad sea baja
  const isLandmark = (k: TrackPropKind) =>
    k === 'lighthouse' ||
    k === 'grandstand' ||
    k === 'waterfall_cliff' ||
    k === 'rock_arch' ||
    k === 'yacht';

  const filtered = track.props.filter((p, idx) => isLandmark(p.kind) || idx % stepKeep === 0);
  const byKind = new Map<TrackPropKind, TrackPropSeed[]>();
  for (const prop of filtered) {
    const list = byKind.get(prop.kind);
    if (list) list.push(prop);
    else byKind.set(prop.kind, [prop]);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Palmeras mediterráneas (tronco curvado + corona radial de 6 pencas)
  const palms = byKind.get('palm') ?? [];
  if (palms.length > 0) {
    const lowTrunk = new THREE.CylinderGeometry(0.32, 0.54, 4.8, 7);
    lowTrunk.translate(0, 1.9, 0);
    const upTrunk = new THREE.CylinderGeometry(0.22, 0.34, 4.6, 7);
    upTrunk.rotateZ(-0.14);
    upTrunk.translate(0.32, 6.2, 0);
    const trunkGeo = trackRes(mergeGeometries([lowTrunk, upTrunk]));
    lowTrunk.dispose();
    upTrunk.dispose();

    const frondParts: THREE.BufferGeometry[] = [];
    for (let f = 0; f < 6; f += 1) {
      const blade = new THREE.ConeGeometry(0.65, 3.8, 5);
      blade.scale(1.1, 1.0, 0.25);
      blade.translate(0, 1.9, 0);
      blade.rotateZ(1.08);
      blade.rotateY((f / 6) * Math.PI * 2);
      blade.translate(0.62, 8.3, 0);
      frondParts.push(blade);
    }
    const crownGeo = trackRes(mergeGeometries(frondParts));
    frondParts.forEach((g) => g.dispose());

    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }));
    const crownMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palms.length);
    palms.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.35, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      crownInst.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.29 + (idx % 5) * 0.012, 0.68, 0.38 + (idx % 3) * 0.04);
      crownInst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(trunkInst), finalizeInstancedMesh(crownInst));
  }

  // 2. Cipreses y árboles mediterráneos
  const cypresses = byKind.get('cypress') ?? [];
  if (cypresses.length > 0) {
    const tGeo = trackRes(new THREE.CylinderGeometry(0.22, 0.35, 2.2, 6));
    tGeo.translate(0, 0.7, 0);
    const c1 = new THREE.ConeGeometry(1.35, 4.4, 7);
    c1.translate(0, 3.8, 0);
    const c2 = new THREE.ConeGeometry(0.95, 3.6, 7);
    c2.translate(0, 6.2, 0);
    const fGeo = trackRes(mergeGeometries([c1, c2]));
    c1.dispose();
    c2.dispose();

    const tMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }));
    const fMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));
    const tInst = new THREE.InstancedMesh(tGeo, tMat, cypresses.length);
    const fInst = new THREE.InstancedMesh(fGeo, fMat, cypresses.length);
    cypresses.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.35, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale * (0.9 + (idx % 4) * 0.14), p.scale);
      dummy.updateMatrix();
      tInst.setMatrixAt(idx, dummy.matrix);
      fInst.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.27 + (idx % 4) * 0.015, 0.56, 0.28 + (idx % 3) * 0.04);
      fInst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(tInst), finalizeInstancedMesh(fInst));
  }

  // 3. Pinos alpinos con triple copa y nieve en la cima
  const pines = byKind.get('pine') ?? [];
  if (pines.length > 0) {
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.48, 3.4, 6));
    trunkGeo.translate(0, 1.1, 0);
    const f1 = new THREE.ConeGeometry(2.6, 4.2, 7);
    f1.translate(0, 4.0, 0);
    const f2 = new THREE.ConeGeometry(2.0, 3.8, 7);
    f2.translate(0, 6.4, 0);
    const f3 = new THREE.ConeGeometry(1.3, 3.0, 7);
    f3.translate(0, 8.6, 0);
    const foliageGeo = trackRes(mergeGeometries([f1, f2, f3]));
    f1.dispose();
    f2.dispose();
    f3.dispose();
    const snowGeo = trackRes(new THREE.ConeGeometry(1.12, 1.8, 7));
    snowGeo.translate(0, 9.5, 0);

    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 }));
    const foliageMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));
    const snowMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length);
    const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, pines.length);
    const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, pines.length);

    pines.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.45, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale * (0.88 + (idx % 4) * 0.14), p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setMatrixAt(idx, dummy.matrix);
      snowInst.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.38 + (idx % 4) * 0.015, 0.62, 0.18 + (idx % 3) * 0.03);
      foliageInst.setColorAt(idx, color);
    });
    parent.add(
      finalizeInstancedMesh(trunkInst),
      finalizeInstancedMesh(foliageInst),
      finalizeInstancedMesh(snowInst),
    );
  }

  // 4. Villas mediterráneas (cimiento de piedra + muros blancos + techo de teja + ventanas)
  const villas = byKind.get('villa') ?? [];
  if (villas.length > 0) {
    const baseGeo = trackRes(new THREE.BoxGeometry(9.4, 2.6, 8.4));
    baseGeo.translate(0, -0.7, 0);
    const wallGeo = trackRes(new THREE.BoxGeometry(8.8, 5.2, 7.8));
    wallGeo.translate(0, 3.1, 0);
    const roofGeo = trackRes(new THREE.ConeGeometry(7.0, 2.8, 4));
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 7.1, 0);
    const winGeo = trackRes(new THREE.BoxGeometry(9.05, 1.2, 5.4));
    winGeo.translate(0, 3.7, 0);

    const baseMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.92 }));
    const wallMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
    const roofMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.75 }));
    const winMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.35 }));

    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, villas.length);
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, villas.length);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, villas.length);
    const winInst = new THREE.InstancedMesh(winGeo, winMat, villas.length);

    villas.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);
      wallInst.setMatrixAt(idx, dummy.matrix);
      roofInst.setMatrixAt(idx, dummy.matrix);
      winInst.setMatrixAt(idx, dummy.matrix);
      color.set(p.colorHex ?? '#F8FAFC');
      wallInst.setColorAt(idx, color);
    });
    parent.add(
      finalizeInstancedMesh(baseInst),
      finalizeInstancedMesh(wallInst),
      finalizeInstancedMesh(roofInst),
      finalizeInstancedMesh(winInst),
    );
  }

  // 5. Chalets alpinos (cimiento piedra + madera + techo nevado a 2 aguas + ventanas cálidas)
  const chalets = byKind.get('chalet') ?? [];
  if (chalets.length > 0) {
    const baseGeo = trackRes(new THREE.BoxGeometry(9.2, 2.8, 8.6));
    baseGeo.translate(0, -0.7, 0);
    const bodyGeo = trackRes(new THREE.BoxGeometry(8.4, 4.6, 7.8));
    bodyGeo.translate(0, 2.9, 0);
    const roofL = new THREE.BoxGeometry(5.8, 0.65, 9.2);
    roofL.rotateZ(0.58);
    roofL.translate(-2.1, 6.4, 0);
    const roofR = new THREE.BoxGeometry(5.8, 0.65, 9.2);
    roofR.rotateZ(-0.58);
    roofR.translate(2.1, 6.4, 0);
    const roofGeo = trackRes(mergeGeometries([roofL, roofR]));
    roofL.dispose();
    roofR.dispose();
    const glowWinGeo = trackRes(new THREE.BoxGeometry(8.6, 1.35, 4.8));
    glowWinGeo.translate(0, 3.1, 0);

    const baseMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 }));
    const bodyMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
    const roofMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }));
    const glowMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      }),
    );

    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, chalets.length);
    const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, chalets.length);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, chalets.length);
    const winInst = new THREE.InstancedMesh(glowWinGeo, glowMat, chalets.length);

    chalets.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);
      bodyInst.setMatrixAt(idx, dummy.matrix);
      roofInst.setMatrixAt(idx, dummy.matrix);
      winInst.setMatrixAt(idx, dummy.matrix);
      color.set(p.colorHex ?? '#92400E');
      bodyInst.setColorAt(idx, color);
    });
    parent.add(
      finalizeInstancedMesh(baseInst),
      finalizeInstancedMesh(bodyInst),
      finalizeInstancedMesh(roofInst),
      finalizeInstancedMesh(winInst),
    );
  }

  // 6. Rocas compuestas (peñasco principal + roca satélite arraigadas bajo suelo)
  const rocks = byKind.get('rock') ?? [];
  if (rocks.length > 0) {
    const mainR = new THREE.DodecahedronGeometry(2.9, 0);
    mainR.scale(1.15, 0.88, 1.0);
    mainR.translate(0, 0.95, 0);
    const sideR = new THREE.DodecahedronGeometry(1.75, 0);
    sideR.translate(2.1, 0.45, 0.9);
    const rockGeo = trackRes(mergeGeometries([mainR, sideR]));
    mainR.dispose();
    sideR.dispose();

    const baseRockHex =
      track.id === 'desierto-rojo'
        ? 0xb45309
        : track.id === 'isla-volcanica'
          ? 0x27272a
          : track.id === 'costa-del-sol'
            ? 0x9ca3af
            : 0x64748b;
    const rockMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 }));
    const inst = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
    const baseCol = new THREE.Color(baseRockHex);
    rocks.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.55, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale * (0.8 + (idx % 3) * 0.22), p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      color.copy(baseCol).offsetHSL(0, 0, ((idx % 5) - 2) * 0.03);
      inst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

  // 7. Mesas de arenisca escalonadas (Desierto Rojo)
  const mesas = byKind.get('mesa') ?? [];
  if (mesas.length > 0) {
    const m1 = new THREE.CylinderGeometry(7.2, 9.2, 8.5, 7);
    m1.translate(0, 2.2, 0);
    const m2 = new THREE.CylinderGeometry(5.0, 6.4, 8.0, 7);
    m2.translate(0.5, 10.2, -0.3);
    const m3 = new THREE.CylinderGeometry(4.1, 4.7, 3.2, 7);
    m3.translate(0.5, 15.6, -0.3);
    const mesaGeo = trackRes(mergeGeometries([m1, m2, m3]));
    m1.dispose();
    m2.dispose();
    m3.dispose();

    const mesaMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
    const inst = new THREE.InstancedMesh(mesaGeo, mesaMat, mesas.length);
    mesas.forEach((p, idx) => {
      const sy = 0.85 + (idx % 4) * 0.35;
      dummy.position.set(p.x, p.y - 0.8, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, sy, p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      color.set(p.colorHex ?? '#C2410C').offsetHSL(0, 0, ((idx % 3) - 1) * 0.03);
      inst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

  // 8. Columnas basálticas en racimos hexagonales (Isla Volcánica)
  const basalts = byKind.get('basalt') ?? [];
  if (basalts.length > 0) {
    const b1 = new THREE.CylinderGeometry(1.45, 1.7, 13.0, 6);
    b1.translate(0, 5.2, 0);
    const b2 = new THREE.CylinderGeometry(1.15, 1.35, 9.4, 6);
    b2.translate(1.5, 3.5, 0.8);
    const b3 = new THREE.CylinderGeometry(1.05, 1.25, 7.2, 6);
    b3.translate(-1.35, 2.4, 0.95);
    const basaltGeo = trackRes(mergeGeometries([b1, b2, b3]));
    b1.dispose();
    b2.dispose();
    b3.dispose();

    const basaltMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.12 }),
    );
    const inst = new THREE.InstancedMesh(basaltGeo, basaltMat, basalts.length);
    basalts.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.8, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale * (0.85 + (idx % 4) * 0.2), p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 2 === 0 ? 0x27272a : 0x3f3f46);
      inst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

  // 9. Cactus Saguaro con brazos
  const cacti = byKind.get('cactus') ?? [];
  if (cacti.length > 0) {
    const trunk = new THREE.CapsuleGeometry(0.42, 3.6, 4, 8);
    trunk.translate(0, 2.0, 0);
    const armL = new THREE.CapsuleGeometry(0.28, 1.35, 4, 6);
    armL.rotateZ(Math.PI * 0.35);
    armL.translate(-0.7, 2.1, 0);
    const armLUp = new THREE.CapsuleGeometry(0.28, 1.3, 4, 6);
    armLUp.translate(-1.25, 2.95, 0);
    const armR = new THREE.CapsuleGeometry(0.26, 1.1, 4, 6);
    armR.rotateZ(-Math.PI * 0.35);
    armR.translate(0.65, 2.6, 0);
    const armRUp = new THREE.CapsuleGeometry(0.26, 1.15, 4, 6);
    armRUp.translate(1.12, 3.35, 0);
    const cactusGeo = trackRes(mergeGeometries([trunk, armL, armLUp, armR, armRUp]));
    [trunk, armL, armLUp, armR, armRUp].forEach((g) => g.dispose());

    const cactusMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));
    const inst = new THREE.InstancedMesh(cactusGeo, cactusMat, cacti.length);
    cacti.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.3, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.35 + (idx % 3) * 0.018, 0.65, 0.27 + (idx % 3) * 0.04);
      inst.setColorAt(idx, color);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

  // 10. Árboles quemados / agujas volcánicas (Isla Volcánica)
  const deadTrees = byKind.get('dead_tree') ?? [];
  if (deadTrees.length > 0) {
    const t1 = new THREE.CylinderGeometry(0.18, 0.45, 4.8, 6);
    t1.translate(0, 2.0, 0);
    const b1 = new THREE.CylinderGeometry(0.08, 0.2, 2.5, 5);
    b1.rotateZ(0.62);
    b1.translate(-0.7, 3.8, 0.2);
    const b2 = new THREE.CylinderGeometry(0.08, 0.18, 2.2, 5);
    b2.rotateZ(-0.55);
    b2.translate(0.65, 4.1, -0.2);
    const deadGeo = trackRes(mergeGeometries([t1, b1, b2]));
    [t1, b1, b2].forEach((g) => g.dispose());

    const deadMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }));
    const inst = new THREE.InstancedMesh(deadGeo, deadMat, deadTrees.length);
    deadTrees.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.3, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    parent.add(finalizeInstancedMesh(inst));
  }

  // 11. Chimeneas volcánicas con cráter de magma brillante
  const vents = byKind.get('lava_vent') ?? [];
  if (vents.length > 0) {
    const coneGeo = trackRes(new THREE.CylinderGeometry(1.4, 3.9, 7.6, 8));
    coneGeo.translate(0, 2.8, 0);
    const craterGeo = trackRes(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 8));
    craterGeo.translate(0, 6.45, 0);

    const coneMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }));
    const craterMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.6,
        roughness: 0.35,
      }),
    );
    const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, vents.length);
    const craterInst = new THREE.InstancedMesh(craterGeo, craterMat, vents.length);
    vents.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.6, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      coneInst.setMatrixAt(idx, dummy.matrix);
      craterInst.setMatrixAt(idx, dummy.matrix);
    });
    parent.add(finalizeInstancedMesh(coneInst), finalizeInstancedMesh(craterInst));
  }

  // 12. Faroles viales con brazo lateral orientado hacia la pista
  const lamps = [...(byKind.get('lamp') ?? []), ...(byKind.get('billboard') ?? [])];
  if (lamps.length > 0) {
    const p1 = new THREE.CylinderGeometry(0.14, 0.22, 6.4, 6);
    p1.translate(0, 2.9, 0);
    const arm = new THREE.BoxGeometry(0.18, 0.18, 1.8);
    arm.translate(0, 6.0, 0.85);
    const postGeo = trackRes(mergeGeometries([p1, arm]));
    p1.dispose();
    arm.dispose();

    const bulbGeo = trackRes(new THREE.BoxGeometry(0.55, 0.24, 0.9));
    bulbGeo.translate(0, 5.88, 1.55);

    const postMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 }),
    );
    const bulbMat = trackRes(
      new THREE.MeshBasicMaterial({
        color: track.palette.isNight ? 0xfb923c : 0xfef08a,
      }),
    );

    const postInst = new THREE.InstancedMesh(postGeo, postMat, lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length);
    lamps.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.3, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
      bulbInst.setMatrixAt(idx, dummy.matrix);
    });
    parent.add(finalizeInstancedMesh(postInst), finalizeInstancedMesh(bulbInst));
  }

  // 13. Sombrillas de playa variadas con reposera
  const umbrellas = byKind.get('umbrella') ?? [];
  if (umbrellas.length > 0) {
    const poleGeo = trackRes(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6));
    poleGeo.translate(0, 1.1, 0);
    const canopyGeo = trackRes(new THREE.ConeGeometry(1.9, 0.75, 8));
    canopyGeo.translate(0, 2.55, 0);
    const loungerGeo = trackRes(new THREE.BoxGeometry(0.95, 0.28, 2.1));
    loungerGeo.translate(1.25, 0.16, 0);

    const poleMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4 }));
    const canopyMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }));
    const loungerMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 }));

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, umbrellas.length);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, umbrellas.length);
    const loungerInst = new THREE.InstancedMesh(loungerGeo, loungerMat, umbrellas.length);
    umbrellas.forEach((u, idx) => {
      dummy.position.set(u.x, u.y - 0.2, u.z);
      dummy.rotation.set(0, u.yaw, 0);
      dummy.scale.setScalar(u.scale);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);
      canopyInst.setMatrixAt(idx, dummy.matrix);
      loungerInst.setMatrixAt(idx, dummy.matrix);
      color.set(u.colorHex ?? '#F97316');
      canopyInst.setColorAt(idx, color);
    });
    parent.add(
      finalizeInstancedMesh(poleInst),
      finalizeInstancedMesh(canopyInst),
      finalizeInstancedMesh(loungerInst),
    );
  }

  // 14. Tribunas de largada / meta (Grandstand)
  const grandstands = byKind.get('grandstand') ?? [];
  for (const gs of grandstands) {
    const gsGroup = new THREE.Group();
    gsGroup.position.set(gs.x, gs.y, gs.z);
    gsGroup.rotation.y = gs.yaw;
    gsGroup.scale.setScalar(gs.scale);

    const baseGeo = trackRes(new THREE.BoxGeometry(12, 3.2, 28));
    const baseMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }));
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.6;
    gsGroup.add(base);

    const seatMat = trackRes(
      new THREE.MeshStandardMaterial({ color: new THREE.Color(track.palette.accentHex), roughness: 0.6 }),
    );
    const stepGeo = trackRes(new THREE.BoxGeometry(2.6, 1.3, 26));
    for (let tier = 0; tier < 4; tier += 1) {
      const step = new THREE.Mesh(stepGeo, seatMat);
      step.position.set(-3.4 + tier * 2.3, 1.5 + tier * 1.25, 0);
      gsGroup.add(step);
    }

    const roofGeo = trackRes(new THREE.BoxGeometry(11.5, 0.55, 28.6));
    const roofMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0.4, 9.2, 0);
    roof.rotation.z = -0.14;
    gsGroup.add(roof);

    const colGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.28, 8.6, 6));
    for (const cz of [-12, 0, 12]) {
      const col = new THREE.Mesh(colGeo, baseMat);
      col.position.set(4.5, 4.7, cz);
      gsGroup.add(col);
    }
    mergeGroupChildrenByMaterial(gsGroup, trackRes);
    parent.add(gsGroup);
  }

  // 15. Faro marítimo (Costa del Sol)
  const lighthouses = byKind.get('lighthouse') ?? [];
  for (const lh of lighthouses) {
    const lhGroup = new THREE.Group();
    lhGroup.position.set(lh.x, lh.y, lh.z);
    lhGroup.rotation.y = lh.yaw;
    lhGroup.scale.setScalar(lh.scale);

    const plinthGeo = trackRes(new THREE.CylinderGeometry(4.2, 5.2, 4.5, 10));
    const plinthMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = 0.2;
    lhGroup.add(plinth);

    const towerGeo = trackRes(new THREE.CylinderGeometry(2.0, 3.4, 21, 14));
    const towerMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 }));
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.y = 12;
    lhGroup.add(tower);

    const stripeGeo = trackRes(new THREE.CylinderGeometry(2.45, 2.85, 6.0, 14));
    const stripeMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 12;
    lhGroup.add(stripe);

    const lanternGeo = trackRes(new THREE.CylinderGeometry(2.2, 2.2, 3.8, 12));
    const lanternMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfef08a,
        emissiveIntensity: 2.5,
        roughness: 0.2,
      }),
    );
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.y = 24;
    lhGroup.add(lantern);

    const domeGeo = trackRes(new THREE.ConeGeometry(2.4, 2.6, 12));
    const domeMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 27;
    lhGroup.add(dome);

    mergeGroupChildrenByMaterial(lhGroup, trackRes);
    parent.add(lhGroup);
  }

  // 16. Yates y veleros sobre bahía
  const yachts = byKind.get('yacht') ?? [];
  for (const y of yachts) {
    const yachtGroup = new THREE.Group();
    yachtGroup.position.set(y.x, y.y, y.z);
    yachtGroup.rotation.y = y.yaw;
    yachtGroup.scale.setScalar(y.scale);

    const hullGeo = trackRes(new THREE.BoxGeometry(4.2, 1.8, 12));
    const hullMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }));
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = 0.7;
    yachtGroup.add(hull);

    const cabinGeo = trackRes(new THREE.BoxGeometry(3.0, 1.5, 5.6));
    const cabinMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25 }));
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 2.0, -0.8);
    yachtGroup.add(cabin);

    const mastGeo = trackRes(new THREE.CylinderGeometry(0.08, 0.1, 10.5, 6));
    const mastMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 }));
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.set(0, 6.2, 0.4);
    yachtGroup.add(mast);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0, 8.2);
    sailShape.lineTo(-4.6, 0.4);
    sailShape.closePath();
    const sailGeo = trackRes(new THREE.ShapeGeometry(sailShape));
    sailGeo.rotateY(Math.PI * 0.5);
    const sailMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, side: THREE.DoubleSide }),
    );
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0, 2.5, 0.4);
    yachtGroup.add(sail);

    mergeGroupChildrenByMaterial(yachtGroup, trackRes);
    parent.add(yachtGroup);
  }

  // 17. Arco natural de roca esculpido (arraigado al terreno bajo cada pilar)
  const arches = byKind.get('rock_arch') ?? [];
  for (const arch of arches) {
    const archGroup = new THREE.Group();
    archGroup.position.set(arch.x, arch.y, arch.z);
    archGroup.rotation.y = arch.yaw;
    archGroup.scale.setScalar(arch.scale);

    const archMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 }));
    const baseGeo = trackRes(new THREE.CylinderGeometry(3.2, 4.8, 6.0, 7));
    const pylonGeo = trackRes(new THREE.CylinderGeometry(2.3, 3.3, 15.0, 8));

    for (const side of [-1, 1]) {
      const base = new THREE.Mesh(baseGeo, archMat);
      base.position.set(side * 11, -1.2, 0);
      const pylon = new THREE.Mesh(pylonGeo, archMat);
      pylon.position.set(side * 11, 7.8, 0);
      archGroup.add(base, pylon);
    }

    const spanGeo = trackRes(new THREE.BoxGeometry(27, 4.4, 5.6));
    const span = new THREE.Mesh(spanGeo, archMat);
    span.position.set(0, 15.8, 0);
    const capGeo = trackRes(new THREE.BoxGeometry(19, 2.4, 4.4));
    const cap = new THREE.Mesh(capGeo, archMat);
    cap.position.set(0, 18.6, 0);

    archGroup.add(span, cap);
    mergeGroupChildrenByMaterial(archGroup, trackRes);
    parent.add(archGroup);
  }

  // 18. Cascadas animadas de agua glacial o lava incandescente
  const waterfalls = byKind.get('waterfall_cliff') ?? [];
  for (const wf of waterfalls) {
    const isLava = track.id === 'isla-volcanica';
    const wfGroup = new THREE.Group();
    wfGroup.position.set(wf.x, wf.y, wf.z);
    wfGroup.rotation.y = wf.yaw;
    wfGroup.scale.setScalar(wf.scale);

    const cliffMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: isLava ? 0x18181b : 0x475569,
        roughness: 0.92,
      }),
    );
    const cliffMainGeo = trackRes(new THREE.BoxGeometry(18, 28, 10));
    const cliffMain = new THREE.Mesh(cliffMainGeo, cliffMat);
    cliffMain.position.set(0, 11, -3);
    const cliffSideGeo = trackRes(new THREE.DodecahedronGeometry(6.5, 0));
    const cliffL = new THREE.Mesh(cliffSideGeo, cliffMat);
    cliffL.position.set(-8.5, 5, -1);
    const cliffR = new THREE.Mesh(cliffSideGeo, cliffMat);
    cliffR.position.set(8.5, 6, -1);
    wfGroup.add(cliffMain, cliffL, cliffR);

    const streamTex = getCascadeStreamTexture(isLava);
    if (!cascadeTextures.includes(streamTex)) {
      cascadeTextures.push(streamTex);
    }
    const streamGeo = trackRes(new THREE.PlaneGeometry(7.2, 24));
    const streamMat = trackRes(
      new THREE.MeshStandardMaterial({
        map: streamTex,
        emissive: isLava ? new THREE.Color(0xf97316) : new THREE.Color(0x38bdf8),
        emissiveIntensity: isLava ? 1.4 : 0.35,
        roughness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    const stream = new THREE.Mesh(streamGeo, streamMat);
    stream.position.set(0, 11.5, 2.3);
    stream.rotation.x = -0.09;
    wfGroup.add(stream);

    mergeGroupChildrenByMaterial(wfGroup, trackRes);
    parent.add(wfGroup);
  }
}
