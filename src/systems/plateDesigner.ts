import * as THREE from 'three';
import { CustomPlateConfig } from '../types';

/**
 * Draws the custom plate pattern onto a 2D canvas.
 * Works both for the 512x512 3D CanvasTexture and the live circular preview in the Plate Designer modal.
 */
export function renderPlatePatternCanvas(
  canvas: HTMLCanvasElement,
  config: CustomPlateConfig,
  isPreview = false
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.5;

  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (isPreview) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    ctx.clip();
  }

  // Base fill
  ctx.fillStyle = config.primaryColor;
  ctx.fillRect(0, 0, w, h);

  const drawRadius = isPreview ? r * 0.94 : r;

  // Pattern rendering
  switch (config.pattern) {
    case 'solid': {
      // Subtle radial well shading + fine outer accent hairline
      const grad = ctx.createRadialGradient(cx, cy, drawRadius * 0.12, cx, cy, drawRadius);
      grad.addColorStop(0, 'rgba(255,255,255,0.10)');
      grad.addColorStop(0.68, 'rgba(0,0,0,0.03)');
      grad.addColorStop(0.82, 'rgba(255,255,255,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.045;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'rim_stripe': {
      // Classic bistro concentric double rim stripes + subtle inner medallion ring
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.085;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.87, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = drawRadius * 0.028;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.74, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.45;
      ctx.lineWidth = drawRadius * 0.018;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }

    case 'spiral': {
      // Bold dual-arm artistic spiral swirling outward
      ctx.strokeStyle = config.accentColor;
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 2; arm++) {
        const baseAngle = arm * Math.PI;
        ctx.beginPath();
        const steps = 110;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const angle = baseAngle + t * Math.PI * 4.2;
          const rad = t * drawRadius * 0.95;
          const x = cx + Math.cos(angle) * rad;
          const y = cy + Math.sin(angle) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineWidth = drawRadius * 0.085;
        ctx.stroke();
      }
      break;
    }

    case 'polka_dots': {
      ctx.fillStyle = config.accentColor;
      // Center dot
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.095, 0, Math.PI * 2);
      ctx.fill();

      // Inner ring of 6 dots
      const ring1Count = 6;
      for (let i = 0; i < ring1Count; i++) {
        const ang = (i / ring1Count) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(ang) * drawRadius * 0.37,
          cy + Math.sin(ang) * drawRadius * 0.37,
          drawRadius * 0.085,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Outer ring of 12 dots
      const ring2Count = 12;
      for (let i = 0; i < ring2Count; i++) {
        const ang = (i / ring2Count) * Math.PI * 2 + Math.PI / ring2Count;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(ang) * drawRadius * 0.74,
          cy + Math.sin(ang) * drawRadius * 0.74,
          drawRadius * 0.075,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      break;
    }

    case 'checkered': {
      // Crisp polar checkerboard rings
      ctx.fillStyle = config.accentColor;
      const rings = 4;
      const sectors = 12;
      const innerStart = drawRadius * 0.16;
      const ringStep = (drawRadius * 0.98 - innerStart) / rings;
      for (let ri = 0; ri < rings; ri++) {
        const r0 = innerStart + ri * ringStep;
        const r1 = r0 + ringStep;
        for (let si = 0; si < sectors; si++) {
          if ((ri + si) % 2 !== 0) continue;
          const a0 = (si / sectors) * Math.PI * 2;
          const a1 = ((si + 1) / sectors) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r1, a0, a1);
          ctx.arc(cx, cy, r0, a1, a0, true);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }

    case 'starburst': {
      // 12-point Art Deco sunburst rays
      ctx.fillStyle = config.accentColor;
      const rays = 12;
      const step = (Math.PI * 2) / rays;
      for (let i = 0; i < rays; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.44;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, drawRadius * 0.98, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      // Clean central medallion
      ctx.fillStyle = config.primaryColor;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.04;
      ctx.stroke();
      break;
    }

    case 'prism_ring': {
      // Trick-Gate unlock: concentric faceted prism rings with diamond nodes
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.055;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = drawRadius * 0.028;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Octagonal faceted prism polygon & diamond accents
      const facets = 8;
      ctx.beginPath();
      for (let i = 0; i <= facets; i++) {
        const a = (i / facets) * Math.PI * 2 - Math.PI / 8;
        const px = cx + Math.cos(a) * drawRadius * 0.74;
        const py = cy + Math.sin(a) * drawRadius * 0.74;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineWidth = drawRadius * 0.025;
      ctx.stroke();

      ctx.fillStyle = config.accentColor;
      for (let i = 0; i < facets; i++) {
        const a = (i / facets) * Math.PI * 2;
        const px = cx + Math.cos(a) * drawRadius * 0.74;
        const py = cy + Math.sin(a) * drawRadius * 0.74;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a + Math.PI / 4);
        const s = drawRadius * 0.075;
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.restore();
      }

      // Inner jewel ring
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'skyline_star': {
      // Trick-Gate unlock: crisp 8-point skyline compass star + Art Deco spire rim
      ctx.fillStyle = config.accentColor;
      const spikes = 8;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? drawRadius * 0.76 : drawRadius * 0.28;
        const ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Inner contrasting star core
      ctx.fillStyle = config.primaryColor;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.032;
      ctx.stroke();

      // Skyline crenellated outer ring
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = drawRadius * 0.045;
      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.89, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = config.accentColor;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const px = cx + Math.cos(ang) * drawRadius * 0.82;
        const py = cy + Math.sin(ang) * drawRadius * 0.82;
        ctx.beginPath();
        ctx.arc(px, py, drawRadius * 0.026, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'neon_vortex': {
      // Trick-Gate unlock: 6-arm swirling kinetic vortex with energy beads
      ctx.strokeStyle = config.accentColor;
      ctx.lineCap = 'round';
      const arms = 6;
      for (let arm = 0; arm < arms; arm++) {
        const baseA = (arm / arms) * Math.PI * 2;
        ctx.beginPath();
        const steps = 42;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const ang = baseA + t * Math.PI * 1.45;
          const rad = drawRadius * (0.12 + t * 0.82);
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.lineWidth = drawRadius * 0.048;
        ctx.stroke();
      }

      // Vortex energy dots & glowing rim
      ctx.fillStyle = config.accentColor;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + 0.25;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(ang) * drawRadius * 0.66,
          cy + Math.sin(ang) * drawRadius * 0.66,
          drawRadius * 0.036,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, drawRadius * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // Subtle plate contour depth shading (well lip)
  const wellGrad = ctx.createRadialGradient(cx, cy, drawRadius * 0.52, cx, cy, drawRadius * 0.72);
  wellGrad.addColorStop(0, 'rgba(0,0,0,0)');
  wellGrad.addColorStop(0.5, 'rgba(0,0,0,0.09)');
  wellGrad.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = wellGrad;
  ctx.fillRect(0, 0, w, h);

  // Material finish sheen in 2D modal preview
  if (isPreview) {
    if (config.finish === 'metallic') {
      const sheen = ctx.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
      sheen.addColorStop(0.32, 'rgba(255,255,255,0.04)');
      sheen.addColorStop(0.52, 'rgba(255,255,255,0.42)');
      sheen.addColorStop(0.75, 'rgba(0,0,0,0.16)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.22)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    } else if (config.finish === 'neon') {
      const glow = ctx.createRadialGradient(cx, cy, drawRadius * 0.25, cx, cy, drawRadius);
      glow.addColorStop(0, 'rgba(255,255,255,0.14)');
      glow.addColorStop(0.72, 'rgba(255,255,255,0.05)');
      glow.addColorStop(1, 'rgba(255,255,255,0.38)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    } else {
      // Porcelain specular arc
      const gloss = ctx.createRadialGradient(
        cx - drawRadius * 0.34,
        cy - drawRadius * 0.34,
        drawRadius * 0.05,
        cx - drawRadius * 0.2,
        cy - drawRadius * 0.2,
        drawRadius * 0.72
      );
      gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
      gloss.addColorStop(0.4, 'rgba(255,255,255,0.08)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.restore();

  // Outer rim ring in preview
  if (isPreview) {
    ctx.save();
    ctx.strokeStyle = config.accentColor;
    ctx.lineWidth = Math.max(3, r * 0.055);
    if (config.finish === 'neon') {
      ctx.shadowColor = config.accentColor;
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Generates a 512x512 sRGB CanvasTexture for the 3D plates on the chef's tray.
 */
export function createCustomPlateTexture(
  config: CustomPlateConfig,
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  renderPlatePatternCanvas(canvas, config, false);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Applies procedural pattern texture & PBR finish (Porcelain, Shiny Metallic, or Glowing Neon)
 * to the shared plate body and outer rim materials.
 */
export function applyCustomPlateMaterials(
  plateMat: THREE.MeshPhysicalMaterial,
  rimMat: THREE.MeshPhysicalMaterial,
  config: CustomPlateConfig,
  texture: THREE.CanvasTexture
): void {
  const primaryCol = new THREE.Color(config.primaryColor);
  const accentCol = new THREE.Color(config.accentColor);

  plateMat.map = texture;
  plateMat.color.setHex(0xffffff);

  if (config.finish === 'metallic') {
    plateMat.roughness = 0.11;
    plateMat.metalness = 0.96;
    plateMat.clearcoat = 0.85;
    plateMat.clearcoatRoughness = 0.05;
    plateMat.iridescence = 0.22;
    plateMat.envMapIntensity = 2.35;
    plateMat.emissive.copy(primaryCol);
    plateMat.emissiveMap = null;
    plateMat.emissiveIntensity = 0.06;

    rimMat.color.copy(accentCol);
    rimMat.roughness = 0.08;
    rimMat.metalness = 0.98;
    rimMat.clearcoat = 0.85;
    rimMat.clearcoatRoughness = 0.04;
    rimMat.envMapIntensity = 2.5;
    rimMat.emissive.copy(accentCol);
    rimMat.emissiveIntensity = 0.1;
  } else if (config.finish === 'neon') {
    plateMat.roughness = 0.14;
    plateMat.metalness = 0.18;
    plateMat.clearcoat = 1.0;
    plateMat.clearcoatRoughness = 0.06;
    plateMat.iridescence = 0.35;
    plateMat.envMapIntensity = 1.45;
    plateMat.emissive.setHex(0xffffff);
    plateMat.emissiveMap = texture;
    plateMat.emissiveIntensity = 1.1;

    rimMat.color.copy(accentCol);
    rimMat.roughness = 0.12;
    rimMat.metalness = 0.25;
    rimMat.clearcoat = 1.0;
    rimMat.clearcoatRoughness = 0.05;
    rimMat.envMapIntensity = 1.6;
    rimMat.emissive.copy(accentCol);
    rimMat.emissiveIntensity = 1.85;
  } else {
    // Porcelain
    plateMat.roughness = 0.08;
    plateMat.metalness = 0.02;
    plateMat.clearcoat = 1.0;
    plateMat.clearcoatRoughness = 0.045;
    plateMat.iridescence = 0.14;
    plateMat.envMapIntensity = 1.25;
    plateMat.emissive.setHex(0x000000);
    plateMat.emissiveMap = null;
    plateMat.emissiveIntensity = 0;

    rimMat.color.copy(accentCol);
    rimMat.roughness = 0.14;
    rimMat.metalness = 0.92;
    rimMat.clearcoat = 0.65;
    rimMat.clearcoatRoughness = 0.06;
    rimMat.envMapIntensity = 2.15;
    rimMat.emissive.setHex(0x000000);
    rimMat.emissiveIntensity = 0;
  }

  plateMat.needsUpdate = true;
  rimMat.needsUpdate = true;
}
