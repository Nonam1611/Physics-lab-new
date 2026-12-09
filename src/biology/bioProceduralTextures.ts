import * as THREE from 'three';

export interface BioTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

const texturePairCache = new Map<string, BioTexturePair>();
const singleTextureCache = new Map<string, THREE.CanvasTexture>();

function getCachedPair(
  key: string,
  anisotropy: number,
  factory: () => BioTexturePair
): BioTexturePair {
  const fullKey = `${key}:${anisotropy}`;
  const hit = texturePairCache.get(fullKey);
  if (hit) return hit;
  const pair = factory();
  pair.map.userData.__cached = true;
  pair.bumpMap.userData.__cached = true;
  texturePairCache.set(fullKey, pair);
  return pair;
}

function getCachedSingle(
  key: string,
  anisotropy: number,
  factory: () => THREE.CanvasTexture
): THREE.CanvasTexture {
  const fullKey = `${key}:${anisotropy}`;
  const hit = singleTextureCache.get(fullKey);
  if (hit) return hit;
  const tex = factory();
  tex.userData.__cached = true;
  singleTextureCache.set(fullKey, tex);
  return tex;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG so textures look crisp & consistent across rebuilds */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hydrated polysaccharide capsule micro-fibril texture
 */
export function createCapsuleTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('capsule', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(101);

  ctxC.fillStyle = '#0f8c66';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#7a7a7a';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 160; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 10 + rnd() * 26;
    const gC = ctxC.createRadialGradient(x, y, 1, x, y, r);
    gC.addColorStop(0, 'rgba(110, 231, 183, 0.35)');
    gC.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctxC.fillStyle = gC;
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    const gB = ctxB.createRadialGradient(x, y, 1, x, y, r);
    gB.addColorStop(0, 'rgba(235, 235, 235, 0.38)');
    gB.addColorStop(1, 'rgba(128, 128, 128, 0)');
    ctxB.fillStyle = gB;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 3, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 3, 2, anisotropy),
  };
  });
}

/**
 * Gram-negative Outer Membrane: Asymmetric LPS leaflet mosaic + porin trimer dimples
 */
export function createOuterMembraneTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('outer_membrane', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(204);

  ctxC.fillStyle = '#0b6e66';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, 256, 256);

  // Phospholipid / LPS headgrain
  for (let i = 0; i < 650; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const rad = 2 + rnd() * 3.5;
    const bright = rnd() > 0.45;
    ctxC.fillStyle = bright ? 'rgba(45, 212, 191, 0.28)' : 'rgba(13, 148, 136, 0.32)';
    ctxC.beginPath();
    ctxC.arc(x, y, rad, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = bright ? 'rgba(225, 225, 225, 0.45)' : 'rgba(90, 90, 90, 0.4)';
    ctxB.beginPath();
    ctxB.arc(x, y, rad, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Trimeric Porin dark pore pits
  for (let i = 0; i < 24; i++) {
    const px = 16 + rnd() * 224;
    const py = 16 + rnd() * 224;
    ctxC.fillStyle = 'rgba(4, 47, 46, 0.72)';
    ctxC.beginPath();
    ctxC.arc(px, py, 5.5, 0, Math.PI * 2);
    ctxC.fill();
    ctxC.strokeStyle = 'rgba(94, 234, 212, 0.55)';
    ctxC.lineWidth = 1.6;
    ctxC.stroke();

    ctxB.fillStyle = 'rgba(25, 25, 25, 0.85)';
    ctxB.beginPath();
    ctxB.arc(px, py, 5, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 4, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 4, 2, anisotropy),
  };
  });
}

/**
 * Peptidoglycan cross-linked NAM–NAG murein lattice texture
 */
export function createPeptidoglycanTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('peptidoglycan', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);

  ctxC.fillStyle = '#452408';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#262626';
  ctxB.fillRect(0, 0, 256, 256);

  // Glycan backbones (horizontal) + tetrapeptide cross-links (diagonal/vertical)
  const step = 32;
  ctxC.strokeStyle = '#fbbf24';
  ctxC.lineWidth = 5;
  ctxB.strokeStyle = '#e5e5e5';
  ctxB.lineWidth = 5;

  for (let y = 16; y < 256; y += step) {
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.lineTo(256, y);
    ctxC.stroke();

    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(256, y);
    ctxB.stroke();
  }

  ctxC.strokeStyle = '#f59e0b';
  ctxC.lineWidth = 3;
  ctxB.strokeStyle = '#b8b8b8';
  ctxB.lineWidth = 3;

  for (let y = 16; y < 256; y += step) {
    for (let x = 16; x < 256; x += step) {
      const shift = (y / step) % 2 === 0 ? 0 : step * 0.5;
      ctxC.beginPath();
      ctxC.moveTo(x + shift, y);
      ctxC.lineTo(x + shift, y + step);
      ctxC.stroke();

      ctxB.beginPath();
      ctxB.moveTo(x + shift, y);
      ctxB.lineTo(x + shift, y + step);
      ctxB.stroke();

      // NAM-NAG sugar nodes
      ctxC.fillStyle = '#fde68a';
      ctxC.beginPath();
      ctxC.arc(x + shift, y, 4.2, 0, Math.PI * 2);
      ctxC.fill();

      ctxB.fillStyle = '#ffffff';
      ctxB.beginPath();
      ctxB.arc(x + shift, y, 4.2, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  return {
    map: finalizeTexture(cColor, true, 6, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 6, 3, anisotropy),
  };
  });
}

