import * as THREE from 'three';

/**
 * High-contrast 2-band cel shading gradient (pure white + stark crisp gray shadow).
 */
export function createToonGradientMap() {
  const data = new Uint8Array([
    225, 225, 225, 255, // crisp comic shadow band
    255, 255, 255, 255  // pure stark white
  ]);
  const tex = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper to draw a slightly organic hand-inked line (2D Cafe Tokyo vibe).
 */
function inkLine(ctx, x1, y1, x2, y2, width = 5) {
  ctx.save();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const wobble = (Math.sin(i * 19.7 + x1 * 0.13 + y1 * 0.17) * 1.4);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.lineTo(x1 + dx * t + nx * wobble, y1 + dy * t + ny * wobble);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function inkRect(ctx, x, y, w, h, width = 5) {
  inkLine(ctx, x, y, x + w, y, width);
  inkLine(ctx, x + w, y, x + w, y + h, width);
  inkLine(ctx, x + w, y + h, x, y + h, width);
  inkLine(ctx, x, y + h, x, y, width);
}

/**
 * 2D-Cafe style stark white wall with hand-inked architectural wainscoting & baseboard.
 */
export function createWallTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Pure stark white
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Top crown molding double ink lines
  inkLine(ctx, 0, 16, w, 16, 6);
  inkLine(ctx, 0, 30, w, 30, 3);

  // Lower chair rail (wainscoting top)
  const railY = 380;
  inkLine(ctx, 0, railY, w, railY, 6);
  inkLine(ctx, 0, railY + 12, w, railY + 12, 3);

  // Drawn wainscoting rectangular panels along the lower wall (like the 2D Cafe!)
  inkRect(ctx, 28, railY + 26, 206, 72, 4.5);
  inkRect(ctx, 38, railY + 35, 186, 54, 2.5);

  inkRect(ctx, 278, railY + 26, 206, 72, 4.5);
  inkRect(ctx, 288, railY + 35, 186, 54, 2.5);

  // Thick black baseboard at bottom
  inkLine(ctx, 0, h - 18, w, h - 18, 6);
  inkLine(ctx, 0, h - 5, w, h - 5, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Art Deco tan/gold elongated fan-leaf wallpaper for Secret Room 46 (matching Blue Prince).
 * Tall, tightly-packed pointed palm/feather arches with upward-curving V-fronds on dark charcoal.
 */
export function createArtDecoWallpaperTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Deep warm charcoal-espresso ground
  ctx.fillStyle = '#1d1915';
  ctx.fillRect(0, 0, size, size);

  const drawFeatherLeaf = (cx, bottomY, halfW, h) => {
    ctx.save();
    // Dark fill inside leaf so overlapping rows layer cleanly like real Art Deco wallpaper
    ctx.beginPath();
    ctx.moveTo(cx, bottomY);
    ctx.bezierCurveTo(cx - halfW * 1.15, bottomY - h * 0.38, cx - halfW * 0.95, bottomY - h * 0.78, cx, bottomY - h);
    ctx.bezierCurveTo(cx + halfW * 0.95, bottomY - h * 0.78, cx + halfW * 1.15, bottomY - h * 0.38, cx, bottomY);
    ctx.closePath();
    ctx.fillStyle = '#231e18';
    ctx.fill();
    ctx.strokeStyle = '#a68756';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Central vertical stem
    ctx.strokeStyle = '#b99964';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, bottomY - 4);
    ctx.lineTo(cx, bottomY - h + 6);
    ctx.stroke();

    // Upward-curving symmetrical feather fronds (signature Art Deco leaf pattern!)
    ctx.strokeStyle = '#9c7f50';
    ctx.lineWidth = 2.6;
    const pairs = 6;
    for (let i = 1; i <= pairs; i++) {
      const t = i / (pairs + 1);
      const sy = bottomY - h * (0.12 + t * 0.68);
      const spread = halfW * Math.sin(t * Math.PI * 0.88) * 0.92;
      const tipY = sy - h * 0.16;
      // Left frond
      ctx.beginPath();
      ctx.moveTo(cx, sy);
      ctx.quadraticCurveTo(cx - spread * 0.55, sy - h * 0.04, cx - spread, tipY);
      ctx.stroke();
      // Right frond
      ctx.beginPath();
      ctx.moveTo(cx, sy);
      ctx.quadraticCurveTo(cx + spread * 0.55, sy - h * 0.04, cx + spread, tipY);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Dense staggered overlapping rows of tall slender Art Deco leaves
  const cols = 4;
  const rows = 3;
  const cw = size / cols;
  const ch = size / rows;
  for (let row = -1; row <= rows + 1; row++) {
    const offsetX = (Math.abs(row) % 2) * (cw / 2);
    for (let col = -1; col <= cols + 1; col++) {
      drawFeatherLeaf(col * cw + offsetX + cw / 2, row * ch + ch * 1.05, cw * 0.48, ch * 1.28);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Crisp 1024x1024 architectural gallery floor tiles — pure white/off-white with sharp black ink grout.
 */
export function createFloorTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fbfbfa';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#f5f5f2';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Razor-sharp straight architectural ink grout lines
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Crisp comic/architectural bench seat texture (hand-inked double border like 2D Cafe chairs!).
 */
export function createBenchTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  inkRect(ctx, 10, 10, w - 20, h - 20, 9);
  inkRect(ctx, 28, 28, w - 56, h - 56, 4);

  // Subtle comic hatching strokes near corners
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(36 + i * 9, h - 32);
    ctx.lineTo(44 + i * 9, h - 46);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Loads a 1x1 (or larger) pixel art PNG and integer-upscales small sources onto a high-res
 * offscreen canvas BEFORE uploading to WebGL with LinearMipmapLinearFilter + max anisotropy.
 *
 * Why: Direct NearestFilter on a 1x1 texture in 3D causes uneven pixel widths ("wobble")
 * at oblique angles. Integer-upscaling to >=1024px first makes every pixel a rock-solid
 * square block whose edges anti-alias cleanly on screen with zero blur and zero wobble!
 */
export function loadPixelArtTexture(url, maxAnisotropy = 16, onLoad = null) {
  const placeholder = document.createElement('canvas');
  placeholder.width = 2;
  placeholder.height = 2;
  const tex = new THREE.CanvasTexture(placeholder);
  tex.colorSpace = THREE.SRGBColorSpace;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    // Choose an integer scale factor so the largest side is ~1200-1600px
    const maxDim = Math.max(srcW, srcH);
    const scale = maxDim < 1024 ? Math.max(1, Math.ceil(1200 / maxDim)) : 1;

    const upCanvas = document.createElement('canvas');
    upCanvas.width = srcW * scale;
    upCanvas.height = srcH * scale;
    const ctx = upCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, upCanvas.width, upCanvas.height);

    tex.image = upCanvas;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAnisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    if (onLoad) onLoad(tex, srcW, srcH);
  };
  img.src = url;
  return tex;
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Entrance placard canvas texture (bold 2D-Cafe black ink frame on pure white).
 */
export function createPlacardTexture(title, body, roomNumber = '') {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  inkRect(ctx, 18, 18, w - 36, h - 36, 12);
  inkRect(ctx, 36, 36, w - 72, h - 72, 4);

  ctx.fillStyle = '#444444';
  ctx.font = '700 26px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(roomNumber ? `GALLERY ${roomNumber}` : 'GALLERY NOTES', 72, 102);

  ctx.fillStyle = '#0e0e0e';
  ctx.font = '700 48px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  const titleLines = wrapLines(ctx, title, w - 144);
  let y = 168;
  for (const tl of titleLines) {
    ctx.fillText(tl, 72, y);
    y += 58;
  }

  ctx.fillStyle = '#0e0e0e';
  ctx.fillRect(72, y - 16, 130, 6);
  y += 42;

  ctx.fillStyle = '#1a1a1a';
  const paragraphs = body.split(/<br\s*\/?>/i);
  for (let pi = 0; pi < paragraphs.length; pi++) {
    const raw = paragraphs[pi].trim();
    const isItalic = /^<em>.*<\/em>$/i.test(raw);
    const cleanText = raw.replace(/<\/?em>/gi, '');
    ctx.font = `${isItalic ? 'italic ' : ''}400 32px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    if (pi > 0) y += 16;
    const bodyLines = wrapLines(ctx, cleanText, w - 144);
    for (const bl of bodyLines) {
      ctx.fillText(bl, 72, y);
      y += 46;
    }
  }

  ctx.fillStyle = '#666666';
  ctx.font = '700 22px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Click to read closer', 72, h - 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Small wall detail plaque mounted next to each artwork.
 */
export function createArtworkPlaqueTexture(artwork) {
  const w = 640;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  inkRect(ctx, 10, 10, w - 20, h - 20, 10);

  ctx.fillStyle = '#555555';
  ctx.font = '700 24px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`NO. ${String(artwork.order).padStart(2, '0')} · ${artwork.date}`, 40, 62);

  ctx.fillStyle = '#0e0e0e';
  ctx.font = '700 40px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(artwork.title, 40, 116);

  let y = 142;
  if (artwork.subtitle) {
    ctx.fillStyle = '#555555';
    ctx.font = 'italic 400 24px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(artwork.subtitle, 40, 150);
    y = 170;
  }

  ctx.fillStyle = '#0e0e0e';
  ctx.fillRect(40, y, 76, 5);

  ctx.fillStyle = '#1e1e1e';
  ctx.font = '400 25px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  y += 42;
  const meta = [
    `${artwork.dimensions}  ·  ${artwork.colors} colors`,
    artwork.medium
  ];
  if (artwork.timeSpent) meta.push(`Time: ${artwork.timeSpent}`);
  for (const m of meta) {
    ctx.fillText(m, 40, y);
    y += 38;
  }

  if (artwork.notes) {
    ctx.fillStyle = '#444444';
    y += 10;
    const paras = artwork.notes.split(/<br\s*\/?>/i);
    let rendered = 0;
    for (let pi = 0; pi < paras.length && rendered < 3; pi++) {
      const raw = paras[pi].trim();
      const isItalic = /^<em>.*<\/em>$/i.test(raw);
      const clean = raw.replace(/<\/?em>/gi, '');
      ctx.font = `${isItalic ? 'italic ' : ''}400 22px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      const noteLines = wrapLines(ctx, clean, w - 80);
      for (const nl of noteLines) {
        if (rendered >= 3) break;
        ctx.fillText(nl, 40, y);
        y += 30;
        rendered++;
      }
    }
  }

  if (artwork.timelapse) {
    ctx.fillStyle = '#0e0e0e';
    ctx.font = '700 20px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('▶ MAKING-OF', w - 36, h - 32);
    ctx.textAlign = 'left';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Crisp doorway lintel sign (bold black ink border on white).
 */
export function createDoorSignTexture(label) {
  const w = 512;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  inkRect(ctx, 6, 6, w - 12, h - 12, 8);

  ctx.fillStyle = '#0e0e0e';
  ctx.font = '700 34px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}
