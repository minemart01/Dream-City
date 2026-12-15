import * as THREE from 'three';
import { CityTreeProp, StructureKind } from './types';
import { ProceduralTextureBank, RoadShape } from './textures';

export interface MaterialBank {
  stuccoCream: THREE.MeshStandardMaterial;
  stuccoWarm: THREE.MeshStandardMaterial;
  stuccoMint: THREE.MeshStandardMaterial;
  stuccoSky: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  barnRed: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  timberLight: THREE.MeshStandardMaterial;
  stoneBase: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  metalBrushed: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  glassDayNight: THREE.MeshStandardMaterial;
  shopGlass: THREE.MeshStandardMaterial;
  foliageGreen: THREE.MeshStandardMaterial;
  foliageOlive: THREE.MeshStandardMaterial;
  wheatGold: THREE.MeshStandardMaterial;
  appleRed: THREE.MeshStandardMaterial;
  awningPink: THREE.MeshStandardMaterial;
  awningWhite: THREE.MeshStandardMaterial;
  waterBasin: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  getRoadMaterial: (shape: RoadShape, isAvenue: boolean) => THREE.MeshStandardMaterial;
  setNightFactor: (nightAmount: number) => void;
  dispose: () => void;
}

export function createMaterialBank(textures: ProceduralTextureBank): MaterialBank {
  const stuccoCream = new THREE.MeshStandardMaterial({
    color: 0xf7efe3,
    roughness: 0.85,
    metalness: 0.02,
  });
  const stuccoWarm = new THREE.MeshStandardMaterial({
    color: 0xf6d4a8,
    roughness: 0.85,
    metalness: 0.02,
  });
  const stuccoMint = new THREE.MeshStandardMaterial({
    color: 0xd9efe2,
    roughness: 0.85,
    metalness: 0.02,
  });
  const stuccoSky = new THREE.MeshStandardMaterial({
    color: 0xe2ecf5,
    roughness: 0.72,
    metalness: 0.06,
  });
  const terracottaRoof = new THREE.MeshStandardMaterial({
    color: 0xd95f3c,
    roughness: 0.68,
    metalness: 0.05,
  });
  const slateRoof = new THREE.MeshStandardMaterial({
    color: 0x3b495e,
    roughness: 0.58,
    metalness: 0.12,
  });
  const barnRed = new THREE.MeshStandardMaterial({
    color: 0xc93b33,
    roughness: 0.78,
    metalness: 0.04,
  });
  const timberDark = new THREE.MeshStandardMaterial({
    color: 0x5c3c24,
    roughness: 0.9,
    metalness: 0.02,
  });
  const timberLight = new THREE.MeshStandardMaterial({
    color: 0xa47449,
    roughness: 0.86,
    metalness: 0.02,
  });
  const stoneBase = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.88,
    metalness: 0.04,
  });
  const concrete = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.82,
    metalness: 0.05,
  });
  const metalBrushed = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.82,
  });
  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.72,
  });
  const glassDayNight = new THREE.MeshStandardMaterial({
    color: 0x8fd3f4,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 0.05,
    roughness: 0.14,
    metalness: 0.25,
  });
  const shopGlass = new THREE.MeshStandardMaterial({
    color: 0xbbe8fb,
    emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.2,
  });
  const foliageGreen = new THREE.MeshStandardMaterial({
    color: 0x4ca64c,
    roughness: 0.84,
    metalness: 0.02,
  });
  const foliageOlive = new THREE.MeshStandardMaterial({
    color: 0x76b83f,
    roughness: 0.84,
    metalness: 0.02,
  });
  const wheatGold = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.88,
    metalness: 0.02,
  });
  const appleRed = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.42,
    metalness: 0.05,
  });
  const awningPink = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    roughness: 0.75,
    metalness: 0.02,
  });
  const awningWhite = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.78,
    metalness: 0.02,
  });
  const waterBasin = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.15,
  });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: new THREE.Color(0xfde047),
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.1,
  });
  const solarPanel = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.22,
    metalness: 0.78,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    map: textures.soil,
    roughness: 0.94,
    metalness: 0.0,
  });

  const allMaterials = [
    stuccoCream,
    stuccoWarm,
    stuccoMint,
    stuccoSky,
    terracottaRoof,
    slateRoof,
    barnRed,
    timberDark,
    timberLight,
    stoneBase,
    concrete,
    metalBrushed,
    metalDark,
    glassDayNight,
    shopGlass,
    foliageGreen,
    foliageOlive,
    wheatGold,
    appleRed,
    awningPink,
    awningWhite,
    waterBasin,
    lampGlow,
    solarPanel,
    soilMat,
  ];

  const roadMaterials = new Map<string, THREE.MeshStandardMaterial>();
  textures.roadTextures.forEach((tex, key) => {
    roadMaterials.set(
      key,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.84,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
  });

  return {
    stuccoCream,
    stuccoWarm,
    stuccoMint,
    stuccoSky,
    terracottaRoof,
    slateRoof,
    barnRed,
    timberDark,
    timberLight,
    stoneBase,
    concrete,
    metalBrushed,
    metalDark,
    glassDayNight,
    shopGlass,
    foliageGreen,
    foliageOlive,
    wheatGold,
    appleRed,
    awningPink,
    awningWhite,
    waterBasin,
    lampGlow,
    solarPanel,
    soilMat,
    getRoadMaterial: (shape: RoadShape, isAvenue: boolean) => {
      const key = `${shape}_${isAvenue ? 'avenue' : 'street'}`;
      return roadMaterials.get(key)!;
    },
    setNightFactor: (nightAmount: number) => {
      glassDayNight.emissiveIntensity = 0.04 + nightAmount * 1.15;
      shopGlass.emissiveIntensity = 0.08 + nightAmount * 1.25;
      lampGlow.emissiveIntensity = 0.15 + nightAmount * 1.65;
    },
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      roadMaterials.forEach((m) => m.dispose());
    },
  };
}

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function addContactShadow(
  group: THREE.Group,
  textures: ProceduralTextureBank,
  w: number,
  d: number
): void {
  const shadowGeo = new THREE.PlaneGeometry(w, d);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  shadowMesh.receiveShadow = false;
  shadowMesh.castShadow = false;
  group.add(shadowMesh);
}