/**
 * Plasma Membrane phospholipid head mosaic
 */
export function createPlasmaMembraneTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('plasma_membrane', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(309);

  ctxC.fillStyle = '#085970';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#707070';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 820; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 2.4 + rnd() * 2.2;
    ctxC.fillStyle = rnd() > 0.35 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(56, 189, 248, 0.25)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = 'rgba(220, 220, 220, 0.42)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 5, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 5, 3, anisotropy),
  };
  });
}

/**
 * Phage T4 Hexon / Capsomere protein array relief
 */
export function createCapsidFacetTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('capsid_facet', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);

  ctxC.fillStyle = '#056e4e';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, 256, 256);

  const hexR = 16;
  const dx = hexR * 1.732;
  const dy = hexR * 1.5;

  for (let row = -1; row < 14; row++) {
    for (let col = -1; col < 12; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      const gC = ctxC.createRadialGradient(cx, cy, 1, cx, cy, hexR * 0.9);
      gC.addColorStop(0, '#34d399');
      gC.addColorStop(0.7, '#059669');
      gC.addColorStop(1, '#022c22');
      ctxC.fillStyle = gC;
      ctxC.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * hexR * 0.88;
        const py = cy + Math.sin(a) * hexR * 0.88;
        if (k === 0) ctxC.moveTo(px, py);
        else ctxC.lineTo(px, py);
      }
      ctxC.closePath();
      ctxC.fill();

      const gB = ctxB.createRadialGradient(cx, cy, 1, cx, cy, hexR * 0.9);
      gB.addColorStop(0, '#f0f0f0');
      gB.addColorStop(0.75, '#a8a8a8');
      gB.addColorStop(1, '#1e1e1e');
      ctxB.fillStyle = gB;
      ctxB.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * hexR * 0.88;
        const py = cy + Math.sin(a) * hexR * 0.88;
        if (k === 0) ctxB.moveTo(px, py);
        else ctxB.lineTo(px, py);
      }
      ctxB.closePath();
      ctxB.fill();
    }
  }

  return {
    map: finalizeTexture(cColor, true, 3, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 3, 3, anisotropy),
  };
  });
}

/**
 * Enveloped ssRNA(+) Virus Lipid Bilayer organic granular membrane texture
 * Matches the slate-violet bumpy lipid membrane cross-section diagram
 */
export function createLipidEnvelopeTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('lipid_envelope', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(417);

  ctxC.fillStyle = '#4a4760';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#787878';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1200; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 1.6 + rnd() * 3.4;
    const light = rnd() > 0.45;
    ctxC.fillStyle = light ? 'rgba(148, 163, 184, 0.36)' : 'rgba(30, 41, 59, 0.45)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = light ? 'rgba(235, 235, 235, 0.55)' : 'rgba(40, 40, 40, 0.52)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 4, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 4, 3, anisotropy),
  };
  });
}

/**
 * Microscope Calibration Stage Plinth Disc (soft grounded radial AO + concentric reticle rings)
 */
export function createStagePlinthTexture(anisotropy = 4): THREE.CanvasTexture {
  return getCachedSingle('stage_plinth', anisotropy, () => {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 252);
  grad.addColorStop(0, 'rgba(6, 78, 59, 0.42)');
  grad.addColorStop(0.45, 'rgba(10, 18, 36, 0.85)');
  grad.addColorStop(0.85, 'rgba(4, 8, 20, 0.55)');
  grad.addColorStop(1, 'rgba(4, 8, 20, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 252, 0, Math.PI * 2);
  ctx.fill();

  const radii = [70, 130, 190, 238];
  radii.forEach((r, idx) => {
    ctx.strokeStyle = idx === 3 ? 'rgba(16, 185, 129, 0.32)' : 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = idx === 3 ? 2 : 1.2;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 12 radial azimuth ticks
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.24)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 224, 256 + Math.sin(a) * 224);
    ctx.lineTo(256 + Math.cos(a) * 244, 256 + Math.sin(a) * 244);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
  });
}

