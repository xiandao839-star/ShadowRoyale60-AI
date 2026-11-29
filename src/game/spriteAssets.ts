import * as THREE from 'three';
import { FighterClassId } from './types';

const CLASS_ASSET_BASE: Record<FighterClassId, string> = {
  sword: 'char-sword',
  assassin: 'char-assassin',
  greatsword: 'char-heavy',
  spear: 'char-spear',
  archer: 'char-archer',
  tangmen: 'char-fan',
  monk: 'char-monk',
};

const spriteTexCache = new Map<FighterClassId, THREE.CanvasTexture>();
let arenaMapTexCache: THREE.CanvasTexture | null = null;

function loadImageWithFallback(baseName: string): Promise<HTMLImageElement | null> {
  const tryLoad = (ext: 'png' | 'jpg'): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = `/assets/${baseName}.${ext}`;
    });

  return tryLoad('png').then((img) => img ?? tryLoad('jpg'));
}

/**
 * Removes white background (R > 235 && G > 235 && B > 235) via Offscreen Canvas
 * with soft anti-aliased edge feathering, returning a crisp THREE.CanvasTexture.
 */
function buildCutoutTexture(img: HTMLImageElement): THREE.CanvasTexture {
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (r > 235 && g > 235 && b > 235) {
      data[i + 3] = 0;
    } else if (r > 218 && g > 218 && b > 218) {
      const lum = (r + g + b) / 3;
      const t = Math.max(0, Math.min(1, (236 - lum) / 18));
      data[i + 3] = Math.round(data[i + 3] * t);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function getCharacterSpriteTexture(
  classId: FighterClassId,
  onReady?: (tex: THREE.CanvasTexture) => void
): THREE.CanvasTexture {
  const existing = spriteTexCache.get(classId);
  if (existing) {
    if (onReady) onReady(existing);
    return existing;
  }

  // Create placeholder 1x1 transparent canvas texture until image finishes loading
  const placeholderCanvas = document.createElement('canvas');
  placeholderCanvas.width = 4;
  placeholderCanvas.height = 4;
  const placeholderTex = new THREE.CanvasTexture(placeholderCanvas);
  spriteTexCache.set(classId, placeholderTex);

  const baseName = CLASS_ASSET_BASE[classId];
  void loadImageWithFallback(baseName).then((img) => {
    if (!img) return;
    const cutout = buildCutoutTexture(img);
    placeholderTex.image = cutout.image;
    placeholderTex.colorSpace = THREE.SRGBColorSpace;
    placeholderTex.minFilter = THREE.LinearMipmapLinearFilter;
    placeholderTex.magFilter = THREE.LinearFilter;
    placeholderTex.needsUpdate = true;
    if (onReady) onReady(placeholderTex);
  });

  return placeholderTex;
}

export function getArenaMapTexture(onReady?: (tex: THREE.CanvasTexture) => void): THREE.CanvasTexture {
  if (arenaMapTexCache) {
    if (onReady) onReady(arenaMapTexCache);
    return arenaMapTexCache;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6e7378';
  ctx.fillRect(0, 0, 16, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  arenaMapTexCache = tex;

  void loadImageWithFallback('arena-map').then((img) => {
    if (!img) return;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const g = c.getContext('2d')!;
    // Circular soft-edge mask so the Mountain Arena blends seamlessly into the 16k world!
    g.save();
    g.beginPath();
    g.arc(512, 512, 502, 0, Math.PI * 2);
    g.clip();
    g.drawImage(img, 0, 0, 1024, 1024);
    g.restore();

    tex.image = c;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    if (onReady) onReady(tex);
  });

  return tex;
}
