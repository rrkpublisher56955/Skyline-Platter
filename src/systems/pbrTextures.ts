import * as THREE from 'three';

export interface FacadePbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface RopePbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface MicroDetailPbrSet {
  fabricNormal: THREE.CanvasTexture;
  fabricRoughness: THREE.CanvasTexture;
  toqueNormal: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  hairNormal: THREE.CanvasTexture;
  hairRoughness: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  porcelainNormal: THREE.CanvasTexture;
  porcelainRoughness: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofNormal: THREE.CanvasTexture;
  roofRoughness: THREE.CanvasTexture;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a scalar height buffer (0..255, row-major) into a crisp tangent-space normal map canvas.
 */
function heightToNormalCanvas(
  heights: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      out[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * High-resolution 1024x1024 architectural skyscraper curtain-wall PBR set:
 * recessed glass panes, brushed aluminum mullions, concrete spandrels, interior depth/blinds,
 * and a clean window-only emissive mask so metallic frames never glow.
 */
export function createBuildingFacadePbr(anisotropy: number): FacadePbrSet {
  const size = 1024;
  const cols = 8;
  const rows = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  // Base architectural dark anodized aluminum & stone spandrel
  aCtx.fillStyle = '#323544';
  aCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = 'rgb(142,142,142)'; // ~0.55 roughness for spandrel concrete/anodized metal
  rCtx.fillRect(0, 0, size, size);

  mCtx.fillStyle = 'rgb(165,165,165)'; // ~0.65 metallic frame
  mCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const heights = new Float32Array(size * size);
  heights.fill(0.82); // raised mullion / spandrel base

  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Horizontal structural floor spandrel bands + subtle brushed grain & architectural weathering
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor(row * cellH);
    const spandrelH = Math.floor(cellH * 0.24);

    // Architectural concrete/metal spandrel gradient with subtle floor-to-floor tonal variation
    const toneShift = Math.round((rand() - 0.5) * 14);
    const spGrad = aCtx.createLinearGradient(0, y0, 0, y0 + spandrelH);
    spGrad.addColorStop(0, `rgb(${76 + toneShift}, ${80 + toneShift}, ${100 + toneShift})`);
    spGrad.addColorStop(0.5, `rgb(${55 + toneShift}, ${58 + toneShift}, ${76 + toneShift})`);
    spGrad.addColorStop(1, `rgb(${38 + toneShift}, ${41 + toneShift}, ${56 + toneShift})`);
    aCtx.fillStyle = spGrad;
    aCtx.fillRect(0, y0, size, spandrelH);

    // Subtle roughness variation per spandrel panel for realistic weathered stone/metal sheen
    const spRough = 122 + Math.round(rand() * 44);
    rCtx.fillStyle = `rgb(${spRough},${spRough},${spRough})`;
    rCtx.fillRect(0, y0, size, spandrelH);

    // Architectural micro-louver vents on spandrel band
    for (let vx = 8; vx < size; vx += 16) {
      aCtx.fillStyle = 'rgba(18, 20, 30, 0.38)';
      aCtx.fillRect(vx, y0 + Math.floor(spandrelH * 0.45), 8, 3);
    }

    // Metallic cornice accent line at top of each floor
    aCtx.fillStyle = '#7c84a3';
    aCtx.fillRect(0, y0, size, 3);
    rCtx.fillStyle = 'rgb(58,58,58)';
    rCtx.fillRect(0, y0, size, 3);
    mCtx.fillStyle = 'rgb(240,240,240)';
    mCtx.fillRect(0, y0, size, 3);

    // Raise cornice strip in heightmap
    for (let hy = y0; hy < Math.min(size, y0 + 4); hy++) {
      for (let hx = 0; hx < size; hx++) {
        heights[hy * size + hx] = 1.0;
      }
    }
  }

  // Draw crisp recessed windows with interior office depth, blinds, glass sky reflections & selective lighting
  for (let row = 0; row < rows; row++) {
    const floorActivity = rand();
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor(col * cellW);
      const y0 = Math.floor(row * cellH);
      const padX = Math.floor(cellW * 0.11);
      const padTop = Math.floor(cellH * 0.25);
      const padBot = Math.floor(cellH * 0.08);

      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = Math.floor(cellW - padX * 2);
      const wh = Math.floor(cellH - padTop - padBot);

      // Outer dark bezel shadow around recessed window
      aCtx.fillStyle = '#161822';
      aCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Determine if office window is illuminated
      const litRoll = rand();
      const isLit = litRoll < (0.38 + floorActivity * 0.32);
      const brightness = isLit ? 0.55 + rand() * 0.45 : 0.0;

      // Glass interior gradient (deep reflective architectural glass when unlit, warm interior when lit)
      const gGrad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      if (isLit) {
        const warmTint = rand();
        if (warmTint < 0.72) {
          gGrad.addColorStop(0, `rgb(${Math.round(255 * brightness)}, ${Math.round(212 * brightness)}, ${Math.round(148 * brightness)})`);
          gGrad.addColorStop(0.65, `rgb(${Math.round(230 * brightness)}, ${Math.round(170 * brightness)}, ${Math.round(105 * brightness)})`);
          gGrad.addColorStop(1, `rgb(${Math.round(125 * brightness)}, ${Math.round(90 * brightness)}, ${Math.round(68 * brightness)})`);
        } else {
          gGrad.addColorStop(0, `rgb(${Math.round(190 * brightness)}, ${Math.round(235 * brightness)}, ${Math.round(255 * brightness)})`);
          gGrad.addColorStop(1, `rgb(${Math.round(90 * brightness)}, ${Math.round(135 * brightness)}, ${Math.round(175 * brightness)})`);
        }
      } else {
        // Subtle architectural tinted glass with horizon sky-reflection sheen
        const tintShift = Math.round(rand() * 14);
        gGrad.addColorStop(0, `rgb(${38 + tintShift}, ${46 + tintShift}, ${68 + tintShift})`);
        gGrad.addColorStop(0.45, `rgb(${24 + tintShift}, ${30 + tintShift}, ${48 + tintShift})`);
        gGrad.addColorStop(1, '#101524');
      }
      aCtx.fillStyle = gGrad;
      aCtx.fillRect(wx, wy, ww, wh);

      // Subtle diagonal architectural glass reflection glint on unlit panes
      if (!isLit) {
        const sheenGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        sheenGrad.addColorStop(0.0, 'rgba(255, 210, 175, 0.0)');
        sheenGrad.addColorStop(0.35, 'rgba(255, 210, 175, 0.14)');
        sheenGrad.addColorStop(0.55, 'rgba(180, 215, 255, 0.08)');
        sheenGrad.addColorStop(1.0, 'rgba(180, 215, 255, 0.0)');
        aCtx.fillStyle = sheenGrad;
        aCtx.fillRect(wx, wy, ww, wh);
      }

      // Interior blinds / ceiling fixture silhouettes for architectural depth
      if (isLit) {
        const blindDrop = rand() < 0.45 ? Math.floor(wh * (0.18 + rand() * 0.28)) : 0;
        if (blindDrop > 0) {
          aCtx.fillStyle = 'rgba(22, 18, 28, 0.48)';
          aCtx.fillRect(wx, wy, ww, blindDrop);
          for (let by = wy + 3; by < wy + blindDrop; by += 4) {
            aCtx.fillStyle = 'rgba(255, 240, 210, 0.14)';
            aCtx.fillRect(wx, by, ww, 1);
          }
        }
        // Subtle furniture silhouette near bottom of window
        if (rand() < 0.55) {
          const deskH = Math.floor(wh * (0.16 + rand() * 0.14));
          aCtx.fillStyle = 'rgba(18, 14, 24, 0.55)';
          aCtx.fillRect(wx + 2, wy + wh - deskH, Math.floor(ww * (0.35 + rand() * 0.5)), deskH);
        }

        // Crisp emissive window mask (respecting blinds/bezel)
        const eVal = Math.round(brightness * 235);
        const eGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        eGrad.addColorStop(0, `rgb(${eVal}, ${Math.round(eVal * 0.92)}, ${Math.round(eVal * 0.82)})`);
        eGrad.addColorStop(1, `rgb(${Math.round(eVal * 0.55)}, ${Math.round(eVal * 0.45)}, ${Math.round(eVal * 0.35)})`);
        eCtx.fillStyle = eGrad;
        eCtx.fillRect(wx + 2, wy + blindDrop + 1, ww - 4, Math.max(2, wh - blindDrop - 3));
      }

      // Thin interior vertical center mullion bar inside each glass bay
      const midX = wx + Math.floor(ww * 0.5);
      aCtx.fillStyle = '#242836';
      aCtx.fillRect(midX - 1, wy, 2, wh);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(midX - 1, wy, 2, wh);

      // Mirror-smooth glass roughness with subtle pane-to-pane variation so reflections shimmer across the facade
      const glassRough = 12 + Math.round(rand() * 14); // ~0.05..0.10
      rCtx.fillStyle = `rgb(${glassRough},${glassRough},${glassRough})`;
      rCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillStyle = 'rgb(105,105,105)';
      rCtx.fillRect(midX - 1, wy, 2, wh);

      mCtx.fillStyle = 'rgb(48,48,48)'; // architectural coated glass reflectivity
      mCtx.fillRect(wx, wy, ww, wh);
      mCtx.fillStyle = 'rgb(210,210,210)';
      mCtx.fillRect(midX - 1, wy, 2, wh);

      // Recess window cavity in heightmap for crisp beveled depth normal + subtle pane warble
      const paneOffset = (rand() - 0.5) * 0.03;
      for (let hy = wy; hy < Math.min(size, wy + wh); hy++) {
        const rowOff = hy * size;
        for (let hx = wx; hx < Math.min(size, wx + ww); hx++) {
          const isBevel =
            hx <= wx + 2 || hx >= wx + ww - 3 || hy <= wy + 2 || hy >= wy + wh - 3;
          heights[rowOff + hx] = isBevel ? 0.42 : 0.14 + paneOffset;
        }
        if (midX >= 0 && midX < size) {
          heights[rowOff + midX] = 0.68;
          if (midX - 1 >= 0) heights[rowOff + midX - 1] = 0.68;
        }
      }
    }
  }

  // Vertical structural columns between window bays
  for (let col = 0; col < cols; col++) {
    const cx = Math.floor(col * cellW);
    aCtx.fillStyle = '#535a72';
    aCtx.fillRect(cx, 0, 4, size);
    mCtx.fillStyle = 'rgb(232,232,232)';
    mCtx.fillRect(cx, 0, 4, size);
    rCtx.fillStyle = 'rgb(64,64,64)';
    rCtx.fillRect(cx, 0, 4, size);
    for (let hy = 0; hy < size; hy++) {
      for (let dx = 0; dx < 4; dx++) {
        heights[hy * size + ((cx + dx) % size)] = 0.98;
      }
    }
  }

  const normalCanvas = heightToNormalCanvas(heights, size, 5.4);

  return {
    map: configureTexture(new THREE.CanvasTexture(albedoCanvas), anisotropy, true),
    normalMap: configureTexture(new THREE.CanvasTexture(normalCanvas), anisotropy, false),
    roughnessMap: configureTexture(new THREE.CanvasTexture(roughCanvas), anisotropy, false),
    metalnessMap: configureTexture(new THREE.CanvasTexture(metalCanvas), anisotropy, false),
    emissiveMap: configureTexture(new THREE.CanvasTexture(emissiveCanvas), anisotropy, true),
  };
}

/**
 * High-resolution 512x512 braided metallic steel wire-rope PBR set
 * with helical 6-strand relief, crisp specular ridges, and darkened inter-strand crevices.
 */
export function createBraidedCablePbr(anisotropy: number): RopePbrSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  const strands = 6;
  const subWires = 5;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless helical twist: integer multiples of 2*PI in both u and v
      const helixPhase = (u * strands + v * 3.0) * Math.PI * 2;
      const majorStrand = Math.pow(Math.max(0, Math.sin(helixPhase) * 0.5 + 0.5), 0.68);