/**
 * Resolves road bitmask (N=1, E=2, S=4, W=8) into shape + clockwise 90deg steps.
 */
export function resolveRoadMask(mask: number): {
  shape: RoadShape;
  rotSteps: 0 | 1 | 2 | 3;
} {
  const n = (mask & 1) !== 0;
  const e = (mask & 2) !== 0;
  const s = (mask & 4) !== 0;
  const w = (mask & 8) !== 0;
  const count = Number(n) + Number(e) + Number(s) + Number(w);

  if (count === 0) return { shape: 'isolated', rotSteps: 0 };
  if (count === 4) return { shape: 'cross', rotSteps: 0 };

  if (count === 1) {
    if (n) return { shape: 'end', rotSteps: 0 };
    if (e) return { shape: 'end', rotSteps: 1 };
    if (s) return { shape: 'end', rotSteps: 2 };
    return { shape: 'end', rotSteps: 3 };
  }

  if (count === 2) {
    if (n && s) return { shape: 'straight', rotSteps: 0 };
    if (e && w) return { shape: 'straight', rotSteps: 1 };
    if (n && e) return { shape: 'corner', rotSteps: 0 };
    if (e && s) return { shape: 'corner', rotSteps: 1 };
    if (s && w) return { shape: 'corner', rotSteps: 2 };
    return { shape: 'corner', rotSteps: 3 };
  }

  // count === 3 (T-junction: base shape connects N, E, S — open on W)
  if (!w) return { shape: 'tee', rotSteps: 0 };
  if (!n) return { shape: 'tee', rotSteps: 1 };
  if (!e) return { shape: 'tee', rotSteps: 2 };
  return { shape: 'tee', rotSteps: 3 };
}