/**
 * Gram-Positive Thick Multi-Layer Peptidoglycan + Teichoic Acid Chains Texture
 */
export function createGramPositiveWallTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('gram_positive_wall', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);

  ctxC.fillStyle = '#3b1d6e';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#303030';
  ctxB.fillRect(0, 0, 256, 256);

  // Dense multi-tiered glycan cross-linked cables (purple/violet crystal-violet Gram+ cue + amber murein nodes)
  const step = 20;
  for (let y = 10; y < 256; y += step) {
    ctxC.strokeStyle = y % 40 === 10 ? '#a78bfa' : '#c4b5fd';
    ctxC.lineWidth = 4.5;
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.lineTo(256, y);
    ctxC.stroke();

    ctxB.strokeStyle = '#e8e8e8';
    ctxB.lineWidth = 4.5;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(256, y);
    ctxB.stroke();
  }

  // Vertical teichoic acid polymer anchors & peptide bridges
  for (let y = 10; y < 256; y += step) {
    for (let x = 10; x < 256; x += step) {
      const shift = (y / step) % 2 === 0 ? 0 : step * 0.5;
      ctxC.strokeStyle = '#7c3aed';
      ctxC.lineWidth = 2.6;
      ctxC.beginPath();
      ctxC.moveTo(x + shift, y);
      ctxC.lineTo(x + shift, y + step);
      ctxC.stroke();

      ctxC.fillStyle = '#f59e0b';
      ctxC.beginPath();
      ctxC.arc(x + shift, y, 3.2, 0, Math.PI * 2);
      ctxC.fill();

      ctxB.fillStyle = '#ffffff';
      ctxB.beginPath();
      ctxB.arc(x + shift, y, 3.4, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  return {
    map: finalizeTexture(cColor, true, 6, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 6, 3, anisotropy),
  };
  });
}

/**
 * Storage Granules (Glycogen / PHB Lipid Inclusion) micro-globular texture
 */
export function createStorageGranuleTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('storage_granule', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(128, 128);
  const [cBump, ctxB] = makeCanvas(128, 128);
  const rnd = mulberry32(512);

  ctxC.fillStyle = '#9a3412';
  ctxC.fillRect(0, 0, 128, 128);
  ctxB.fillStyle = '#7c7c7c';
  ctxB.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 140; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    const r = 3 + rnd() * 7;
    const bright = rnd() > 0.4;
    ctxC.fillStyle = bright ? 'rgba(251, 146, 60, 0.45)' : 'rgba(124, 45, 18, 0.42)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = bright ? 'rgba(230, 230, 230, 0.5)' : 'rgba(65, 65, 65, 0.48)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 2, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 2, 2, anisotropy),
  };
  });
}

/**
 * Protein & Enzyme Macromolecular Folded Micro-Relief (shared across Virus, Genome & Process PBR)
 */