      // Fine braided steel micro-wires twisting opposite within each strand
      const wirePhase = (u * strands * subWires - v * 6.0) * Math.PI * 2;
      const microWire = (Math.sin(wirePhase) * 0.5 + 0.5) * 0.26;

      const h = Math.min(1, majorStrand * 0.8 + microWire * majorStrand);
      heights[y * size + x] = h;

      // Brushed galvanized steel albedo (bright polished crown, deep gunmetal grooves)
      const base = 58 + h * 174;
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.round(base * 0.96);
      aImg.data[idx + 1] = Math.round(base * 0.99);
      aImg.data[idx + 2] = Math.round(Math.min(255, base * 1.07));
      aImg.data[idx + 3] = 255;

      // Roughness: gleaming low roughness on ridges (~0.14), matte oil/shadow in crevices (~0.72)
      const rough = Math.round((0.72 - h * 0.58) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heights, size, 7.8);

  return {
    map: configureTexture(new THREE.CanvasTexture(albedoCanvas), anisotropy, true, 2, 220),
    normalMap: configureTexture(new THREE.CanvasTexture(normalCanvas), anisotropy, false, 2, 220),
    roughnessMap: configureTexture(new THREE.CanvasTexture(roughCanvas), anisotropy, false, 2, 220),
  };
}