export function buildRoadMesh(
  kind: 'road_street' | 'road_avenue',
  mask: number,
  isBridge: boolean,
  tileSize: number,
  textures: ProceduralTextureBank,
  mats: MaterialBank
): THREE.Group {
  const group = new THREE.Group();
  const isAvenue = kind === 'road_avenue';
  const { shape, rotSteps } = resolveRoadMask(mask);

  const roadMat = mats.getRoadMaterial(shape, isAvenue);

  const slabH = isBridge ? 0.34 : 0.08;
  const slabGeo = new THREE.BoxGeometry(tileSize, slabH, tileSize);
  const slab = new THREE.Mesh(slabGeo, [
    mats.stoneBase,
    mats.stoneBase,
    roadMat,
    mats.stoneBase,
    mats.stoneBase,
    mats.stoneBase,
  ]);
  slab.position.y = isBridge ? 0.36 : 0.04;
  slab.rotation.y = -rotSteps * (Math.PI / 2);
  slab.receiveShadow = true;
  slab.castShadow = isBridge;
  group.add(slab);

  if (isBridge) {
    // Bridge concrete piers + cartoon steel side railings
    const pierGeo = new THREE.BoxGeometry(0.55, 1.4, 0.55);
    const pierOffsets = [
      [-tileSize * 0.38, -tileSize * 0.38],
      [tileSize * 0.38, -tileSize * 0.38],
      [-tileSize * 0.38, tileSize * 0.38],
      [tileSize * 0.38, tileSize * 0.38],
    ];
    for (const [px, pz] of pierOffsets) {
      const pier = new THREE.Mesh(pierGeo, mats.stoneBase);
      pier.position.set(px, -0.35, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    }

    const railGeo = new THREE.BoxGeometry(tileSize, 0.32, 0.14);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, mats.concrete);
      rail.position.set(0, 0.68, side * (tileSize * 0.45));
      rail.castShadow = true;
      group.add(rail);
    }
  } else if (isAvenue) {
    // Boulevard street lamps on corners
    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.07, 1.65, 8),
        mats.metalDark
      );
      pole.position.set(sx * (tileSize * 0.42), 0.85, 0);
      pole.castShadow = true;
      group.add(pole);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.06, 0.06),
        mats.metalDark
      );
      arm.position.set(sx * (tileSize * 0.38), 1.65, 0);
      group.add(arm);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        mats.lampGlow
      );
      bulb.position.set(sx * (tileSize * 0.33), 1.6, 0);
      group.add(bulb);
    }
  }

  return group;
}

