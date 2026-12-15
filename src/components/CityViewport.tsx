import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STRUCTURE_CATALOG } from '../game/catalog';
import {
  buildCartoonVehicle,
  buildInstancedForest,
  buildRoadMesh,
  buildStructureModel,
  createMaterialBank,
  MaterialBank,
} from '../game/models';
import { createProceduralTextureBank, ProceduralTextureBank } from '../game/textures';
import {
  ActiveTool,
  CameraPreset,
  CityWorldState,
  GraphicsQuality,
  PlacedStructure,
} from '../game/types';
import {
  buildOccupancyMap,
  canPlaceStructure,
  computeRoadMask,
  generateValleyTrees,
  getOrientedFootprint,
  gridToWorldCenter,
  isRiverTile,
  TILE_SIZE,
  worldToGridCoord,
} from '../game/worldState';

interface CityViewportProps {
  worldState: CityWorldState;
  activeTool: ActiveTool;
  buildRotation: 0 | 1 | 2 | 3;
  selectedStructureId: string | null;
  cameraRequest: { preset: CameraPreset; seq: number } | null;
  scenicOrbitMode?: boolean;
  graphicsQuality?: GraphicsQuality;
  cameraSpeed?: number;
  invertZoom?: boolean;
  onPlaceAt: (gx: number, gz: number) => void;
  onRemoveStructure: (id: string) => void;
  onSelectStructure: (id: string | null) => void;
  onHoverTileChange?: (info: { gx: number; gz: number; valid: boolean; reason?: string } | null) => void;
}

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _panDelta = new THREE.Vector3();
const _skyDay = new THREE.Color(0x8fd6ff);
const _skySunset = new THREE.Color(0xf69a6f);
const _skyNight = new THREE.Color(0x13203b);
const _skyCloudy = new THREE.Color(0x9fb4c7);
const _skyRain = new THREE.Color(0x63788f);
const _tmpSky = new THREE.Color();
const _tmpSunColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => {
          // Avoid disposing shared material bank instances when tagged, or check map
          if ((m as THREE.MeshStandardMaterial).map && (m as unknown as { __roadMat?: boolean }).__roadMat) {
            m.dispose();
          }
        });
      }
    }
  });
}