/**
 * High-definition 512x512 procedural micro-detail PBR maps for the realistic chef's clothing,
 * pleated toque, dermal skin pores, anisotropic hair strands, pebbled leather shoes,
 * brushed silver serving tray, kiln-glazed porcelain, and rooftop concrete.
 */
export function createMicroDetailPbr(anisotropy: number): MicroDetailPbrSet {
  const fSize = 512;

  const hash2 = (ix: number, iy: number) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  // 1) Crisp Cotton Herringbone/Twill Chef Fabric Weave (512x512)
  const fHeights = new Float32Array(fSize * fSize);
  const fRoughCanvas = document.createElement('canvas');
  fRoughCanvas.width = fSize;
  fRoughCanvas.height = fSize;
  const frCtx = fRoughCanvas.getContext('2d')!;
  const frImg = frCtx.createImageData(fSize, fSize);

  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const u = x / fSize;
      const v = y / fSize;
      const warp = Math.sin(u * Math.PI * 2 * 64) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 2 * 64) * 0.5 + 0.5;
      const twill = Math.sin((u + v) * Math.PI * 2 * 32) * 0.5 + 0.5;
      const softCrease = Math.sin(u * Math.PI * 2 * 3 + Math.sin(v * Math.PI * 2 * 2) * 0.6) * 0.14;
      const grain = (hash2(x, y) - 0.5) * 0.08;
      const h = Math.max(0, Math.min(1, warp * 0.30 + weft * 0.30 + twill * 0.28 + softCrease + grain + 0.08));
      fHeights[y * fSize + x] = h;

      const rVal = Math.round((0.72 + (1 - h) * 0.22) * 255);
      const idx = (y * fSize + x) * 4;
      frImg.data[idx] = rVal;
      frImg.data[idx + 1] = rVal;
      frImg.data[idx + 2] = rVal;
      frImg.data[idx + 3] = 255;
    }
  }
  frCtx.putImageData(frImg, 0, 0);
  const fabricNormalCanvas = heightToNormalCanvas(fHeights, fSize, 2.8);

  // 2) Crisp Pleated Chef Toque Vertical Flutes (512x512)
  const tHeights = new Float32Array(fSize * fSize);
  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const pleat = Math.sin((x / fSize) * Math.PI * 2 * 20) * 0.5 + 0.5;
      const fineWeave = Math.sin((y / fSize) * Math.PI * 2 * 72) * 0.10 + Math.sin((x / fSize) * Math.PI * 2 * 72) * 0.06;
      tHeights[y * fSize + x] = pleat * 0.84 + fineWeave;
    }
  }
  const toqueNormalCanvas = heightToNormalCanvas(tHeights, fSize, 3.4);

  // 3) Realistic Dermal Skin Micro-Pores & Subtle Grain (512x512)
  const sHeights = new Float32Array(fSize * fSize);
  const sRoughCanvas = document.createElement('canvas');
  sRoughCanvas.width = fSize;
  sRoughCanvas.height = fSize;
  const srCtx = sRoughCanvas.getContext('2d')!;
  const srImg = srCtx.createImageData(fSize, fSize);

  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const cellA = hash2(x >> 1, y >> 1);
      const cellB = hash2((x + 3) >> 2, (y + 5) >> 2);
      const fine = hash2(x, y);
      const pore = cellA > 0.84 ? -(cellA - 0.84) * 1.4 : 0;
      const h = Math.max(0, Math.min(1, 0.52 + (cellB - 0.5) * 0.18 + (fine - 0.5) * 0.14 + pore));
      sHeights[y * fSize + x] = h;

      // Natural skin roughness variation (~0.38..0.54: subtle oil sheen on micro-ridges, matte in pores)
      const rVal = Math.round((0.52 - h * 0.14) * 255);
      const idx = (y * fSize + x) * 4;
      srImg.data[idx] = rVal;
      srImg.data[idx + 1] = rVal;
      srImg.data[idx + 2] = rVal;
      srImg.data[idx + 3] = 255;
    }
  }
  srCtx.putImageData(srImg, 0, 0);
  const skinNormalCanvas = heightToNormalCanvas(sHeights, fSize, 1.35);

  // 4) Anisotropic Hair & Mustache Strand Grooves (512x512)
  const hHeights = new Float32Array(fSize * fSize);
  const hRoughCanvas = document.createElement('canvas');
  hRoughCanvas.width = fSize;
  hRoughCanvas.height = fSize;
  const hrCtx = hRoughCanvas.getContext('2d')!;
  const hrImg = hrCtx.createImageData(fSize, fSize);

  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const wave = Math.sin((y / fSize) * Math.PI * 2 * 4) * 6.0;
      const sx = (x + wave) / fSize;
      const strand = Math.sin(sx * Math.PI * 2 * 96) * 0.5 + 0.5;
      const clump = Math.sin(sx * Math.PI * 2 * 18) * 0.5 + 0.5;
      const h = strand * 0.62 + clump * 0.28 + hash2(x >> 1, y >> 3) * 0.10;
      hHeights[y * fSize + x] = h;

      const rVal = Math.round((0.54 - h * 0.24) * 255);
      const idx = (y * fSize + x) * 4;
      hrImg.data[idx] = rVal;
      hrImg.data[idx + 1] = rVal;
      hrImg.data[idx + 2] = rVal;
      hrImg.data[idx + 3] = 255;
    }
  }
  hrCtx.putImageData(hrImg, 0, 0);
  const hairNormalCanvas = heightToNormalCanvas(hHeights, fSize, 2.6);

  // 5) Pebbled Leather Grain (512x512)
  const lHeights = new Float32Array(fSize * fSize);
  const lRoughCanvas = document.createElement('canvas');
  lRoughCanvas.width = fSize;
  lRoughCanvas.height = fSize;
  const lrCtx = lRoughCanvas.getContext('2d')!;
  const lrImg = lrCtx.createImageData(fSize, fSize);

  const lCells = 32;
  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const gx = (x / fSize) * lCells;
      const gy = (y / fSize) * lCells;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;
      let minDist = 1.0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % lCells + lCells) % lCells;
          const cy = ((iy + oy) % lCells + lCells) % lCells;
          const px = ox + 0.15 + hash2(cx, cy) * 0.7 - fx;
          const py = oy + 0.15 + hash2(cy + 17, cx + 31) * 0.7 - fy;
          const d = Math.sqrt(px * px + py * py);
          if (d < minDist) minDist = d;
        }
      }
      const h = Math.max(0, 1.0 - minDist * 1.45);
      lHeights[y * fSize + x] = h;

      const rVal = Math.round((0.44 - h * 0.24) * 255);
      const idx = (y * fSize + x) * 4;
      lrImg.data[idx] = rVal;
      lrImg.data[idx + 1] = rVal;
      lrImg.data[idx + 2] = rVal;
      lrImg.data[idx + 3] = 255;
    }
  }
  lrCtx.putImageData(lrImg, 0, 0);
  const leatherNormalCanvas = heightToNormalCanvas(lHeights, fSize, 3.2);

  // 6) Brushed Spun Metal for Serving Tray & Chrome Rims (512x512)
  const bHeights = new Float32Array(fSize * fSize);
  const bRoughCanvas = document.createElement('canvas');
  bRoughCanvas.width = fSize;
  bRoughCanvas.height = fSize;
  const brCtx = bRoughCanvas.getContext('2d')!;
  const brImg = brCtx.createImageData(fSize, fSize);

  for (let y = 0; y < fSize; y++) {
    const streak = hash2(0, y) * 0.52 + Math.sin((y / fSize) * Math.PI * 2 * 84) * 0.28 + 0.2;
    for (let x = 0; x < fSize; x++) {
      const h = streak * 0.82 + hash2(x, y) * 0.18;
      bHeights[y * fSize + x] = h;
      const rVal = Math.round((0.09 + h * 0.14) * 255);
      const idx = (y * fSize + x) * 4;
      brImg.data[idx] = rVal;
      brImg.data[idx + 1] = rVal;
      brImg.data[idx + 2] = rVal;
      brImg.data[idx + 3] = 255;
    }
  }
  brCtx.putImageData(brImg, 0, 0);
  const brushedNormalCanvas = heightToNormalCanvas(bHeights, fSize, 1.75);

  // 7) Lathe-Thrown Porcelain Kiln Glaze Micro-Normal & Roughness (512x512)
  const pHeights = new Float32Array(fSize * fSize);
  const pRoughCanvas = document.createElement('canvas');
  pRoughCanvas.width = fSize;
  pRoughCanvas.height = fSize;
  const prCtx = pRoughCanvas.getContext('2d')!;
  const prImg = prCtx.createImageData(fSize, fSize);

  for (let y = 0; y < fSize; y++) {
    const dy = y / fSize - 0.5;
    for (let x = 0; x < fSize; x++) {
      const dx = x / fSize - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy);
      const ring = Math.sin(r * Math.PI * 2 * 26) * 0.5 + 0.5;
      const microGlaze = (hash2(x >> 2, y >> 2) - 0.5) * 0.15;
      const h = Math.max(0, Math.min(1, ring * 0.38 + 0.48 + microGlaze));
      pHeights[y * fSize + x] = h;

      const rVal = Math.round((0.06 + (1 - h) * 0.06) * 255);
      const idx = (y * fSize + x) * 4;
      prImg.data[idx] = rVal;
      prImg.data[idx + 1] = rVal;
      prImg.data[idx + 2] = rVal;
      prImg.data[idx + 3] = 255;
    }
  }
  prCtx.putImageData(prImg, 0, 0);
  const porcelainNormalCanvas = heightToNormalCanvas(pHeights, fSize, 0.55);

  // 8) Architectural Rooftop Tar/Gravel Concrete with Expansion Joints (512x512)
  const roofCanvas = document.createElement('canvas');
  roofCanvas.width = fSize;
  roofCanvas.height = fSize;
  const rfCtx = roofCanvas.getContext('2d')!;
  const rfImg = rfCtx.createImageData(fSize, fSize);

  const roofRoughCanvas = document.createElement('canvas');
  roofRoughCanvas.width = fSize;
  roofRoughCanvas.height = fSize;
  const rfrCtx = roofRoughCanvas.getContext('2d')!;
  const rfrImg = rfrCtx.createImageData(fSize, fSize);

  const roofHeights = new Float32Array(fSize * fSize);
  for (let y = 0; y < fSize; y++) {
    for (let x = 0; x < fSize; x++) {
      const seam = (x % 128 < 3 || y % 128 < 3) ? -0.32 : 0;
      const grit = hash2(x, y) * 0.22 + hash2(x >> 2, y >> 2) * 0.24 + hash2(x >> 4, y >> 4) * 0.14;
      const h = Math.max(0, Math.min(1, 0.44 + grit + seam));
      roofHeights[y * fSize + x] = h;

      const base = Math.round(34 + h * 42);
      const idx = (y * fSize + x) * 4;
      rfImg.data[idx] = Math.round(base * 0.95);
      rfImg.data[idx + 1] = Math.round(base * 0.91);
      rfImg.data[idx + 2] = Math.round(base * 1.16);
      rfImg.data[idx + 3] = 255;

      const rVal = Math.round((0.88 - h * 0.26) * 255);
      rfrImg.data[idx] = rVal;
      rfrImg.data[idx + 1] = rVal;
      rfrImg.data[idx + 2] = rVal;
      rfrImg.data[idx + 3] = 255;
    }
  }
  rfCtx.putImageData(rfImg, 0, 0);
  rfrCtx.putImageData(rfrImg, 0, 0);
  const roofNormalCanvas = heightToNormalCanvas(roofHeights, fSize, 3.0);

  return {
    fabricNormal: configureTexture(new THREE.CanvasTexture(fabricNormalCanvas), anisotropy, false, 4, 4),
    fabricRoughness: configureTexture(new THREE.CanvasTexture(fRoughCanvas), anisotropy, false, 4, 4),
    toqueNormal: configureTexture(new THREE.CanvasTexture(toqueNormalCanvas), anisotropy, false, 2, 2),
    skinNormal: configureTexture(new THREE.CanvasTexture(skinNormalCanvas), anisotropy, false, 3, 3),
    skinRoughness: configureTexture(new THREE.CanvasTexture(sRoughCanvas), anisotropy, false, 3, 3),
    hairNormal: configureTexture(new THREE.CanvasTexture(hairNormalCanvas), anisotropy, false, 4, 4),
    hairRoughness: configureTexture(new THREE.CanvasTexture(hRoughCanvas), anisotropy, false, 4, 4),
    leatherNormal: configureTexture(new THREE.CanvasTexture(leatherNormalCanvas), anisotropy, false, 3, 3),
    leatherRoughness: configureTexture(new THREE.CanvasTexture(lRoughCanvas), anisotropy, false, 3, 3),
    brushedMetalNormal: configureTexture(new THREE.CanvasTexture(brushedNormalCanvas), anisotropy, false, 2, 2),
    brushedMetalRoughness: configureTexture(new THREE.CanvasTexture(bRoughCanvas), anisotropy, false, 2, 2),
    porcelainNormal: configureTexture(new THREE.CanvasTexture(porcelainNormalCanvas), anisotropy, false, 2, 2),
    porcelainRoughness: configureTexture(new THREE.CanvasTexture(pRoughCanvas), anisotropy, false, 2, 2),
    roofMap: configureTexture(new THREE.CanvasTexture(roofCanvas), anisotropy, true, 2, 2),
    roofNormal: configureTexture(new THREE.CanvasTexture(roofNormalCanvas), anisotropy, false, 2, 2),
    roofRoughness: configureTexture(new THREE.CanvasTexture(roofRoughCanvas), anisotropy, false, 2, 2),
  };
}