export function buildStructureModel(
  kind: StructureKind,
  tileSize: number,
  mats: MaterialBank,
  textures: ProceduralTextureBank,
  animatedRotors?: THREE.Object3D[]
): THREE.Group {
  const group = new THREE.Group();

  switch (kind) {
    case 'res_cottage': {
      addContactShadow(group, textures, 3.5, 3.5);
      // 1. Stone foundation plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.25, 2.3),
        mats.stoneBase
      );
      plinth.position.y = 0.125;
      group.add(plinth);
      // 2. Main stucco cabin body
      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 1.35, 2.05),
        mats.stuccoCream
      );
      walls.position.y = 0.92;
      group.add(walls);
      // 3. Pitched terracotta gable roof
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.92, 1.15, 4),
        mats.terracottaRoof
      );
      roof.position.y = 2.15;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.06, 1, 0.94);
      group.add(roof);
      // 4. Brick chimney
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.85, 0.34),
        mats.barnRed
      );
      chimney.position.set(0.68, 2.35, -0.35);
      group.add(chimney);
      // 5. Timber front door + awning
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.85, 0.08),
        mats.timberDark
      );
      door.position.set(0, 0.67, 1.04);
      group.add(door);
      const porchAwning = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.1, 0.45),
        mats.timberLight
      );
      porchAwning.position.set(0, 1.18, 1.18);
      porchAwning.rotation.x = 0.18;
      group.add(porchAwning);
      // 6. Glowing windows
      for (const sx of [-0.72, 0.72]) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.44, 0.08),
          mats.glassDayNight
        );
        win.position.set(sx, 0.96, 1.04);
        group.add(win);
      }
      // 7. Garden hedge planters
      const hedge = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.32, 0.35),
        mats.foliageGreen
      );
      hedge.position.set(-0.78, 0.16, 1.24);
      group.add(hedge);
      break;
    }

    case 'res_townhouse': {
      addContactShadow(group, textures, 3.6, 3.6);
      // Base
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.25, 2.6),
        mats.stoneBase
      );
      base.position.y = 0.125;
      group.add(base);
      // Ground floor
      const floor1 = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.35, 2.35),
        mats.stuccoWarm
      );
      floor1.position.y = 0.92;
      group.add(floor1);
      // Upper floor
      const floor2 = new THREE.Mesh(
        new THREE.BoxGeometry(2.65, 1.3, 2.4),
        mats.stuccoCream
      );
      floor2.position.y = 2.25;
      group.add(floor2);
      // Slate pitched roof
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.05, 1.15, 4),
        mats.slateRoof
      );
      roof.position.y = 3.46;
      roof.rotation.y = Math.PI / 4;
      group.add(roof);
      // Balcony slab + railing
      const balcony = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.12, 0.46),
        mats.concrete
      );
      balcony.position.set(0, 1.65, 1.34);
      group.add(balcony);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.28, 0.06),
        mats.metalDark
      );
      rail.position.set(0, 1.84, 1.54);
      group.add(rail);
      // Door + Windows
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.9, 0.08),
        mats.timberDark
      );
      door.position.set(-0.62, 0.7, 1.19);
      group.add(door);
      for (const [wx, wy] of [
        [0.6, 0.95],
        [-0.65, 2.28],
        [0.65, 2.28],
      ]) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.52, 0.08),
          mats.glassDayNight
        );
        win.position.set(wx, wy, 1.22);
        group.add(win);
      }
      break;
    }

    case 'res_apartment': {
      const span = tileSize * 2;
      addContactShadow(group, textures, span * 0.9, span * 0.9);
      // Courtyard plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.3, 6.4),
        mats.concrete
      );
      plinth.position.y = 0.15;
      group.add(plinth);
      // Main tower wings
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 5.4, 4.4),
        mats.stuccoCream
      );
      body.position.y = 3.0;
      group.add(body);
      const accentWing = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 6.3, 4.8),
        mats.stuccoMint
      );
      accentWing.position.set(-1.5, 3.45, 0);
      group.add(accentWing);
      // Roof cap + solar panels + water tank
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.24, 4.6),
        mats.slateRoof
      );
      parapet.position.y = 5.82;
      group.add(parapet);
      const solar = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.08, 1.3),
        mats.solarPanel
      );
      solar.position.set(1.4, 6.08, 0);
      solar.rotation.x = 0.28;
      group.add(solar);
      const roofTank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.8, 12),
        mats.metalBrushed
      );
      roofTank.position.set(-1.5, 7.0, -0.6);
      group.add(roofTank);
      // Window bands + balconies across 3 stories
      for (let floor = 0; floor < 3; floor++) {
        const wy = 1.45 + floor * 1.55;
        for (const wx of [-1.8, 0.2, 1.75]) {
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 0.72, 0.1),
            mats.glassDayNight
          );
          win.position.set(wx, wy, wx < -0.5 ? 2.42 : 2.22);
          group.add(win);
        }
        const bal = new THREE.Mesh(
          new THREE.BoxGeometry(1.25, 0.14, 0.45),
          mats.concrete
        );
        bal.position.set(1.0, wy - 0.42, 2.38);
        group.add(bal);
      }
      // Lobby canopy
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.14, 0.8),
        mats.terracottaRoof
      );
      canopy.position.set(-1.5, 1.28, 2.65);
      group.add(canopy);
      break;
    }

    case 'com_shop': {
      addContactShadow(group, textures, 3.6, 3.6);
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 0.22, 2.7),
        mats.concrete
      );
      base.position.y = 0.11;
      group.add(base);
      const shopBody = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 1.9, 2.4),
        mats.stuccoWarm
      );
      shopBody.position.y = 1.17;
      group.add(shopBody);
      // Flat roof with parapet
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.85, 0.25, 2.55),
        mats.terracottaRoof
      );
      roof.position.y = 2.24;
      group.add(roof);
      // Striped awning (alternating blocks)
      for (let i = 0; i < 5; i++) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.12, 0.65),
          i % 2 === 0 ? mats.awningPink : mats.awningWhite
        );
        stripe.position.set(-0.96 + i * 0.48, 1.38, 1.46);
        stripe.rotation.x = 0.28;
        group.add(stripe);
      }
      // Large storefront glass
      const windowPane = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.82, 0.1),
        mats.shopGlass
      );
      windowPane.position.set(0, 0.78, 1.22);
      group.add(windowPane);
      // Rooftop sign board
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.48, 0.14),
        mats.awningPink
      );
      signBoard.position.set(0, 2.62, 1.0);
      group.add(signBoard);
      break;
    }

    case 'com_office': {
      const span = tileSize * 2;
      addContactShadow(group, textures, span * 0.9, span * 0.9);
      const plaza = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.26, 6.8),
        mats.concrete
      );
      plaza.position.y = 0.13;
      group.add(plaza);
      // Glass curtain core
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 7.4, 4.6),
        mats.glassDayNight
      );
      core.position.y = 3.96;
      group.add(core);
      // Architectural structural piers/fins
      for (const fx of [-2.35, 0, 2.35]) {
        for (const fz of [-2.35, 2.35]) {
          const fin = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 7.6, 0.45),
            mats.stuccoSky
          );
          fin.position.set(fx, 4.06, fz);
          group.add(fin);
        }
      }
      // Crown penthouse + spire
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.9, 3.4),
        mats.slateRoof
      );
      crown.position.y = 8.1;
      group.add(crown);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.14, 1.8, 8),
        mats.metalBrushed
      );
      spire.position.y = 9.4;
      group.add(spire);
      // Entrance canopy
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.18, 1.1),
        mats.metalDark
      );
      canopy.position.set(0, 1.35, 2.75);
      group.add(canopy);
      break;
    }

    case 'farm_wheat': {
      const span = tileSize * 2;
      // Soil base
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.35, 0.14, span - 0.35),
        mats.soilMat
      );
      soil.position.y = 0.07;
      group.add(soil);
      // Irrigation water trough along edge
      const trough = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.5, 0.18, 0.36),
        mats.stoneBase
      );
      trough.position.set(0, 0.12, -span * 0.42);
      group.add(trough);
      const waterStrip = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.7, 0.06, 0.2),
        mats.waterBasin
      );
      waterStrip.position.set(0, 0.21, -span * 0.42);
      group.add(waterStrip);
      // 6 lush rows of golden wheat stalks
      for (let r = 0; r < 6; r++) {
        const rz = -2.2 + r * 0.95;
        const rowMesh = new THREE.Mesh(
          new THREE.BoxGeometry(span - 1.1, 0.45, 0.44),
          mats.wheatGold
        );
        rowMesh.position.set(0, 0.36, rz);
        group.add(rowMesh);
      }
      // Corner timber fence posts
      const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.65, 6);
      for (const px of [-3.5, 3.5]) {
        for (const pz of [-3.5, 3.5]) {
          const post = new THREE.Mesh(postGeo, mats.timberLight);
          post.position.set(px, 0.33, pz);
          group.add(post);
        }
      }
      break;
    }

    case 'farm_orchard': {
      const span = tileSize * 2;
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.35, 0.14, span - 0.35),
        mats.soilMat
      );
      bed.position.y = 0.07;
      group.add(bed);
      // 4 miniature fruit trees with apples
      const coords = [
        [-1.85, -1.85],
        [1.85, -1.85],
        [-1.85, 1.85],
        [1.85, 1.85],
      ];
      for (const [tx, tz] of coords) {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.2, 0.95, 7),
          mats.timberDark
        );
        trunk.position.set(tx, 0.55, tz);
        group.add(trunk);

        const canopy = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.85, 1),
          mats.foliageOlive
        );
        canopy.position.set(tx, 1.45, tz);
        group.add(canopy);

        for (let a = 0; a < 3; a++) {
          const ang = (a / 3) * Math.PI * 2;
          const apple = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 6, 6),
            mats.appleRed
          );
          apple.position.set(
            tx + Math.cos(ang) * 0.65,
            1.42,
            tz + Math.sin(ang) * 0.65
          );
          group.add(apple);
        }
      }
      // Timber harvest crate
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.45, 0.5),
        mats.timberLight
      );
      crate.position.set(0, 0.32, 0);
      group.add(crate);
      break;
    }

    case 'farm_barn': {
      const span = tileSize * 2;
      addContactShadow(group, textures, span * 0.92, span * 0.92);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.4, 0.18, span - 0.4),
        mats.soilMat
      );
      pad.position.y = 0.09;
      group.add(pad);
      // Red barn hull
      const barnBody = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 2.2, 4.4),
        mats.barnRed
      );
      barnBody.position.set(-0.9, 1.28, 0);
      group.add(barnBody);
      // Barn pitched roof
      const barnRoof = new THREE.Mesh(
        new THREE.ConeGeometry(3.1, 1.5, 4),
        mats.slateRoof
      );
      barnRoof.position.set(-0.9, 3.1, 0);
      barnRoof.rotation.y = Math.PI / 4;
      barnRoof.scale.set(0.95, 1, 1.15);
      group.add(barnRoof);
      // White X-braced barn doors
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.45, 0.12),
        mats.awningWhite
      );
      door.position.set(-0.9, 0.9, 2.22);
      group.add(door);
      // Galvanized steel grain silo + dome
      const silo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 3.8, 16),
        mats.metalBrushed
      );
      silo.position.set(2.15, 2.05, -0.6);
      group.add(silo);
      const siloDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        mats.metalBrushed
      );
      siloDome.position.set(2.15, 3.95, -0.6);
      group.add(siloDome);
      // Golden hay bales
      for (const [hx, hz] of [
        [2.0, 1.5],
        [2.75, 1.75],
      ]) {
        const hay = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 0.62, 10),
          mats.wheatGold
        );
        hay.rotation.z = Math.PI / 2;
        hay.position.set(hx, 0.54, hz);
        group.add(hay);
      }
      break;
    }

    case 'svc_park': {
      const span = tileSize * 2;
      // Stone plaza deck
      const lawn = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.3, 0.12, span - 0.3),
        mats.foliageOlive
      );
      lawn.position.y = 0.06;
      group.add(lawn);
      const pathX = new THREE.Mesh(
        new THREE.BoxGeometry(span - 0.4, 0.16, 1.3),
        mats.concrete
      );
      pathX.position.y = 0.08;
      group.add(pathX);
      const pathZ = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.16, span - 0.4),
        mats.concrete
      );
      pathZ.position.y = 0.08;
      group.add(pathZ);
      // Central tiered fountain
      const basinRim = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.45, 0.38, 16),
        mats.stoneBase
      );
      basinRim.position.y = 0.32;
      group.add(basinRim);
      const basinWater = new THREE.Mesh(
        new THREE.CylinderGeometry(1.16, 1.16, 0.32, 16),
        mats.waterBasin
      );
      basinWater.position.y = 0.38;
      group.add(basinWater);
      const spout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, 1.05, 12),
        mats.concrete
      );
      spout.position.y = 0.85;
      group.add(spout);
      // Corner park trees + benches
      for (const [tx, tz] of [
        [-2.4, -2.4],
        [2.4, -2.4],
        [-2.4, 2.4],
        [2.4, 2.4],
      ]) {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.17, 0.85, 6),
          mats.timberDark
        );
        trunk.position.set(tx, 0.5, tz);
        group.add(trunk);
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 1.35, 7),
          mats.foliageGreen
        );
        crown.position.set(tx, 1.4, tz);
        group.add(crown);
      }
      break;
    }

    case 'infra_windmill': {
      addContactShadow(group, textures, 2.8, 2.8);
      const basePad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.15, 0.28, 12),
        mats.concrete
      );
      basePad.position.y = 0.14;
      group.add(basePad);
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.44, 5.4, 12),
        mats.awningWhite
      );
      tower.position.y = 2.95;
      group.add(tower);
      const nacelle = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.55, 1.05),
        mats.stuccoSky
      );
      nacelle.position.set(0, 5.75, 0.15);
      group.add(nacelle);
      // Rotating rotor hub + 3 blades
      const rotorPivot = new THREE.Group();
      rotorPivot.position.set(0, 5.75, 0.72);
      const hub = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.45, 10),
        mats.terracottaRoof
      );
      hub.rotation.x = Math.PI / 2;
      rotorPivot.add(hub);
      for (let b = 0; b < 3; b++) {
        const bladeHolder = new THREE.Group();
        bladeHolder.rotation.z = (b * Math.PI * 2) / 3;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 2.35, 0.06),
          mats.awningWhite
        );
        blade.position.y = 1.18;
        bladeHolder.add(blade);
        rotorPivot.add(bladeHolder);
      }
      group.add(rotorPivot);
      if (animatedRotors) {
        animatedRotors.push(rotorPivot);
      }
      break;
    }

    case 'infra_water_tower': {
      addContactShadow(group, textures, 3.1, 3.1);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.24, 2.6),
        mats.concrete
      );
      pad.position.y = 0.12;
      group.add(pad);
      // 4 Steel legs
      const legGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.9, 8);
      for (const lx of [-0.72, 0.72]) {
        for (const lz of [-0.72, 0.72]) {
          const leg = new THREE.Mesh(legGeo, mats.metalDark);
          leg.position.set(lx, 1.6, lz);
          group.add(leg);
        }
      }
      // Catwalk ring
      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(1.32, 1.32, 0.14, 16),
        mats.metalBrushed
      );
      deck.position.y = 3.05;
      group.add(deck);
      // Tank drum
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 1.65, 16),
        mats.stuccoSky
      );
      tank.position.y = 3.95;
      group.add(tank);
      // Accent band
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(1.08, 1.08, 0.24, 16),
        mats.waterBasin
      );
      band.position.y = 3.95;
      group.add(band);
      // Conical roof
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(1.18, 0.75, 16),
        mats.slateRoof
      );
      cap.position.y = 5.15;
      group.add(cap);
      break;
    }

    default:
      break;
  }

  enableShadows(group);
  return group;
}

