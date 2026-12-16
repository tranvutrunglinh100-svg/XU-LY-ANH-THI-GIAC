export type SpecimenId = 'industrial_parts' | 'microscopy_cells' | 'pcb_traces' | 'custom_upload';

export interface SpecimenData {
  id: SpecimenId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  cleanGray: Uint8Array | null;
  noisyGray: Uint8Array;
  recommendedPreset: {
    rankFilter: 'none' | 'min' | 'max' | 'min-max' | 'max-min';
    morphOp: 'none' | 'erosion' | 'dilation' | 'opening' | 'closing' | 'open-close' | 'close-open';
    kernelSize: number;
    kernelShape: 'square' | 'cross' | 'disk';
    iterations: number;
  };
}

export const SPECIMEN_META: Array<{
  id: Exclude<SpecimenId, 'custom_upload'>;
  name: string;
  subtitle: string;
}> = [
  {
    id: 'industrial_parts',
    name: 'Chi tiết cơ khí & Khuyết tật',
    subtitle: 'Vật thể hình học có nhiễu muối/tiêu và lỗ rỗ bên trong',
  },
  {
    id: 'microscopy_cells',
    name: 'Mẫu tế bào & Hạt vi sinh',
    subtitle: 'Các cụm tế bào gần nhau kèm nhiễu hạt nền và không bào rỗng',
  },
  {
    id: 'pcb_traces',
    name: 'Đường mạch in PCB',
    subtitle: 'Mạch dẫn mảnh có khe đứt gãy hẹp và điểm nhiễu kim loại',
  },
];

// Deterministic PRNG (Mulberry32) so noise stays reproducible per slider setting
function createRng(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasToGray(canvas: HTMLCanvasElement): Uint8Array {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const idx = i * 4;
    gray[i] = Math.round(0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2]);
  }
  return gray;
}

