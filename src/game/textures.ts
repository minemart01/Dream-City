import * as THREE from 'three';

export type RoadShape =
  | 'isolated'
  | 'end'
  | 'straight'
  | 'corner'
  | 'tee'
  | 'cross';

export interface ProceduralTextureBank {
  grass: THREE.CanvasTexture;
  soil: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  roadTextures: Map<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

function buildGrassCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6db356';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle stylized meadow checker patches
  const cell = 64;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const alt = (x + y) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(130, 198, 92, 0.28)' : 'rgba(84, 148, 66, 0.22)';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  // Stylized grass blades & clover speckles
  for (let i = 0; i < 650; i++) {
    const px = ((i * 73) % 512);
    const py = ((i * 139) % 512);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(176, 224, 118, 0.45)'
        : 'rgba(66, 126, 52, 0.35)';
    ctx.fillRect(px, py, 3, 6);
  }

  return canvas;
}

function buildSoilCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7b5536';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#69462b' : '#8b6240';
    ctx.fillRect(0, y, 256, 10);
  }

  return canvas;
}

function buildWaterCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2998c9';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(186, 238, 255, 0.38)';
  ctx.lineWidth = 4;
  for (let row = 16; row < 256; row += 36) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const y = row + Math.sin((x / 256) * Math.PI * 4) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return canvas;
}

function buildContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

/**
 * Generates a crisp top-down road surface texture.
 * Standard orientation assumes:
 * - 'straight': North <-> South (vertical in canvas)
 * - 'end': North connected (top edge)
 * - 'corner': North + East connected
 * - 'tee': North + East + South connected
 * - 'cross': all 4 edges connected
 */
function buildRoadCanvas(shape: RoadShape, isAvenue: boolean): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Sidewalk base
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, size, size);

  // Subtle paving grid on sidewalk
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= size; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const roadW = isAvenue ? 186 : 148;
  const curb = (size - roadW) / 2;
  const asphalt = isAvenue ? '#2e3846' : '#3a4454';
  const curbColor = '#94a3b8';

  const arms = {
    n:
      shape === 'straight' ||
      shape === 'end' ||
      shape === 'corner' ||
      shape === 'tee' ||
      shape === 'cross',
    s: shape === 'straight' || shape === 'tee' || shape === 'cross',
    e: shape === 'corner' || shape === 'tee' || shape === 'cross',
    w: shape === 'cross',
  };

  // Draw curb border first
  ctx.fillStyle = curbColor;
  ctx.fillRect(curb - 6, curb - 6, roadW + 12, roadW + 12);
  if (arms.n) ctx.fillRect(curb - 6, 0, roadW + 12, curb);
  if (arms.s) ctx.fillRect(curb - 6, size - curb, roadW + 12, curb);
  if (arms.e) ctx.fillRect(size - curb, curb - 6, curb, roadW + 12);
  if (arms.w) ctx.fillRect(0, curb - 6, curb, roadW + 12);

  // Asphalt fill
  ctx.fillStyle = asphalt;
  ctx.fillRect(curb, curb, roadW, roadW);
  if (arms.n) ctx.fillRect(curb, 0, roadW, curb + 4);
  if (arms.s) ctx.fillRect(curb, size - curb - 4, roadW, curb + 4);
  if (arms.e) ctx.fillRect(size - curb - 4, curb, curb + 4, roadW);
  if (arms.w) ctx.fillRect(0, curb, curb + 4, roadW);

  // Lane markings
  const cx = size / 2;
  const cy = size / 2;
  ctx.lineCap = 'butt';

  if (shape === 'straight') {
    if (isAvenue) {
      // Double yellow center line + white lane dashes
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 4, 0);
      ctx.lineTo(cx - 4, size);
      ctx.moveTo(cx + 4, 0);
      ctx.lineTo(cx + 4, size);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 18]);
      ctx.beginPath();
      ctx.moveTo(cx - 46, 0);
      ctx.lineTo(cx - 46, size);
      ctx.moveTo(cx + 46, 0);
      ctx.lineTo(cx + 46, size);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.setLineDash([20, 20]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, size);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (shape === 'corner') {
    ctx.strokeStyle = isAvenue ? '#fbbf24' : '#f8fafc';
    ctx.lineWidth = 5;
    if (!isAvenue) ctx.setLineDash([18, 18]);
    ctx.beginPath();
    ctx.arc(size, 0, cx, Math.PI * 0.5, Math.PI, false);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (shape === 'end') {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 16]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (shape === 'tee' || shape === 'cross') {
    // Crosswalk zebra stripes at junction entries
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    const stripeCount = 5;
    const stripeSpan = roadW - 28;
    const step = stripeSpan / stripeCount;
    const drawCrosswalkH = (yPos: number) => {
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillRect(curb + 18 + i * step, yPos, step * 0.55, 16);
      }
    };
    const drawCrosswalkV = (xPos: number) => {
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillRect(xPos, curb + 18 + i * step, 16, step * 0.55);
      }
    };

    if (arms.n) drawCrosswalkH(curb - 2);
    if (arms.s) drawCrosswalkH(size - curb - 14);
    if (arms.e) drawCrosswalkV(size - curb - 14);
    if (arms.w) drawCrosswalkV(curb - 2);
  }

  return canvas;
}

export function createProceduralTextureBank(
  renderer: THREE.WebGLRenderer
): ProceduralTextureBank {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const grass = configureColorTexture(buildGrassCanvas(), anisotropy, 32);
  const soil = configureColorTexture(buildSoilCanvas(), anisotropy, 2);
  const water = configureColorTexture(buildWaterCanvas(), anisotropy, 12);
  water.wrapS = THREE.RepeatWrapping;
  water.wrapT = THREE.RepeatWrapping;

  const contactShadow = new THREE.CanvasTexture(buildContactShadowCanvas());
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const roadTextures = new Map<string, THREE.CanvasTexture>();
  const shapes: RoadShape[] = [
    'isolated',
    'end',
    'straight',
    'corner',
    'tee',
    'cross',
  ];

  for (const shape of shapes) {
    for (const isAvenue of [false, true]) {
      const key = `${shape}_${isAvenue ? 'avenue' : 'street'}`;
      roadTextures.set(
        key,
        configureColorTexture(buildRoadCanvas(shape, isAvenue), anisotropy, 1)
      );
    }
  }

  return {
    grass,
    soil,
    water,
    contactShadow,
    roadTextures,
    dispose: () => {
      grass.dispose();
      soil.dispose();
      water.dispose();
      contactShadow.dispose();
      roadTextures.forEach((t) => t.dispose());
    },
  };
}