export const CityViewport: React.FC<CityViewportProps> = ({
  worldState,
  activeTool,
  buildRotation,
  selectedStructureId,
  cameraRequest,
  scenicOrbitMode = false,
  graphicsQuality = 'high',
  cameraSpeed = 1,
  invertZoom = false,
  onPlaceAt,
  onRemoveStructure,
  onSelectStructure,
  onHoverTileChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs synced from React props so the WebGL loop never tears down
  const worldStateRef = useRef(worldState);
  const activeToolRef = useRef(activeTool);
  const rotationRef = useRef(buildRotation);
  const selectedIdRef = useRef(selectedStructureId);
  const scenicOrbitRef = useRef(scenicOrbitMode);
  const graphicsQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const cameraSpeedRef = useRef(cameraSpeed);
  const invertZoomRef = useRef(invertZoom);
  const callbacksRef = useRef({
    onPlaceAt,
    onRemoveStructure,
    onSelectStructure,
    onHoverTileChange,
  });

  worldStateRef.current = worldState;
  activeToolRef.current = activeTool;
  rotationRef.current = buildRotation;
  selectedIdRef.current = selectedStructureId;
  scenicOrbitRef.current = scenicOrbitMode;
  graphicsQualityRef.current = graphicsQuality;
  cameraSpeedRef.current = cameraSpeed;
  invertZoomRef.current = invertZoom;
  callbacksRef.current = {
    onPlaceAt,
    onRemoveStructure,
    onSelectStructure,
    onHoverTileChange,
  };

  // Scene rebuild trigger handles
  const rebuildStructuresRef = useRef<(() => void) | null>(null);
  const rebuildBoundaryRef = useRef<(() => void) | null>(null);
  const rebuildSelectionRef = useRef<(() => void) | null>(null);
  const applyCameraPresetRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const applyGraphicsQualityRef = useRef<((q: GraphicsQuality) => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8fd6ff);
    scene.fog = new THREE.FogExp2(0x8fd6ff, 0.0042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      480
    );
    camera.position.set(34, 34, 42);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.22;
    controls.minDistance = 14;
    controls.maxDistance = 135;
    controls.screenSpacePanning = false;
    controls.target.set(-2, 0, 0);
    controls.update();

    // Camera transition state
    let camTransition: {
      pos: THREE.Vector3;
      target: THREE.Vector3;
    } | null = null;

    controls.addEventListener('start', () => {
      camTransition = null;
    });

    applyCameraPresetRef.current = (preset: CameraPreset) => {
      const t = controls.target.clone();
      if (preset === 'isometric') {
        camTransition = {
          pos: new THREE.Vector3(t.x + 36, 34, t.z + 40),
          target: new THREE.Vector3(-2, 0, 0),
        };
      } else if (preset === 'top') {
        camTransition = {
          pos: new THREE.Vector3(t.x, 78, t.z + 6),
          target: t.clone(),
        };
      } else if (preset === 'street') {
        camTransition = {
          pos: new THREE.Vector3(t.x + 14, 9.5, t.z + 18),
          target: new THREE.Vector3(t.x - 4, 1.8, t.z),
        };
      } else {
        camTransition = {
          pos: new THREE.Vector3(0, 62, 74),
          target: new THREE.Vector3(0, 0, 0),
        };
      }
    };

    // 3-Point Outdoor Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x5d7a47, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.75);
    sunLight.position.set(45, 65, 35);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 210;
    const shadowBound = 72;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xcbe8ff, 0.45);
    rimLight.position.set(-40, 28, -45);
    scene.add(rimLight);

    applyGraphicsQualityRef.current = (q: GraphicsQuality) => {
      if (isSoftwareGl) {
        renderer.setPixelRatio(1);
        renderer.shadowMap.enabled = false;
        sunLight.castShadow = false;
        return;
      }
      if (q === 'low') {
        renderer.setPixelRatio(1);
        renderer.shadowMap.enabled = false;
        sunLight.castShadow = false;
      } else if (q === 'medium') {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
        renderer.shadowMap.enabled = true;
        sunLight.castShadow = true;
      } else {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        sunLight.castShadow = true;
      }
      renderer.shadowMap.needsUpdate = true;
    };
    applyGraphicsQualityRef.current(graphicsQualityRef.current);

    // Procedural textures & materials
    const textures: ProceduralTextureBank = createProceduralTextureBank(renderer);
    const mats: MaterialBank = createMaterialBank(textures);

    // Terrain Base (360 x 360 valley extending smoothly to fog horizon)
    const valleyGroup = new THREE.Group();
    const grassMat = new THREE.MeshStandardMaterial({
      map: textures.grass,
      roughness: 0.92,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      grassMat
    );
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.02;
    groundMesh.receiveShadow = true;
    valleyGroup.add(groundMesh);

    // Natural stylized perimeter hills outside the playable 40x40 area
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x5c9c4a,
      roughness: 0.9,
      metalness: 0.0,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x8a97a6,
      roughness: 0.85,
      metalness: 0.05,
    });
    const hillCoords: [number, number, number, number][] = [
      [-115, -105, 34, 15],
      [-60, -120, 28, 12],
      [20, -125, 36, 16],
      [105, -110, 32, 14],
      [125, -35, 30, 13],
      [125, 55, 35, 16],
      [95, 120, 32, 14],
      [-15, 128, 38, 15],
      [-105, 115, 34, 14],
      [-125, 25, 30, 12],
      [-122, -45, 26, 10],
    ];
    for (const [hx, hz, rad, height] of hillCoords) {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(rad, height, 7),
        hillMat
      );
      hill.position.set(hx, height * 0.45, hz);
      hill.rotation.y = (hx + hz) * 0.05;
      hill.receiveShadow = true;
      valleyGroup.add(hill);

      const outcrop = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rad * 0.22, 0),
        rockMat
      );
      outcrop.position.set(hx + rad * 0.25, 1.4, hz - rad * 0.15);
      outcrop.castShadow = true;
      outcrop.receiveShadow = true;
      valleyGroup.add(outcrop);
    }

    // Winding River tiles (non-Z-fighting water plane + stone riverbanks)
    const waterMat = new THREE.MeshStandardMaterial({
      map: textures.water,
      roughness: 0.14,
      metalness: 0.15,
    });
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xc2b280,
      roughness: 0.92,
      metalness: 0.0,
    });
    const riverGroup = new THREE.Group();
    const riverCols = worldStateRef.current.riverColumns;
    for (let gz = -26; gz <= 26; gz++) {
      const centerGx = riverCols[gz];
      if (centerGx === undefined) continue;
      const worldZ = (gz + 0.5) * TILE_SIZE;
      const worldX = (centerGx + 1) * TILE_SIZE;

      const bank = new THREE.Mesh(
        new THREE.BoxGeometry(TILE_SIZE * 2.35, 0.06, TILE_SIZE + 0.2),
        bankMat
      );
      bank.position.set(worldX, -0.02, worldZ);
      bank.receiveShadow = true;
      riverGroup.add(bank);

      const waterTile = new THREE.Mesh(
        new THREE.BoxGeometry(TILE_SIZE * 2.02, 0.08, TILE_SIZE + 0.05),
        waterMat
      );
      waterTile.position.set(worldX, 0.015, worldZ);
      waterTile.receiveShadow = true;
      riverGroup.add(waterTile);
    }
    valleyGroup.add(riverGroup);
    scene.add(valleyGroup);

    // Dynamic World Groups
    const structuresGroup = new THREE.Group();
    scene.add(structuresGroup);

    const forestContainer = new THREE.Group();
    scene.add(forestContainer);
    let forestDisposer: (() => void) | null = null;

    const boundaryGroup = new THREE.Group();
    scene.add(boundaryGroup);

    const gridHelperGroup = new THREE.Group();
    scene.add(gridHelperGroup);

    const selectionRingGroup = new THREE.Group();
    scene.add(selectionRingGroup);

    // Hover Ghost Preview Mesh
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;
    const ghostBoxMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ghostBox = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.45, 1),
      ghostBoxMat
    );
    ghostBox.position.y = 0.24;
    const ghostOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.45, 1)),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );
    ghostOutline.position.y = 0.24;
    // Direction arrow on ghost
    const arrowMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.9, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    arrowMesh.rotation.x = Math.PI / 2;
    arrowMesh.position.set(0, 0.52, 0.9);
    ghostGroup.add(ghostBox, ghostOutline, arrowMesh);
    scene.add(ghostGroup);

    // Ambient Clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    const clouds: { mesh: THREE.Group; speed: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const cGroup = new THREE.Group();
      const puffCount = 3 + (i % 3);
      for (let p = 0; p < puffCount; p++) {
        const puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(2.6 + (p % 2) * 1.1, 1),
          cloudMat
        );
        puff.position.set((p - 1) * 2.4, (p % 2) * 0.6, (p % 3 - 1) * 0.9);
        puff.scale.set(1.3, 0.72, 1.0);
        cGroup.add(puff);
      }
      cGroup.position.set(
        -110 + (i * 23) % 220,
        28 + (i % 4) * 4,
        -100 + ((i * 41) % 200)
      );
      cloudsGroup.add(cGroup);
      clouds.push({ mesh: cGroup, speed: 1.4 + (i % 4) * 0.55 });
    }
    scene.add(cloudsGroup);

    // Rain Particles
    const rainCount = 900;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 110;
      rainPos[i * 3 + 1] = Math.random() * 38;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbe7ff,
      size: 0.32,
      transparent: true,
      opacity: 0.65,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // Starter & Dynamic Vehicles moving on road tiles
    const vehiclesGroup = new THREE.Group();
    scene.add(vehiclesGroup);
    interface ActiveVehicle {
      mesh: THREE.Group;
      axis: 'x' | 'z';
      fixedCoord: number;
      minCoord: number;
      maxCoord: number;
      pos: number;
      dir: 1 | -1;
      speed: number;
    }
    const activeVehicles: ActiveVehicle[] = [];
    const animatedRotors: THREE.Object3D[] = [];
    let structureMeshMap = new Map<string, THREE.Object3D>();

    const rebuildVehicles = (state: CityWorldState) => {
      while (vehiclesGroup.children.length > 0) {
        const c = vehiclesGroup.children[0];
        vehiclesGroup.remove(c);
      }
      activeVehicles.length = 0;

      // Spawn cartoon vehicles along the main road spans
      const roadSet = new Set<string>();
      for (const s of state.structures) {
        if (STRUCTURE_CATALOG[s.kind].isRoad) {
          roadSet.add(`${s.gx},${s.gz}`);
        }
      }

      if (roadSet.has('0,0')) {
        let minX = 0;
        let maxX = 0;
        while (roadSet.has(`${minX - 1},0`)) minX--;
        while (roadSet.has(`${maxX + 1},0`)) maxX++;
        if (maxX - minX >= 3) {
          const colors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981];
          for (let i = 0; i < 3; i++) {
            const isTruck = i === 1;
            const car = buildCartoonVehicle(colors[i], isTruck, mats);
            const startWorldX =
              (minX + ((i + 1) / 4) * (maxX - minX) + 0.5) * TILE_SIZE;
            const laneOffset = i % 2 === 0 ? 0.75 : -0.75;
            car.position.set(startWorldX, 0.08, 0.5 * TILE_SIZE + laneOffset);
            car.rotation.y = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
            vehiclesGroup.add(car);
            activeVehicles.push({
              mesh: car,
              axis: 'x',
              fixedCoord: 0.5 * TILE_SIZE + laneOffset,
              minCoord: (minX + 0.5) * TILE_SIZE,
              maxCoord: (maxX + 0.5) * TILE_SIZE,
              pos: startWorldX,
              dir: i % 2 === 0 ? 1 : -1,
              speed: isTruck ? 4.2 : 6.0 + i * 0.7,
            });
          }
        }
      }

      if (roadSet.has('-2,-1') && roadSet.has('-2,1')) {
        let minZ = 0;
        let maxZ = 0;
        while (roadSet.has(`-2,${minZ - 1}`)) minZ--;
        while (roadSet.has(`-2,${maxZ + 1}`)) maxZ++;
        if (maxZ - minZ >= 3) {
          const truck = buildCartoonVehicle(0x16a34a, true, mats);
          const laneX = -1.5 * TILE_SIZE - 0.65;
          const startZ = (minZ + 1) * TILE_SIZE;
          truck.position.set(laneX, 0.08, startZ);
          vehiclesGroup.add(truck);
          activeVehicles.push({
            mesh: truck,
            axis: 'z',
            fixedCoord: laneX,
            minCoord: (minZ + 0.5) * TILE_SIZE,
            maxCoord: (maxZ + 0.5) * TILE_SIZE,
            pos: startZ,
            dir: 1,
            speed: 4.6,
          });
        }
      }
    };

    const rebuildBoundaryAndGrid = () => {
      const state = worldStateRef.current;
      while (boundaryGroup.children.length > 0) {
        const ch = boundaryGroup.children[0];
        boundaryGroup.remove(ch);
      }
      while (gridHelperGroup.children.length > 0) {
        const ch = gridHelperGroup.children[0];
        gridHelperGroup.remove(ch);
      }

      const halfWorld = state.unlockedRadius * TILE_SIZE;
      const borderMat = new THREE.LineBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.75,
      });
      const borderPts = [
        new THREE.Vector3(-halfWorld, 0.08, -halfWorld),
        new THREE.Vector3(halfWorld, 0.08, -halfWorld),
        new THREE.Vector3(halfWorld, 0.08, halfWorld),
        new THREE.Vector3(-halfWorld, 0.08, halfWorld),
        new THREE.Vector3(-halfWorld, 0.08, -halfWorld),
      ];
      const borderLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(borderPts),
        borderMat
      );
      boundaryGroup.add(borderLine);

      // Corner boundary posts
      const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.3, 8);
      const postMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.5,
      });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(sx * halfWorld, 0.65, sz * halfWorld);
          post.castShadow = true;
          boundaryGroup.add(post);
        }
      }

      // Build grid lines (shown when placing or bulldozing)
      const gridSize = state.unlockedRadius * 2 * TILE_SIZE;
      const grid = new THREE.GridHelper(
        gridSize,
        state.unlockedRadius * 2,
        0xffffff,
        0xffffff
      );
      grid.position.y = 0.03;
      const gMat = grid.material as THREE.Material;
      gMat.transparent = true;
      gMat.opacity = 0.22;
      gridHelperGroup.add(grid);
    };

    const rebuildStructuresAndForest = () => {
      const state = worldStateRef.current;

      while (structuresGroup.children.length > 0) {
        const ch = structuresGroup.children[0];
        structuresGroup.remove(ch);
        disposeObjectTree(ch);
      }
      animatedRotors.length = 0;
      structureMeshMap = new Map();

      const roadCoords = new Set<string>();
      for (const s of state.structures) {
        if (STRUCTURE_CATALOG[s.kind].isRoad) {
          roadCoords.add(`${s.gx},${s.gz}`);
        }
      }

      for (const s of state.structures) {
        const item = STRUCTURE_CATALOG[s.kind];
        let model: THREE.Group;

        if (item.isRoad) {
          const mask = computeRoadMask(s.gx, s.gz, roadCoords);
          const isBridge = isRiverTile(s.gx, s.gz, state.riverColumns);
          model = buildRoadMesh(
            s.kind as 'road_street' | 'road_avenue',
            mask,
            isBridge,
            TILE_SIZE,
            textures,
            mats
          );
        } else {
          model = buildStructureModel(
            s.kind,
            TILE_SIZE,
            mats,
            textures,
            animatedRotors
          );
          model.rotation.y = -s.rotation * (Math.PI / 2);
        }

        const center = gridToWorldCenter(
          s.gx,
          s.gz,
          s.width,
          s.depth,
          TILE_SIZE
        );
        model.position.set(center.x, 0, center.z);
        model.userData.structureId = s.id;
        structuresGroup.add(model);
        structureMeshMap.set(s.id, model);
      }

      // Rebuild instanced forest avoiding occupied tiles
      while (forestContainer.children.length > 0) {
        forestContainer.remove(forestContainer.children[0]);
      }
      if (forestDisposer) {
        forestDisposer();
        forestDisposer = null;
      }
      const trees = generateValleyTrees(state);
      const forest = buildInstancedForest(trees, mats);
      forestContainer.add(forest.group);
      forestDisposer = forest.dispose;

      rebuildVehicles(state);
    };

    const rebuildSelectionRing = () => {
      while (selectionRingGroup.children.length > 0) {
        const ch = selectionRingGroup.children[0];
        selectionRingGroup.remove(ch);
      }
      const selId = selectedIdRef.current;
      if (!selId) return;
      const target = worldStateRef.current.structures.find((s) => s.id === selId);
      if (!target) return;

      const center = gridToWorldCenter(
        target.gx,
        target.gz,
        target.width,
        target.depth,
        TILE_SIZE
      );
      const w = target.width * TILE_SIZE + 0.35;
      const d = target.depth * TILE_SIZE + 0.35;
      const ringGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.25, d));
      const ring = new THREE.LineSegments(
        ringGeo,
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      );
      ring.position.set(center.x, 0.16, center.z);
      selectionRingGroup.add(ring);
    };

    rebuildStructuresRef.current = rebuildStructuresAndForest;
    rebuildBoundaryRef.current = rebuildBoundaryAndGrid;
    rebuildSelectionRef.current = rebuildSelectionRing;

    rebuildBoundaryAndGrid();
    rebuildStructuresAndForest();
    rebuildSelectionRing();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting & Pointer Interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const getTileUnderPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
      if (!hit) return null;
      return worldToGridCoord(hit.x, hit.z, TILE_SIZE);
    };

    const updateGhostPreview = (clientX: number, clientY: number) => {
      const tool = activeToolRef.current;
      const coord = getTileUnderPointer(clientX, clientY);
      if (!coord) {
        ghostGroup.visible = false;
        callbacksRef.current.onHoverTileChange?.(null);
        return;
      }

      const state = worldStateRef.current;
      if (tool.mode === 'build') {
        const rot = rotationRef.current;
        const { width, depth } = getOrientedFootprint(tool.kind, rot);
        const center = gridToWorldCenter(
          coord.gx,
          coord.gz,
          width,
          depth,
          TILE_SIZE
        );
        const check = canPlaceStructure(
          state,
          tool.kind,
          coord.gx,
          coord.gz,
          rot
        );

        ghostGroup.visible = true;
        ghostGroup.position.set(center.x, 0, center.z);
        ghostBox.scale.set(width * TILE_SIZE - 0.15, 1, depth * TILE_SIZE - 0.15);
        ghostOutline.scale.set(width * TILE_SIZE - 0.15, 1, depth * TILE_SIZE - 0.15);
        ghostBoxMat.color.setHex(check.ok ? 0x10b981 : 0xf43f5e);
        arrowMesh.visible = !STRUCTURE_CATALOG[tool.kind].isRoad;
        arrowMesh.rotation.y = -rot * (Math.PI / 2);
        const dirOffset = (Math.max(width, depth) * TILE_SIZE) * 0.35;
        arrowMesh.position.set(
          Math.sin(rot * (Math.PI / 2)) * dirOffset,
          0.55,
          Math.cos(rot * (Math.PI / 2)) * dirOffset
        );

        callbacksRef.current.onHoverTileChange?.({
          gx: coord.gx,
          gz: coord.gz,
          valid: check.ok,
          reason: check.reason,
        });
      } else if (tool.mode === 'bulldoze') {
        const occ = buildOccupancyMap(state.structures);
        const target = occ.get(`${coord.gx},${coord.gz}`);
        if (target) {
          const center = gridToWorldCenter(
            target.gx,
            target.gz,
            target.width,
            target.depth,
            TILE_SIZE
          );
          ghostGroup.visible = true;
          ghostGroup.position.set(center.x, 0, center.z);
          ghostBox.scale.set(
            target.width * TILE_SIZE - 0.1,
            2.2,
            target.depth * TILE_SIZE - 0.1
          );
          ghostOutline.scale.set(
            target.width * TILE_SIZE - 0.1,
            2.2,
            target.depth * TILE_SIZE - 0.1
          );
          ghostBoxMat.color.setHex(0xef4444);
          arrowMesh.visible = false;
          callbacksRef.current.onHoverTileChange?.({
            gx: coord.gx,
            gz: coord.gz,
            valid: true,
            reason: `Remove ${STRUCTURE_CATALOG[target.kind].name}`,
          });
        } else {
          ghostGroup.visible = false;
          callbacksRef.current.onHoverTileChange?.({
            gx: coord.gx,
            gz: coord.gz,
            valid: false,
          });
        }
      } else {
        ghostGroup.visible = false;
        callbacksRef.current.onHoverTileChange?.({
          gx: coord.gx,
          gz: coord.gz,
          valid: true,
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (scenicOrbitRef.current) return;
      if (e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (scenicOrbitRef.current) {
        ghostGroup.visible = false;
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 28) return;
      lastHoverTime = now;
      updateGhostPreview(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (scenicOrbitRef.current) return;
      if (e.button !== 0) return;
      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (dist > 6) return; // Dragged camera, not a tile click

      const coord = getTileUnderPointer(e.clientX, e.clientY);
      if (!coord) return;

      const tool = activeToolRef.current;
      if (tool.mode === 'build') {
        callbacksRef.current.onPlaceAt(coord.gx, coord.gz);
      } else if (tool.mode === 'bulldoze') {
        const occ = buildOccupancyMap(worldStateRef.current.structures);
        const target = occ.get(`${coord.gx},${coord.gz}`);
        if (target) {
          callbacksRef.current.onRemoveStructure(target.id);
        }
      } else {
        const occ = buildOccupancyMap(worldStateRef.current.structures);
        const target = occ.get(`${coord.gx},${coord.gz}`);
        callbacksRef.current.onSelectStructure(target ? target.id : null);
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);

    // Keyboard WASD/Arrows pan + Q/E rotate
    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      keysDown.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Resize Observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Main Render & Simulation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let scenicElapsed = 0;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      const state = worldStateRef.current;
      const isScenic = scenicOrbitRef.current;

      // Grid helper visibility
      gridHelperGroup.visible =
        !isScenic && activeToolRef.current.mode !== 'inspect';
      if (isScenic) {
        ghostGroup.visible = false;
        controls.enabled = false;
        scenicElapsed += dt;
        const angle = 0.65 + scenicElapsed * 0.085;
        controls.target.set(0, 0.5, 0);
        camera.position.set(
          Math.cos(angle) * 44,
          25 + Math.sin(scenicElapsed * 0.25) * 2.5,
          Math.sin(angle) * 44
        );
      } else {
        controls.enabled = true;
        controls.zoomSpeed = invertZoomRef.current ? -1 : 1;
        controls.panSpeed = cameraSpeedRef.current;
      }

      // Keyboard Panning (WASD / Arrow keys) & Q/E Orbit
      const panSpeed = 38 * cameraSpeedRef.current * dt;
      if (
        !isScenic &&
        (keysDown.has('KeyW') ||
          keysDown.has('ArrowUp') ||
          keysDown.has('KeyS') ||
          keysDown.has('ArrowDown') ||
          keysDown.has('KeyA') ||
          keysDown.has('ArrowLeft') ||
          keysDown.has('KeyD') ||
          keysDown.has('ArrowRight'))
      ) {
        camTransition = null;
        camera.getWorldDirection(_camForward);
        _camForward.y = 0;
        _camForward.normalize();
        _camRight.crossVectors(_camForward, camera.up).normalize();

        _panDelta.set(0, 0, 0);
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp'))
          _panDelta.addScaledVector(_camForward, panSpeed);
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown'))
          _panDelta.addScaledVector(_camForward, -panSpeed);
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight'))
          _panDelta.addScaledVector(_camRight, panSpeed);
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft'))
          _panDelta.addScaledVector(_camRight, -panSpeed);

        controls.target.add(_panDelta);
        camera.position.add(_panDelta);
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -85, 85);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -85, 85);
      }

      if (!isScenic && (keysDown.has('KeyQ') || keysDown.has('KeyE'))) {
        camTransition = null;
        const rotAngle =
          (keysDown.has('KeyQ') ? 1 : -1) * 1.35 * cameraSpeedRef.current * dt;
        const offset = camera.position.clone().sub(controls.target);
        offset.applyAxisAngle(camera.up, rotAngle);
        camera.position.copy(controls.target).add(offset);
      }

      // Smooth damped camera preset transitions
      if (camTransition) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camTransition.pos.x,
          lambda,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camTransition.pos.y,
          lambda,
          dt
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camTransition.pos.z,
          lambda,
          dt
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camTransition.target.x,
          lambda,
          dt
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camTransition.target.y,
          lambda,
          dt
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camTransition.target.z,
          lambda,
          dt
        );
        if (camera.position.distanceTo(camTransition.pos) < 0.15) {
          camTransition = null;
        }
      }

      controls.update();

      // Day/Night & Weather Lighting Interpolation
      const hour = state.timeOfDay;
      const sunAngle = ((hour - 6) / 12) * Math.PI;
      const isDay = hour >= 6 && hour <= 18.5;
      const sunElevation = Math.sin(sunAngle);

      if (isDay) {
        sunLight.position.set(
          Math.cos(sunAngle) * 75,
          Math.max(12, sunElevation * 78),
          35
        );
      } else {
        sunLight.position.set(-40, 52, -35);
      }

      // Night factor 0 (noon) -> 1 (midnight)
      let nightFactor = 0;
      if (hour < 6 || hour >= 19.5) nightFactor = 1;
      else if (hour < 7.5) nightFactor = 1 - (hour - 6) / 1.5;
      else if (hour > 17.5) nightFactor = (hour - 17.5) / 2.0;

      mats.setNightFactor(nightFactor);

      // Sky & Fog Color
      _tmpSky.copy(_skyDay);
      if (hour >= 17 && hour <= 19.5) {
        const t = Math.sin(((hour - 17) / 2.5) * Math.PI);
        _tmpSky.lerp(_skySunset, t * 0.75);
      } else if (hour >= 5.5 && hour <= 7.5) {
        const t = Math.sin(((hour - 5.5) / 2.0) * Math.PI);
        _tmpSky.lerp(_skySunset, t * 0.65);
      }
      _tmpSky.lerp(_skyNight, nightFactor * 0.92);

      if (state.weather === 'cloudy') {
        _tmpSky.lerp(_skyCloudy, 0.55);
      } else if (state.weather === 'rain') {
        _tmpSky.lerp(_skyRain, 0.75);
      }

      (scene.background as THREE.Color).copy(_tmpSky);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_tmpSky);
        scene.fog.density = state.weather === 'rain' ? 0.0068 : 0.0042;
      }

      const weatherDim =
        state.weather === 'rain' ? 0.58 : state.weather === 'cloudy' ? 0.78 : 1;
      sunLight.intensity =
        (isDay ? Math.max(0.45, sunElevation * 1.85) : 0.48) * weatherDim;
      _tmpSunColor.setHex(
        !isDay ? 0x93c5fd : nightFactor > 0.25 ? 0xffb37a : 0xfff5dc
      );
      sunLight.color.copy(_tmpSunColor);
      hemiLight.intensity = (0.76 - nightFactor * 0.36) * weatherDim;

      // Animate Wind Turbine Rotors
      for (const rotor of animatedRotors) {
        rotor.rotation.z -= dt * (state.weather === 'rain' ? 3.8 : 2.1);
      }

      // Animate River Ripples
      textures.water.offset.y -= dt * 0.14;

      // Animate Clouds
      cloudsGroup.visible = true;
      cloudMat.opacity =
        state.weather === 'sunny' ? 0.8 : state.weather === 'cloudy' ? 0.94 : 0.96;
      cloudMat.color.setHex(state.weather === 'rain' ? 0x94a3b8 : 0xffffff);
      for (const c of clouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 130) c.mesh.position.x = -130;
      }

      // Animate Rain
      rainPoints.visible = state.weather === 'rain';
      if (rainPoints.visible) {
        const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let ry = posAttr.getY(i) - 34 * dt;
          if (ry < 0) ry = 38;
          posAttr.setY(i, ry);
        }
        posAttr.needsUpdate = true;
        rainPoints.position.set(controls.target.x, 0, controls.target.z);
      }

      // Animate Vehicles along roads
      for (const v of activeVehicles) {
        v.pos += v.dir * v.speed * dt;
        if (v.pos > v.maxCoord) {
          v.pos = v.maxCoord;
          v.dir = -1;
        } else if (v.pos < v.minCoord) {
          v.pos = v.minCoord;
          v.dir = 1;
        }
        if (v.axis === 'x') {
          v.mesh.position.x = v.pos;
          v.mesh.position.z = v.fixedCoord;
          v.mesh.rotation.y = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          v.mesh.position.z = v.pos;
          v.mesh.position.x = v.fixedCoord;
          v.mesh.rotation.y = v.dir > 0 ? 0 : Math.PI;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      controls.dispose();
      if (forestDisposer) forestDisposer();
      disposeObjectTree(structuresGroup);
      grassMat.dispose();
      hillMat.dispose();
      rockMat.dispose();
      waterMat.dispose();
      bankMat.dispose();
      cloudMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      mats.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  // Trigger scene updates when structures, unlocked radius, or selection change
  useEffect(() => {
    rebuildStructuresRef.current?.();
  }, [worldState.structures, worldState.unlockedRadius]);

  useEffect(() => {
    rebuildBoundaryRef.current?.();
  }, [worldState.unlockedRadius]);

  useEffect(() => {
    rebuildSelectionRef.current?.();
  }, [selectedStructureId, worldState.structures]);

  useEffect(() => {
    if (cameraRequest) {
      applyCameraPresetRef.current?.(cameraRequest.preset);
    }
  }, [cameraRequest]);

  useEffect(() => {
    applyGraphicsQualityRef.current?.(graphicsQuality);
  }, [graphicsQuality]);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-200 p-6 text-center">
        <div className="max-w-md space-y-2">
          <h2 className="font-display text-xl font-bold">3D Viewport Unavailable</h2>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`w-full h-full touch-none ${
        scenicOrbitMode ? 'cursor-default' : 'cursor-crosshair'
      }`}
      aria-label="Dream City 3D World Viewport"
    />
  );
};