export function createProteinSurfaceBumpMap(anisotropy = 4): THREE.CanvasTexture {
  return getCachedSingle('protein_bump', anisotropy, () => {
  const [cBump, ctxB] = makeCanvas(128, 128);
  const rnd = mulberry32(733);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 240; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    const r = 2 + rnd() * 6;
    const g = ctxB.createRadialGradient(x, y, 0.5, x, y, r);
    const val = rnd() > 0.48 ? 230 : 40;
    g.addColorStop(0, `rgba(${val},${val},${val},0.46)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = g;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return finalizeTexture(cBump, false, 2, 2, anisotropy);
  });
}

/**
 * Eukaryotic Nuclear Envelope with Octagonal Nuclear Pore Complex (NPC) Rosettes
 */
export function createNuclearEnvelopeTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('nuclear_envelope', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(811);

  ctxC.fillStyle = '#312e81';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 380; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 2 + rnd() * 4;
    ctxC.fillStyle = rnd() > 0.5 ? 'rgba(129, 140, 248, 0.24)' : 'rgba(67, 56, 202, 0.3)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();
  }

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 32 + col * 64 + (row % 2 === 0 ? 0 : 16);
      const cy = 32 + row * 64;
      ctxC.fillStyle = '#0f172a';
      ctxC.beginPath();
      ctxC.arc(cx, cy, 8, 0, Math.PI * 2);
      ctxC.fill();
      ctxC.strokeStyle = '#67e8f9';
      ctxC.lineWidth = 2.6;
      ctxC.beginPath();
      ctxC.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctxC.stroke();

      ctxB.fillStyle = '#181818';
      ctxB.beginPath();
      ctxB.arc(cx, cy, 8, 0, Math.PI * 2);
      ctxB.fill();
      ctxB.strokeStyle = '#f0f0f0';
      ctxB.lineWidth = 3;
      ctxB.beginPath();
      ctxB.arc(cx, cy, 12, 0, Math.PI * 2);
      ctxB.stroke();
    }
  }

  return {
    map: finalizeTexture(cColor, true, 3, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 3, 2, anisotropy),
  };
  });
}

/**
 * Plant Cellulose Microfibril Cell Wall & Pectin/Hemicellulose Matrix Texture
 */
export function createCelluloseWallTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('cellulose_wall', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(922);

  ctxC.fillStyle = '#065f46';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#5a5a5a';
  ctxB.fillRect(0, 0, 256, 256);

  // Criss-crossing cellulose microfibril bundles
  for (let i = 0; i < 64; i++) {
    const pos = (i / 64) * 256;
    const w = 2 + rnd() * 2.4;
    ctxC.strokeStyle = i % 2 === 0 ? 'rgba(52, 211, 153, 0.52)' : 'rgba(110, 231, 183, 0.36)';
    ctxC.lineWidth = w;
    ctxC.beginPath();
    ctxC.moveTo(0, pos);
    ctxC.lineTo(256, (pos + 96) % 256);
    ctxC.stroke();

    ctxC.strokeStyle = 'rgba(16, 185, 129, 0.42)';
    ctxC.beginPath();
    ctxC.moveTo(pos, 0);
    ctxC.lineTo((pos + 140) % 256, 256);
    ctxC.stroke();

    ctxB.strokeStyle = '#dadada';
    ctxB.lineWidth = w;
    ctxB.beginPath();
    ctxB.moveTo(0, pos);
    ctxB.lineTo(256, (pos + 96) % 256);
    ctxB.stroke();
  }

  return {
    map: finalizeTexture(cColor, true, 4, 4, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 4, 4, anisotropy),
  };
  });
}

/**
 * Chloroplast Thylakoid & Chlorophyll Pigment Membrane Texture
 */
export function createChloroplastThylakoidTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('chloroplast_thylakoid', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(944);

  ctxC.fillStyle = '#064e3b';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#707070';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 180; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 4 + rnd() * 10;
    ctxC.fillStyle = rnd() > 0.35 ? 'rgba(16, 185, 129, 0.42)' : 'rgba(163, 230, 53, 0.25)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = 'rgba(220, 220, 220, 0.32)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 3, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 3, 2, anisotropy),
  };
  });
}

/**
 * Mitochondrial Cristae Inner Membrane & F0F1-ATP Synthase Studded Texture
 */
export function createMitochondrialCristaeTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('mitochondrial_cristae', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);

  ctxC.fillStyle = '#9a3412';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#606060';
  ctxB.fillRect(0, 0, 256, 256);

  for (let y = 12; y < 256; y += 24) {
    ctxC.strokeStyle = '#fb923c';
    ctxC.lineWidth = 4;
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.bezierCurveTo(64, y - 10, 192, y + 10, 256, y);
    ctxC.stroke();

    ctxB.strokeStyle = '#e5e5e5';
    ctxB.lineWidth = 4.5;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.bezierCurveTo(64, y - 10, 192, y + 10, 256, y);
    ctxB.stroke();
  }

  return {
    map: finalizeTexture(cColor, true, 4, 2, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 4, 2, anisotropy),
  };
  });
}

/**
 * Eukaryotic Fluid-Mosaic Plasma Membrane (Phospholipids + Cholesterol Rafts)
 */
export function createEukaryoticMembraneTextures(anisotropy = 4): BioTexturePair {
  return getCachedPair('eukaryotic_membrane', anisotropy, () => {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const rnd = mulberry32(977);

  ctxC.fillStyle = '#0e7490';
  ctxC.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#787878';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 720; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 1.8 + rnd() * 3.2;
    const isChol = i % 9 === 0;
    ctxC.fillStyle = isChol
      ? 'rgba(251, 191, 36, 0.38)'
      : rnd() > 0.5
        ? 'rgba(34, 211, 238, 0.34)'
        : 'rgba(14, 116, 144, 0.42)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = isChol ? '#f5f5f5' : rnd() > 0.5 ? '#c8c8c8' : '#585858';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, 5, 3, anisotropy),
    bumpMap: finalizeTexture(cBump, false, 5, 3, anisotropy),
  };
  });
}


