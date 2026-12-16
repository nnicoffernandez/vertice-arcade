import { Check, Sparkles, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Racing3DPlayerSetup } from '../../shared/racing3d/types.ts';
import {
  getRacing3DColorById,
  getRacing3DVehicleById,
} from '../../shared/racing3d/vehicles.ts';
import { buildRealisticCarMesh, type CarVisualHandles } from './carBuilder.ts';

interface MultiplayerShowroom3DProps {
  setups: Racing3DPlayerSetup[];
  focusedPlayerId?: string | null;
  onSelectPlayer?: (playerId: string) => void;
}

interface PlatformSlot {
  x: number;
  y: number;
  z: number;
  baseYaw: number;
}

function getPlatformSlots(count: number): PlatformSlot[] {
  if (count <= 1) {
    return [{ x: 0, y: 0, z: 0, baseYaw: -0.35 }];
  }
  if (count === 2) {
    return [
      { x: -3.6, y: 0, z: 0, baseYaw: -0.2 },
      { x: 3.6, y: 0, z: 0, baseYaw: -0.45 },
    ];
  }
  if (count === 3) {
    return [
      { x: -5.4, y: 0, z: -0.4, baseYaw: -0.15 },
      { x: 0, y: 0, z: 0.2, baseYaw: -0.35 },
      { x: 5.4, y: 0, z: -0.4, baseYaw: -0.5 },
    ];
  }
  if (count === 4) {
    return [
      { x: -6.6, y: 0, z: -0.8, baseYaw: -0.12 },
      { x: -2.2, y: 0, z: 0.1, baseYaw: -0.28 },
      { x: 2.2, y: 0, z: 0.1, baseYaw: -0.38 },
      { x: 6.6, y: 0, z: -0.8, baseYaw: -0.52 },
    ];
  }

  // 5 a 8 jugadores: dos filas escalonadas (anfiteatro)
  const slots: PlatformSlot[] = [
    // Fila delantera (4 puestos, z = 1.9)
    { x: -5.6, y: 0, z: 1.8, baseYaw: -0.18 },
    { x: -1.9, y: 0, z: 2.1, baseYaw: -0.28 },
    { x: 1.9, y: 0, z: 2.1, baseYaw: -0.38 },
    { x: 5.6, y: 0, z: 1.8, baseYaw: -0.48 },
    // Fila trasera elevada (4 puestos, y = 0.65, z = -3.4)
    { x: -5.6, y: 0.65, z: -3.4, baseYaw: -0.18 },
    { x: -1.9, y: 0.65, z: -3.2, baseYaw: -0.28 },
    { x: 1.9, y: 0.65, z: -3.2, baseYaw: -0.38 },
    { x: 5.6, y: 0.65, z: -3.4, baseYaw: -0.48 },
  ];
  return slots.slice(0, count);
}

interface ProjectedTag {
  playerId: string;
  setup: Racing3DPlayerSetup;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export function MultiplayerShowroom3D({
  setups,
  focusedPlayerId,
  onSelectPlayer,
}: MultiplayerShowroom3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [projectedTags, setProjectedTags] = useState<ProjectedTag[]>([]);

  // Refs de Three.js
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const carsMapRef = useRef<
    Map<
      string,
      {
        handles: CarVisualHandles;
        signature: string;
        baseSlot: PlatformSlot;
        spotLight?: THREE.SpotLight;
        neonRing?: THREE.Mesh;
      }
    >
  >(new Map());

  const setupsRef = useRef(setups);
  setupsRef.current = setups;

  // Montaje de escena Three.js
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;

    // Luces generales de la sala
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x090d16, 1.2);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(10, 18, 12);
    scene.add(sun);

    const backFill = new THREE.DirectionalLight(0x38bdf8, 1.1);
    backFill.position.set(-12, 12, -14);
    scene.add(backFill);

    // Suelo reflectivo del showroom
    const floorGeo = new THREE.PlaneGeometry(60, 40);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.32,
      metalness: 0.85,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.02;
    scene.add(floorMesh);