export function generateSpecimen(
  id: Exclude<SpecimenId, 'custom_upload'>,
  saltRatio: number,
  pepperRatio: number,
  addSmallHoles: boolean
): SpecimenData {
  const width = 360;
  const height = 240;

  const cleanCanvas = document.createElement('canvas');
  cleanCanvas.width = width;
  cleanCanvas.height = height;
  const ctx = cleanCanvas.getContext('2d')!;

  // Dark calibrated background
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, 0, width, height);

  if (id === 'industrial_parts') {
    // Clean geometric parts
    ctx.fillStyle = '#f1f5f9';
    // Gear-like disk on left
    const cx1 = 92;
    const cy1 = 120;
    ctx.beginPath();
    ctx.arc(cx1, cy1, 46, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.save();
      ctx.translate(cx1 + Math.cos(ang) * 48, cy1 + Math.sin(ang) * 48);
      ctx.rotate(ang);
      ctx.fillRect(-7, -8, 14, 16);
      ctx.restore();
    }

    // Precision rectangular block in center
    ctx.fillRect(168, 48, 86, 66);

    // Lower bridge bar
    ctx.fillRect(168, 142, 146, 44);

    // Right circular boss
    ctx.beginPath();
    ctx.arc(298, 82, 30, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'microscopy_cells') {
    // Organic cellular colonies with slight grayscale variation
    const drawCell = (x: number, y: number, rx: number, ry: number, rot: number, tone: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawCell(78, 72, 34, 24, 0.4, '#e2e8f0');
    drawCell(138, 92, 26, 22, -0.3, '#cbd5e1');
    drawCell(245, 72, 38, 28, 0.2, '#f8fafc');
    drawCell(98, 174, 42, 28, -0.15, '#f1f5f9');
    drawCell(208, 166, 32, 30, 0.6, '#e2e8f0');
    drawCell(294, 170, 26, 20, -0.5, '#cbd5e1');
  } else {
    // PCB Traces
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(36, 46, 28, 28);
    ctx.fillRect(36, 162, 28, 28);
    ctx.fillRect(296, 46, 28, 28);
    ctx.fillRect(296, 162, 28, 28);

    ctx.fillRect(64, 56, 232, 8);
    ctx.fillRect(64, 172, 232, 8);
    ctx.fillRect(142, 64, 8, 108);
    ctx.fillRect(212, 64, 8, 108);
    ctx.beginPath();
    ctx.arc(146, 118, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(216, 118, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  const cleanGray = canvasToGray(cleanCanvas);

  // Create defective/noisy version
  const defectCanvas = document.createElement('canvas');
  defectCanvas.width = width;
  defectCanvas.height = height;
  const dCtx = defectCanvas.getContext('2d')!;
  dCtx.drawImage(cleanCanvas, 0, 0);

  if (addSmallHoles) {
    dCtx.fillStyle = '#0c1018';
    if (id === 'industrial_parts') {
      // Small interior pores + hairline notch
      const holes = [
        [82, 112, 2.2],
        [104, 128, 2.5],
        [94, 102, 1.8],
        [192, 74, 2.4],
        [226, 92, 2.0],
        [208, 62, 1.8],
        [198, 164, 2.4],
        [262, 162, 2.2],
        [296, 80, 2.3],
      ];
      for (const [hx, hy, hr] of holes) {
        dCtx.beginPath();
        dCtx.arc(hx, hy, hr, 0, Math.PI * 2);
        dCtx.fill();
      }
      // Small hairline crack in lower bar
      dCtx.fillRect(232, 142, 3, 44);
    } else if (id === 'microscopy_cells') {
      const vacuoles = [
        [74, 70, 2.3],
        [86, 78, 1.9],
        [136, 90, 2.0],
        [242, 70, 2.5],
        [258, 76, 2.0],
        [94, 170, 2.4],
        [110, 180, 2.0],
        [208, 164, 2.4],
        [292, 168, 2.0],
      ];
      for (const [hx, hy, hr] of vacuoles) {
        dCtx.beginPath();
        dCtx.arc(hx, hy, hr, 0, Math.PI * 2);
        dCtx.fill();
      }
    } else {
      // Hairline trace breaks (2-3px wide) that Closing can reconnect
      dCtx.fillRect(108, 55, 3, 10);
      dCtx.fillRect(178, 171, 3, 10);
      dCtx.fillRect(141, 90, 10, 3);
      dCtx.fillRect(211, 145, 10, 3);
      dCtx.beginPath();
      dCtx.arc(49, 60, 2.2, 0, Math.PI * 2);
      dCtx.fill();
    }
  }

  const noisyGray = canvasToGray(defectCanvas);
  const rng = createRng(id === 'industrial_parts' ? 101 : id === 'microscopy_cells' ? 202 : 303);

  // Inject salt & pepper speckles (1x1 and occasional 2x2 clusters to challenge 3x3 vs 5x5)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const r = rng();
      if (r < saltRatio) {
        noisyGray[idx] = 255;
        if (rng() < 0.25) noisyGray[idx + 1] = 255;
      } else if (r < saltRatio + pepperRatio) {
        noisyGray[idx] = 10;
        if (rng() < 0.25) noisyGray[idx + width] = 10;
      }
    }
  }

  const meta = SPECIMEN_META.find((m) => m.id === id)!;

  return {
    id,
    name: meta.name,
    subtitle: meta.subtitle,
    width,
    height,
    cleanGray,
    noisyGray,
    recommendedPreset:
      id === 'pcb_traces'
        ? {
            rankFilter: 'none',
            morphOp: 'close-open',
            kernelSize: 5,
            kernelShape: 'square',
            iterations: 1,
          }
        : {
            rankFilter: 'min',
            morphOp: 'closing',
            kernelSize: 3,
            kernelShape: 'disk',
            iterations: 1,
          },
  };
}

export async function loadCustomImageFile(file: File): Promise<{
  width: number;
  height: number;
  gray: Uint8Array;
  name: string;
}> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp ảnh này.'));
      el.src = url;
    });

    const maxW = 400;
    const maxH = 300;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const width = Math.max(64, Math.round(img.width * scale));
    const height = Math.max(64, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);

    return {
      width,
      height,
      gray: canvasToGray(canvas),
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
