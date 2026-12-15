import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createRosewoodTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#331D15';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * 256;
    const tone = i % 3 === 0 ? '#24120C' : i % 3 === 1 ? '#44271C' : '#2D1811';
    ctx.strokeStyle = tone;
    ctx.globalAlpha = 0.22 + (i % 5) * 0.05;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.025 + i * 0.6) * 2.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#180B07';
  for (let i = 0; i < 650; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 256;
    ctx.fillRect(x, y, 4 + (i % 9), 1);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(2.5, 1);
  return tex;
}

/**
 * 1024x1024 bookmatched Sitka spruce soundboard mapped [0..1, 0..1] across the entire body (zero tiling).
 */
export function createBookmatchedSpruceTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 1024);

  // Subtle warm honey-to-vintage-amber radial & edge warmth
  const bg = ctx.createRadialGradient(480, 512, 120, 512, 512, 640);
  bg.addColorStop(0, '#E2B46D');
  bg.addColorStop(0.55, '#D29B4F');
  bg.addColorStop(1, '#BA7F37');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Symmetrical bookmatched horizontal grain lines along neck-to-bridge axis (X)
  for (let i = 1; i < 240; i++) {
    const offset = (i / 240) * 512;
    const tone = i % 3 === 0 ? '#A46A28' : i % 3 === 1 ? '#ECC685' : '#BD833A';
    ctx.strokeStyle = tone;
    ctx.globalAlpha = 0.08 + (i % 4) * 0.03;
    ctx.lineWidth = i % 5 === 0 ? 1.5 : 0.9;

    for (const sign of [-1, 1] as const) {
      const yBase = 512 + sign * offset;
      ctx.beginPath();
      ctx.moveTo(0, yBase);
      for (let x = 0; x <= 1024; x += 64) {
        const wave = Math.sin(x * 0.008 + i * 0.21) * 2.2;
        ctx.lineTo(x, yBase + sign * wave);
      }
      ctx.stroke();
    }
  }

  // Delicate vertical medullary ray silk flecks (signature of quartersawn Sitka spruce)
  ctx.strokeStyle = '#F7DBA4';
  for (let i = 0; i < 420; i++) {
    const x = (i * 137) % 1024;
    const y = (i * 293) % 1024;
    ctx.globalAlpha = 0.05 + (i % 3) * 0.025;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y + 14 + (i % 18));
    ctx.stroke();
  }

  // Subtle bookmatch centerline seam at y = 512
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#9C6426';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(1024, 512);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createTortoiseshellTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#240B06';
  ctx.fillRect(0, 0, 512, 512);

  const patches = ['#8C3B14', '#C86823', '#4A180B', '#A94D1A', '#1A0704'];
  for (let i = 0; i < 180; i++) {
    const x = (i * 173 + (i % 7) * 29) % 512;
    const y = (i * 227 + (i % 5) * 41) % 512;
    const rx = 14 + (i % 26);
    const ry = 8 + ((i * 3) % 18);
    const rot = ((i * 37) % 180) * (Math.PI / 180);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.25 + (i % 4) * 0.11;
    ctx.fillStyle = patches[i % patches.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRosetteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Map outer radius = 0.61 -> 252px, inner soundhole = 0.50 -> 206px
  const ring = (rPx: number, width: number, color: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  // Inner purfling (black - ivory - black)
  ring(211, 3.5, '#190E0A');
  ring(215, 2.8, '#EFE5D1');
  ring(218.5, 3.0, '#190E0A');

  // Herringbone / warm bronze-abalone inlay band
  ring(228, 13, '#3E2318');
  for (let deg = 0; deg < 360; deg += 4) {
    const a = (deg * Math.PI) / 180;
    const x1 = cx + Math.cos(a) * 222;
    const y1 = cy + Math.sin(a) * 222;
    const x2 = cx + Math.cos(a + 0.03) * 234;
    const y2 = cy + Math.sin(a + 0.03) * 234;
    ctx.strokeStyle = deg % 8 === 0 ? '#D2A164' : '#658D86';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Outer purfling (black - ivory - black)
  ring(237.5, 3.0, '#190E0A');
  ring(241, 2.8, '#EFE5D1');
  ring(244.5, 3.5, '#190E0A');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMahoganyTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#532517';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * 256;
    ctx.strokeStyle = i % 2 === 0 ? '#3C180E' : '#6A3220';
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + Math.cos(i * 0.4) * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPearlTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(54, 48, 8, 64, 64, 64);
  grad.addColorStop(0, '#FFFDF7');
  grad.addColorStop(0.45, '#EAE2D2');
  grad.addColorStop(0.8, '#CFC5B4');
  grad.addColorStop(1, '#B8AE9E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBronzeWoundBump(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 32);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 32);
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#EAEAEA' : '#404040';
    ctx.fillRect(x, 0, 2, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 1);
  return tex;
}
