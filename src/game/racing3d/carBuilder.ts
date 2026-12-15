import * as THREE from 'three';
import type {
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DRimColorId,
  Racing3DVehicleId,
} from '../../shared/racing3d/types.ts';
import {
  getRacing3DColorById,
  getRacing3DRimById,
  getRacing3DVehicleById,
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
  rimColorId: Racing3DRimColorId;
  decalId: Racing3DDecalId;
  raceNumber?: number;
  castShadow?: boolean;
}

/**
 * Construye un automóvil 3D realista estilizado en cartoon de alta calidad
 * usando siluetas extrusionadas multicapa, cabina vidriada, faros, luces de freno,
 * alerones, escapes y 4 ruedas con llantas metálicas articuladas.
 */
export function buildRealisticCarMesh(options: BuildCarOptions): CarVisualHandles {
  const def = getRacing3DVehicleById(options.vehicleId);
  const colorOpt = getRacing3DColorById(options.colorId);
  const rimOpt = getRacing3DRimById(options.rimColorId);
  const d = def.dimensions;
  const castShadow = options.castShadow ?? true;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  // Materiales calibrados PBR
  const bodyPaintMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorOpt.hex),
      metalness: colorOpt.metalness,
      roughness: colorOpt.roughness,
      clearcoat: colorOpt.id === 'grafito-mate' ? 0.15 : 1.0,
      clearcoatRoughness: 0.1,
    }),
  );

  const carbonTrimMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.55,
      metalness: 0.25,
    }),
  );

  const glassMat = trackRes(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
    }),
  );

  const chromeMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.16,
    }),
  );

  const rimMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(rimOpt.hex),
      metalness: rimOpt.metalness,
      roughness: rimOpt.roughness,
    }),
  );

  const tireMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );

  const headlightMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfef08a,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );

  const brakeLightMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  );

  const decalMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: options.colorId === 'blanco-perla' ? 0x0f172a : 0xf8fafc,
      roughness: 0.3,
      metalness: 0.35,
    }),
  );

  // Sombra de contacto en suelo
  const shadowGeo = trackRes(new THREE.CircleGeometry(d.width * 0.72, 24));
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.scale(1, 1, d.length / d.width);
  const shadowMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Grupo de carrocería suspendida
  const chassisTiltGroup = new THREE.Group();
  root.add(chassisTiltGroup);

  const halfLen = d.length * 0.5;
  const halfWid = d.width * 0.5;
  const groundClearance = Math.max(0.16, d.wheelRadius * 0.46);
  const beltHeight = groundClearance + d.height * 0.44;
  const hoodHeight = beltHeight - d.hoodSlope * 0.45;
  const roofY = groundClearance + d.height;

  // 1. Silueta lateral extrusionada del casco principal (forma real en X = ancho, plano YZ = perfil)
  // Shape en (z, y): +x_shape -> +z_world (frente), +y_shape -> +y_world (arriba)
  const bodyShape = new THREE.Shape();
  const noseY = groundClearance + 0.14;
  const tailY = groundClearance + 0.22;

  if (def.archetype === 'italian_supercar' || def.archetype === 'hypercar') {
    bodyShape.moveTo(-halfLen + 0.1, tailY);
    bodyShape.lineTo(halfLen - 0.16, noseY - 0.02);
    bodyShape.lineTo(halfLen, noseY + 0.14);
    bodyShape.lineTo(halfLen - 0.25, hoodHeight - 0.08);
    bodyShape.lineTo(halfLen * 0.32, beltHeight - 0.04);
    bodyShape.lineTo(-halfLen * 0.35, beltHeight + 0.06);
    bodyShape.lineTo(-halfLen + 0.05, beltHeight + 0.04);
    bodyShape.lineTo(-halfLen, tailY + 0.2);
    bodyShape.closePath();
  } else if (def.archetype === 'hot_hatch') {
    bodyShape.moveTo(-halfLen + 0.08, tailY);
    bodyShape.lineTo(halfLen - 0.12, noseY);
    bodyShape.lineTo(halfLen, noseY + 0.22);
    bodyShape.lineTo(halfLen - 0.2, hoodHeight);
    bodyShape.lineTo(halfLen * 0.3, beltHeight);
    bodyShape.lineTo(-halfLen * 0.85, beltHeight + 0.04);
    bodyShape.lineTo(-halfLen, tailY + 0.22);
    bodyShape.closePath();
  } else {
    // Coupé / Sedán / Muscle / GT
    bodyShape.moveTo(-halfLen + 0.08, tailY);
    bodyShape.lineTo(halfLen - 0.12, noseY);
    bodyShape.lineTo(halfLen, noseY + 0.2);
    bodyShape.lineTo(halfLen - 0.18, hoodHeight);
    bodyShape.lineTo(halfLen * 0.3, beltHeight);
    bodyShape.lineTo(-halfLen * 0.45, beltHeight + 0.03);
    bodyShape.lineTo(-halfLen + 0.06, beltHeight + 0.01);
    bodyShape.lineTo(-halfLen, tailY + 0.2);
    bodyShape.closePath();
  }

  const bodyExtrudeWidth = d.width * 0.86;
  const bodyGeo = trackRes(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: bodyExtrudeWidth,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 3,
      steps: 1,
    }),
  );
  // Orientar el Extrude: shape X -> world Z (frente), extrude Z -> world X (ancho centrado)
  bodyGeo.translate(0, 0, -bodyExtrudeWidth * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);

  const lowerBodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  lowerBodyMesh.castShadow = castShadow;
  lowerBodyMesh.receiveShadow = true;
  chassisTiltGroup.add(lowerBodyMesh);

  // 2. Cabina acristalada + techo esculpido
  const cabinShiftZ =
    def.archetype === 'italian_supercar' || def.archetype === 'hypercar'
      ? 0.22
      : def.archetype === 'hot_hatch'
        ? -0.25
        : -0.14;
  const cabinLen = d.length * d.cabinLengthRatio;
  const cabinShape = new THREE.Shape();
  const cabBaseY = beltHeight - 0.05;
  const cabTopY = roofY;

  cabinShape.moveTo(-cabinLen * 0.56, cabBaseY);
  cabinShape.lineTo(cabinLen * 0.56, cabBaseY);
  cabinShape.lineTo(cabinLen * 0.24, cabTopY);
  cabinShape.lineTo(-cabinLen * (def.archetype === 'hot_hatch' ? 0.42 : 0.28), cabTopY);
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
  cabinMesh.castShadow = castShadow;
  chassisTiltGroup.add(cabinMesh);

  // Techo pintado o carbono sobre la cabina
  const roofTopLen = cabinLen * (def.archetype === 'hot_hatch' ? 0.62 : 0.46);
  const roofGeo = trackRes(
    new THREE.BoxGeometry(cabinWidth * 0.94, 0.06, roofTopLen),
  );
  const roofMat = options.decalId === 'techo-oscuro' ? carbonTrimMat : bodyPaintMat;
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.set(0, cabTopY + 0.04, cabinShiftZ - cabinLen * 0.03);
  roofMesh.castShadow = castShadow;
  chassisTiltGroup.add(roofMesh);

  // 3. Guardabarros ensanchados (4 pasos de rueda esculpidos)
  const wheelZFront = d.wheelbase * 0.5;
  const wheelZRear = -d.wheelbase * 0.5;
  const fenderGeo = trackRes(
    new THREE.CylinderGeometry(
      d.wheelRadius + 0.14,
      d.wheelRadius + 0.16,
      0.24,
      16,
      1,
      false,
      0,
      Math.PI,
    ),
  );
  fenderGeo.rotateZ(Math.PI / 2);
  fenderGeo.rotateX(Math.PI / 2);

  for (const [fxPos, fzPos] of [
    [halfWid - 0.12, wheelZFront],
    [-halfWid + 0.12, wheelZFront],
    [halfWid - 0.1, wheelZRear],
    [-halfWid + 0.1, wheelZRear],
  ]) {
    const fender = new THREE.Mesh(fenderGeo, bodyPaintMat);
    fender.position.set(fxPos, d.wheelRadius + 0.04, fzPos);
    fender.castShadow = castShadow;
    chassisTiltGroup.add(fender);
  }

  // 4. Splitter delantero, zócalos laterales y difusor trasero en carbono
  const splitterGeo = trackRes(new THREE.BoxGeometry(d.width * 0.96, 0.07, 0.42));
  const splitter = new THREE.Mesh(splitterGeo, carbonTrimMat);
  splitter.position.set(0, groundClearance - 0.02, halfLen - 0.12);
  chassisTiltGroup.add(splitter);

  const skirtGeo = trackRes(new THREE.BoxGeometry(0.14, 0.11, d.wheelbase - d.wheelRadius * 1.9));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirt.position.set(side * (halfWid - 0.05), groundClearance + 0.02, 0);
    chassisTiltGroup.add(skirt);
  }

  const diffuserGeo = trackRes(new THREE.BoxGeometry(d.width * 0.88, 0.16, 0.24));
  const diffuser = new THREE.Mesh(diffuserGeo, carbonTrimMat);
  diffuser.position.set(0, groundClearance + 0.05, -halfLen + 0.04);
  chassisTiltGroup.add(diffuser);

  // Parrilla frontal
  const grilleGeo = trackRes(new THREE.BoxGeometry(d.width * 0.52, 0.18, 0.08));
  const grille = new THREE.Mesh(grilleGeo, carbonTrimMat);
  grille.position.set(0, groundClearance + 0.18, halfLen + 0.01);
  chassisTiltGroup.add(grille);

  // Faros delanteros LED
  const headlightGeo = trackRes(new THREE.BoxGeometry(0.36, 0.1, 0.12));
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(headlightGeo, headlightMat);
    hl.position.set(side * (halfWid - 0.34), hoodHeight - 0.06, halfLen - 0.08);
    hl.rotation.y = side * 0.22;
    chassisTiltGroup.add(hl);
  }

  // Luces traseras dinámicas de freno
  const tailLightGeo = trackRes(
    new THREE.BoxGeometry(def.archetype === 'hypercar' ? d.width * 0.78 : 0.44, 0.11, 0.09),
  );
  if (def.archetype === 'hypercar') {
    const bar = new THREE.Mesh(tailLightGeo, brakeLightMat);
    bar.position.set(0, beltHeight - 0.08, -halfLen - 0.02);
    chassisTiltGroup.add(bar);
  } else {
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(tailLightGeo, brakeLightMat);
      tl.position.set(side * (halfWid - 0.34), beltHeight - 0.08, -halfLen - 0.02);
      chassisTiltGroup.add(tl);
    }
  }

  // Espejos retrovisores
  const mirrorGeo = trackRes(new THREE.BoxGeometry(0.22, 0.11, 0.16));
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
    mirror.position.set(side * (cabinWidth * 0.56 + 0.1), beltHeight + 0.14, cabinShiftZ + cabinLen * 0.24);
    chassisTiltGroup.add(mirror);
  }

  // Escapes traseros metálicos
  const pipeGeo = trackRes(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10));
  pipeGeo.rotateX(Math.PI / 2);
  const pipeOffsets =
    d.exhaustCount === 4 ? [-0.56, -0.4, 0.4, 0.56] : [-0.46, 0.46];
  for (const px of pipeOffsets) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(px, groundClearance + 0.05, -halfLen - 0.05);
    chassisTiltGroup.add(pipe);
  }

  // Alerón trasero según modelo
  if (d.spoilerStyle !== 'none') {
    if (d.spoilerStyle === 'lip' || d.spoilerStyle === 'ducktail') {
      const lipGeo = trackRes(
        new THREE.BoxGeometry(d.width * 0.86, d.spoilerStyle === 'ducktail' ? 0.16 : 0.08, 0.22),
      );
      const lip = new THREE.Mesh(lipGeo, d.spoilerStyle === 'lip' ? carbonTrimMat : bodyPaintMat);
      lip.position.set(0, beltHeight + 0.06, -halfLen + 0.14);
      lip.rotation.x = 0.25;
      chassisTiltGroup.add(lip);
    } else {
      const wingY =
        d.spoilerStyle === 'gt_wing' || d.spoilerStyle === 'swan_neck'
          ? beltHeight + 0.34
          : beltHeight + 0.2;
      const wingSpan =
        d.spoilerStyle === 'gt_wing' || d.spoilerStyle === 'swan_neck'
          ? d.width * 0.98
          : d.width * 0.88;
      const wingGeo = trackRes(new THREE.BoxGeometry(wingSpan, 0.06, 0.34));
      const wing = new THREE.Mesh(wingGeo, carbonTrimMat);
      wing.position.set(0, wingY, -halfLen + 0.18);
      wing.rotation.x = 0.14;
      wing.castShadow = castShadow;
      chassisTiltGroup.add(wing);

      const pylonGeo = trackRes(new THREE.BoxGeometry(0.06, wingY - beltHeight + 0.04, 0.18));
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(pylonGeo, carbonTrimMat);
        pylon.position.set(side * 0.44, (wingY + beltHeight) * 0.5, -halfLen + 0.18);
        chassisTiltGroup.add(pylon);

        const endplateGeo = trackRes(new THREE.BoxGeometry(0.05, 0.22, 0.42));
        const endplate = new THREE.Mesh(endplateGeo, bodyPaintMat);
        endplate.position.set(side * (wingSpan * 0.5), wingY, -halfLen + 0.18);
        chassisTiltGroup.add(endplate);
      }
    }
  }

  // Calcomanías / franjas opcionales
  if (options.decalId === 'franja-doble') {
    const stripeGeo = trackRes(new THREE.BoxGeometry(0.18, 0.02, d.length * 0.45));
    for (const sx of [-0.16, 0.16]) {
      const stripe = new THREE.Mesh(stripeGeo, decalMat);
      stripe.position.set(sx, hoodHeight + 0.04, halfLen * 0.44);
      stripe.rotation.x = d.hoodSlope * 0.7;
      chassisTiltGroup.add(stripe);
    }
  } else if (options.decalId === 'lateral-gt') {
    const sideStripeGeo = trackRes(new THREE.BoxGeometry(0.03, 0.12, d.wheelbase * 0.78));
    for (const side of [-1, 1]) {
      const st = new THREE.Mesh(sideStripeGeo, decalMat);
      st.position.set(side * (bodyExtrudeWidth * 0.5 + 0.06), groundClearance + 0.24, 0);
      chassisTiltGroup.add(st);
    }
  } else if (options.decalId === 'numero-pro') {
    const badgeTex = getNumberDecalTexture(String((options.raceNumber ?? 1)).padStart(2, '0'));
    const badgeMat = trackRes(new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true }));
    const badgeGeo = trackRes(new THREE.PlaneGeometry(0.56, 0.56));
    const hoodBadge = new THREE.Mesh(badgeGeo, badgeMat);
    hoodBadge.rotation.x = -Math.PI / 2 + d.hoodSlope * 0.55;
    hoodBadge.position.set(0, hoodHeight + 0.05, halfLen * 0.46);
    chassisTiltGroup.add(hoodBadge);
  }

  // Llamas de Turbo en escapes
  const boostFlameGroup = new THREE.Group();
  boostFlameGroup.visible = false;
  const flameOuterGeo = trackRes(new THREE.ConeGeometry(0.11, 0.75, 10));
  flameOuterGeo.rotateX(-Math.PI / 2);
  const flameMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const flameInnerGeo = trackRes(new THREE.ConeGeometry(0.06, 0.48, 8));
  flameInnerGeo.rotateX(-Math.PI / 2);
  const flameInnerMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
    }),
  );

  for (const px of pipeOffsets) {
    const outer = new THREE.Mesh(flameOuterGeo, flameMat);
    outer.position.set(px, groundClearance + 0.05, -halfLen - 0.48);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.set(px, groundClearance + 0.05, -halfLen - 0.36);
    boostFlameGroup.add(outer, inner);
  }
  chassisTiltGroup.add(boostFlameGroup);

  // Chispas / brillo de derrape junto a ruedas traseras
  const glowGeo = trackRes(new THREE.SphereGeometry(0.28, 10, 10));
  const driftGlowMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const driftGlowLeft = new THREE.Mesh(glowGeo, driftGlowMat);
  const driftGlowRight = new THREE.Mesh(glowGeo, driftGlowMat);
  driftGlowLeft.position.set(d.trackWidth * 0.5, 0.14, wheelZRear - 0.2);
  driftGlowRight.position.set(-d.trackWidth * 0.5, 0.14, wheelZRear - 0.2);
  driftGlowLeft.visible = false;
  driftGlowRight.visible = false;
  root.add(driftGlowLeft, driftGlowRight);

  // 5. Cuatro ruedas reales con neumático, llanta de 5 radios y disco de freno
  const tireGeo = trackRes(
    new THREE.CylinderGeometry(d.wheelRadius, d.wheelRadius, d.wheelWidth, 20),
  );
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = trackRes(
    new THREE.CylinderGeometry(d.wheelRadius * 0.66, d.wheelRadius * 0.66, d.wheelWidth + 0.02, 14),
  );
  rimGeo.rotateZ(Math.PI / 2);

  const hubGeo = trackRes(
    new THREE.CylinderGeometry(d.wheelRadius * 0.24, d.wheelRadius * 0.24, d.wheelWidth + 0.04, 10),
  );
  hubGeo.rotateZ(Math.PI / 2);

  const spokeGeo = trackRes(
    new THREE.BoxGeometry(d.wheelWidth + 0.03, d.wheelRadius * 1.18, 0.065),
  );

  const createWheelAssembly = (): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    wg.add(tire, rim, hub);

    for (let s = 0; s < 3; s += 1) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      wg.add(spoke);
    }
    return wg;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(d.trackWidth * 0.5, d.wheelRadius, wheelZFront);
  const wheelFL = createWheelAssembly();
  frontLeftPivot.add(wheelFL);
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-d.trackWidth * 0.5, d.wheelRadius, wheelZFront);
  const wheelFR = createWheelAssembly();
  frontRightPivot.add(wheelFR);
  root.add(frontRightPivot);

  const wheelRL = createWheelAssembly();
  wheelRL.position.set(d.trackWidth * 0.5, d.wheelRadius, wheelZRear);
  root.add(wheelRL);

  const wheelRR = createWheelAssembly();
  wheelRR.position.set(-d.trackWidth * 0.5, d.wheelRadius, wheelZRear);
  root.add(wheelRR);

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