    // Cuadrícula decorativa cyberpunk sutil en el suelo
    const gridHelper = new THREE.GridHelper(50, 50, 0x1e293b, 0x0f172a);
    gridHelper.position.y = 0.001;
    scene.add(gridHelper);

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 120);
    cameraRef.current = camera;

    const updateCameraAndSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width || 800));
      const h = Math.max(220, Math.floor(rect.height || 420));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      // Ajustar posición de cámara según cantidad de jugadores
      const count = setupsRef.current.length;
      if (count <= 1) {
        camera.position.set(0, 2.4, 7.2);
        camera.lookAt(0, 0.7, 0);
      } else if (count <= 4) {
        const spread = count >= 3 ? 9.5 : 7.8;
        camera.position.set(0, 3.2, spread + 3.2);
        camera.lookAt(0, 0.8, 0);
      } else {
        // 5-8 jugadores
        camera.position.set(0, 5.8, 14.8);
        camera.lookAt(0, 0.9, -0.6);
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
    };

    updateCameraAndSize();
    const ro = new ResizeObserver(updateCameraAndSize);
    ro.observe(container);

    let raf = 0;
    let prevMs = performance.now();
    let lastTagSyncMs = 0;
    let rotTime = 0;
    const tempVec = new THREE.Vector3();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prevMs) / 1000);
      prevMs = now;
      rotTime += dt;

      // Rotación suave sincronizada de cada podio
      for (const [, carData] of carsMapRef.current) {
        const rot = carData.baseSlot.baseYaw + Math.sin(rotTime * 0.45) * 0.12;
        carData.handles.root.rotation.y = rot;
      }

      renderer.render(scene, camera);

      // Proyectar etiquetas 2D a ~15 fps (no en cada frame de 60 Hz) para evitar re-renders React
      if (container && now - lastTagSyncMs >= 66) {
        lastTagSyncMs = now;
        const rect = container.getBoundingClientRect();
        const tags: ProjectedTag[] = [];
        const setupsById = new Map(setupsRef.current.map((s) => [s.playerId, s]));

        for (const [playerId, carData] of carsMapRef.current) {
          const setup = setupsById.get(playerId);
          if (!setup) continue;

          tempVec.set(carData.baseSlot.x, carData.baseSlot.y + 1.85, carData.baseSlot.z);
          tempVec.project(camera);

          const isInside = tempVec.z < 1.0;
          const screenX = ((tempVec.x + 1) * 0.5) * rect.width;
          const screenY = ((-tempVec.y + 1) * 0.5) * rect.height;

          tags.push({
            playerId,
            setup,
            screenX,
            screenY,
            visible: isInside,
          });
        }
        setProjectedTags(tags);
      }

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const [, item] of carsMapRef.current) {
        scene.remove(item.handles.root);
        item.handles.dispose();
      }
      carsMapRef.current.clear();
      sceneRef.current = null;
      floorGeo.dispose();
      floorMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  // Sincronización en tiempo real de los 1-8 autos cuando cambian setups
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const slots = getPlatformSlots(setups.length);
    const activePlayerIds = new Set(setups.map((s) => s.playerId));

    // Eliminar jugadores que hayan salido
    for (const [playerId, data] of carsMapRef.current) {
      if (!activePlayerIds.has(playerId)) {
        scene.remove(data.handles.root);
        data.handles.dispose();
        carsMapRef.current.delete(playerId);
      }
    }

    // Actualizar o crear vehículos
    setups.forEach((setup, idx) => {
      const slot = slots[idx] || { x: 0, y: 0, z: 0, baseYaw: 0 };
      const colorOpt = getRacing3DColorById(setup.colorId);

      const sig = `${setup.vehicleId}|${setup.colorId}|${setup.finishId ?? 'brillante'}|${setup.rimStyleId ?? 'cinco-radios'}|${setup.rimColorId}|${setup.caliperColorId ?? 'rojo'}|${setup.spoilerId ?? 'serie'}|${setup.decalId}|${setup.windowTintId ?? 'oscuro'}|${idx}`;

      const existing = carsMapRef.current.get(setup.playerId);

      if (!existing || existing.signature !== sig) {
        if (existing) {
          scene.remove(existing.handles.root);
          existing.handles.dispose();
        }

        const handles = buildRealisticCarMesh({
          vehicleId: setup.vehicleId,
          colorId: setup.colorId,
          finishId: setup.finishId,
          rimStyleId: setup.rimStyleId,
          rimColorId: setup.rimColorId,
          caliperColorId: setup.caliperColorId,
          spoilerId: setup.spoilerId,
          decalId: setup.decalId,
          windowTintId: setup.windowTintId,
          raceNumber: idx + 1,
          castShadow: true,
        });

        // Plataforma individual iluminada bajo el auto
        const podiumGroup = new THREE.Group();
        const baseGeo = new THREE.CylinderGeometry(2.7, 2.9, 0.22, 32);
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.8,
          roughness: 0.24,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = -0.11;
        podiumGroup.add(baseMesh);

        // Anillo de neón reflectivo con el color del auto
        const ringGeo = new THREE.RingGeometry(2.55, 2.72, 36);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(colorOpt.hex),
          transparent: true,
          opacity: 0.9,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = 0.01;
        podiumGroup.add(ringMesh);

        handles.root.add(podiumGroup);

        // Posicionar en su slot
        handles.root.position.set(slot.x, slot.y, slot.z);
        handles.root.rotation.y = slot.baseYaw;
        scene.add(handles.root);

        carsMapRef.current.set(setup.playerId, {
          handles,
          signature: sig,
          baseSlot: slot,
          neonRing: ringMesh,
        });
      } else {
        // Actualizar posición de slot si cambió la grilla
        existing.baseSlot = slot;
        existing.handles.root.position.set(slot.x, slot.y, slot.z);
      }
    });
  }, [setups]);

  return (
    <div ref={hostRef} className="relative w-full h-full min-h-[320px] select-none overflow-hidden">
      {/* Superposición 2D: Etiquetas flotantes sobre cada automóvil */}
      {projectedTags.map((tag) => {
        if (!tag.visible) return null;
        const vDef = getRacing3DVehicleById(tag.setup.vehicleId);
        const isFocused = focusedPlayerId === tag.playerId;
        const isReady = tag.setup.ready;

        return (
          <div
            key={tag.playerId}
            onClick={() => onSelectPlayer?.(tag.playerId)}
            style={{
              position: 'absolute',
              left: `${tag.screenX}px`,
              top: `${tag.screenY}px`,
              transform: 'translate(-50%, -100%)',
              pointerEvents: 'auto',
            }}
            className={`cursor-pointer transition-transform duration-150 group ${
              isFocused ? 'scale-105 z-20' : 'hover:scale-102 z-10'
            }`}
          >
            <div
              className={`flex flex-col items-center px-3.5 py-2 rounded-2xl backdrop-blur-md border shadow-xl transition-all ${
                isReady
                  ? 'bg-slate-900/85 border-emerald-500/50 shadow-emerald-500/20'
                  : isFocused
                    ? 'bg-slate-900/90 border-cyan-400/60 shadow-cyan-500/20'
                    : 'bg-slate-900/75 border-white/15 hover:border-white/30'
              }`}
            >
              {/* Apodo y badge de estado */}
              <div className="flex items-center gap-2">
                <div
                  className="w-2.5 h-2.5 rounded-full ring-2 ring-white/30 shrink-0"
                  style={{ backgroundColor: tag.setup.colorHex || '#38BDF8' }}
                />
                <span className="font-display font-black text-sm text-white tracking-wide truncate max-w-[130px]">
                  {tag.setup.nickname}
                </span>
                {isReady ? (
                  <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 animate-pulse">
                    <Check className="w-2.5 h-2.5" /> ¡LISTO!
                  </span>
                ) : (
                  <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[10px] font-semibold text-amber-300">
                    <Wrench className="w-2.5 h-2.5 animate-spin" /> Editando...
                  </span>
                )}
              </div>

              {/* Modelo de automóvil */}
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-300">
                <span className="font-semibold text-cyan-300">{vDef.name}</span>
                <span className="text-white/30">·</span>
                <span className="text-[10px] text-slate-400">{vDef.classLabel}</span>
              </div>
            </div>

            {/* Triangulito indicador inferior hacia el techo del auto */}
            <div
              className={`w-0 h-0 mx-auto border-x-4 border-x-transparent border-t-6 ${
                isReady
                  ? 'border-t-emerald-500/50'
                  : isFocused
                    ? 'border-t-cyan-400/60'
                    : 'border-t-white/20'
              }`}
            />
          </div>
        );
      })}

      {/* Marca de agua decorativa */}
      <div className="absolute top-4 left-5 pointer-events-none flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase tracking-widest bg-black/40 px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-md">
        <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
        <span>Showroom Multijugador en Vivo ({setups.length}/8)</span>
      </div>
    </div>
  );
}