/**
 * Creates a composite cartoon vehicle (car or farm truck) with 6+ parts.
 */
export function buildCartoonVehicle(
  colorHex: number,
  isTruck: boolean,
  mats: MaterialBank
): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.3,
    metalness: 0.25,
  });

  // Chassis
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(isTruck ? 0.95 : 0.78, 0.34, isTruck ? 1.9 : 1.45),
    bodyMat
  );
  chassis.position.y = 0.28;
  car.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(isTruck ? 0.84 : 0.66, 0.36, isTruck ? 0.82 : 0.76),
    isTruck ? mats.awningWhite : mats.glassDayNight
  );
  cabin.position.set(0, 0.6, isTruck ? 0.38 : -0.05);
  car.add(cabin);

  if (isTruck) {
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.56, 1.0),
      mats.timberLight
    );
    cargo.position.set(0, 0.62, -0.45);
    car.add(cargo);
  }

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wx of [-0.4, 0.4]) {
    for (const wz of [-0.48, 0.48]) {
      const wheel = new THREE.Mesh(wheelGeo, mats.metalDark);
      wheel.position.set(wx, 0.16, wz);
      car.add(wheel);
    }
  }

  // Headlights
  for (const hx of [-0.24, 0.24]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.05),
      mats.lampGlow
    );
    lamp.position.set(hx, 0.3, isTruck ? 0.96 : 0.74);
    car.add(lamp);
  }

  enableShadows(car);
  return car;
}

