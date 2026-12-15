import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DRimColorId,
  Racing3DVehicleId,
} from '../../shared/racing3d/types.ts';
import { buildRealisticCarMesh, type CarVisualHandles } from './carBuilder.ts';

interface GaragePreview3DProps {
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  rimColorId: Racing3DRimColorId;
  decalId: Racing3DDecalId;
  raceNumber?: number;
  accentHex?: string;
}

/**
 * Visor interactivo 3D en tiempo real para el Garaje de Vértice Racing 3D.
 * Renderiza el automóvil seleccionado girando sobre una plataforma de exhibición iluminada.
 */
export function GaragePreview3D({
  vehicleId,
  colorId,
  rimColorId,
  decalId,
  raceNumber = 1,
  accentHex = '#38BDF8',
}: GaragePreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const carRef = useRef<CarVisualHandles | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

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
    renderer.toneMappingExposure = 1.15;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(6, 9, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(new THREE.Color(accentHex), 1.4);
    rimLight.position.set(-7, 4, -6);
    scene.add(rimLight);

    // Plataforma giratoria de estudio
    const baseGeo = new THREE.CylinderGeometry(3.2, 3.45, 0.24, 40);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.28,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.12;
    scene.add(baseMesh);

    const ringGeo = new THREE.RingGeometry(3.05, 3.2, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.8,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.01;
    scene.add(ringMesh);

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 100);
    camera.position.set(4.9, 2.15, 5.2);
    camera.lookAt(0, 0.65, 0);

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width || 480));
      const h = Math.max(150, Math.floor(rect.height || 260));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let raf = 0;
    let angle = 0.55;
    let prevTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      angle += dt * 0.42;
      if (carRef.current) {
        carRef.current.root.rotation.y = angle;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (carRef.current) {
        scene.remove(carRef.current.root);
        carRef.current.dispose();
        carRef.current = null;
      }
      sceneRef.current = null;
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [accentHex]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const prevYaw = carRef.current?.root.rotation.y ?? 0.55;
    if (carRef.current) {
      scene.remove(carRef.current.root);
      carRef.current.dispose();
      carRef.current = null;
    }

    const built = buildRealisticCarMesh({
      vehicleId,
      colorId,
      rimColorId,
      decalId,
      raceNumber,
      castShadow: false,
    });
    built.root.rotation.y = prevYaw;
    scene.add(built.root);
    carRef.current = built;
  }, [vehicleId, colorId, rimColorId, decalId, raceNumber]);

  return <div ref={hostRef} className="w-full h-full min-h-[200px]" />;
}