/**
 * Instanced stylized cartoon trees (trunk + double foliage crown) for fast rendering.
 */
export function buildInstancedForest(
  trees: CityTreeProp[],
  mats: MaterialBank
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const count = trees.length;
  if (count === 0) return { group, dispose: () => {} };

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.15, 7);
  trunkGeo.translate(0, 0.575, 0);
  const crownLowGeo = new THREE.ConeGeometry(0.95, 1.45, 7);
  crownLowGeo.translate(0, 1.65, 0);
  const crownHighGeo = new THREE.ConeGeometry(0.7, 1.2, 7);
  crownHighGeo.translate(0, 2.45, 0);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.timberDark, count);
  const crownLowInst = new THREE.InstancedMesh(
    crownLowGeo,
    mats.foliageGreen,
    count
  );
  const crownHighInst = new THREE.InstancedMesh(
    crownHighGeo,
    mats.foliageOlive,
    count
  );

  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  crownLowInst.castShadow = true;
  crownLowInst.receiveShadow = true;
  crownHighInst.castShadow = true;
  crownHighInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const t = trees[i];
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    crownLowInst.setMatrixAt(i, dummy.matrix);
    crownHighInst.setMatrixAt(i, dummy.matrix);

    const shade = 0.88 + ((i * 19) % 24) * 0.01;
    tint.setRGB(shade, 0.96 + (t.variant * 0.04), shade * 0.92);
    crownLowInst.setColorAt(i, tint);
    crownHighInst.setColorAt(i, tint);
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  crownLowInst.instanceMatrix.needsUpdate = true;
  crownHighInst.instanceMatrix.needsUpdate = true;
  if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
  if (crownHighInst.instanceColor) crownHighInst.instanceColor.needsUpdate = true;

  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownHighInst.computeBoundingSphere();

  group.add(trunkInst, crownLowInst, crownHighInst);

  return {
    group,
    dispose: () => {
      trunkGeo.dispose();
      crownLowGeo.dispose();
      crownHighGeo.dispose();
    },
  };
}
