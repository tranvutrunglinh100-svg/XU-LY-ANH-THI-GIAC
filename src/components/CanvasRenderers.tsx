import React, { useEffect, useRef, useState } from 'react';
import { ObjectRegion } from '../utils/imageProcessing';

const REGION_PALETTE: Array<[number, number, number]> = [
  [37, 99, 235],   // Cobalt
  [8, 145, 178],   // Cyan
  [5, 150, 105],   // Emerald
  [217, 119, 6],   // Amber
  [124, 58, 237],  // Violet
  [225, 29, 72],   // Rose
  [13, 148, 136],  // Teal
  [234, 88, 12],   // Orange
];

export interface HoverPoint {
  x: number;
  y: number;
}

interface BaseCanvasProps {
  width: number;
  height: number;
  hoverPoint: HoverPoint | null;
  onHoverPoint: (pt: HoverPoint | null) => void;
  className?: string;
}

function getCanvasCoords(
  e: React.MouseEvent<HTMLCanvasElement>,
  width: number,
  height: number
): HoverPoint {
  const rect = e.currentTarget.getBoundingClientRect();
  const scaleX = width / Math.max(1, rect.width);
  const scaleY = height / Math.max(1, rect.height);
  const x = Math.max(0, Math.min(width - 1, Math.floor((e.clientX - rect.left) * scaleX)));
  const y = Math.max(0, Math.min(height - 1, Math.floor((e.clientY - rect.top) * scaleY)));
  return { x, y };
}

export const GrayscaleCanvas: React.FC<
  BaseCanvasProps & {
    data: Uint8Array;
    label: string;
  }
> = ({ data, width, height, hoverPoint, onHoverPoint, label, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(width, height);
    const buf = imgData.data;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      const idx = i * 4;
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    if (hoverPoint) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPoint.x + 0.5, 0);
      ctx.lineTo(hoverPoint.x + 0.5, height);
      ctx.moveTo(0, hoverPoint.y + 0.5);
      ctx.lineTo(width, hoverPoint.y + 0.5);
      ctx.stroke();
    }
  }, [data, width, height, hoverPoint]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-label={label}
      onMouseMove={(e) => onHoverPoint(getCanvasCoords(e, width, height))}
      onMouseLeave={() => onHoverPoint(null)}
      className={`w-full h-auto block cursor-crosshair bg-slate-950 rounded border border-slate-200 ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export const SplitCompareCanvas: React.FC<
  BaseCanvasProps & {
    beforeData: Uint8Array;
    afterData: Uint8Array;
    beforeLabel?: string;
    afterLabel?: string;
  }
> = ({
  beforeData,
  afterData,
  width,
  height,
  hoverPoint,
  onHoverPoint,
  beforeLabel = 'Ảnh gốc',
  afterLabel = 'Ảnh kết quả',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const splitX = Math.round(width * splitRatio);
    const imgData = ctx.createImageData(width, height);
    const buf = imgData.data;

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        const i = rowOffset + x;
        const v = x < splitX ? beforeData[i] : afterData[i];
        const idx = i * 4;
        buf[idx] = v;
        buf[idx + 1] = v;
        buf[idx + 2] = v;
        buf[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Draw crisp divider line
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(splitX - 1, 0, 2, height);

    if (hoverPoint) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPoint.x + 0.5, 0);
      ctx.lineTo(hoverPoint.x + 0.5, height);
      ctx.moveTo(0, hoverPoint.y + 0.5);
      ctx.lineTo(width, hoverPoint.y + 0.5);
      ctx.stroke();
    }
  }, [beforeData, afterData, width, height, splitRatio, hoverPoint]);

  const updateSplitFromMouse = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setSplitRatio(ratio);
  };

  return (
    <div className="space-y-2.5">
      <div
        className="relative select-none overflow-hidden rounded border border-slate-200 bg-slate-950"
        onMouseDown={(e) => {
          setDragging(true);
          updateSplitFromMouse(e);
        }}
        onMouseMove={(e) => {
          if (dragging) updateSplitFromMouse(e);
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          onMouseMove={(e) => onHoverPoint(getCanvasCoords(e, width, height))}
          onMouseLeave={() => onHoverPoint(null)}
          className="w-full h-auto block cursor-ew-resize"
          style={{ imageRendering: 'pixelated' }}
        />
        <div
          className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-1 text-xs font-medium bg-slate-900/80 text-white rounded"
          style={{ opacity: splitRatio > 0.16 ? 1 : 0 }}
        >
          {beforeLabel}
        </div>
        <div
          className="pointer-events-none absolute top-2.5 right-2.5 px-2 py-1 text-xs font-medium bg-blue-600/90 text-white rounded"
          style={{ opacity: splitRatio < 0.84 ? 1 : 0 }}
        >
          {afterLabel}
        </div>
        <div
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-10 rounded bg-blue-600 border-2 border-white shadow flex items-center justify-center text-white text-xs font-mono"
          style={{ left: `${splitRatio * 100}%` }}
        >
          ||
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 text-xs text-slate-600">
        <span>Kéo trực tiếp trên ảnh hoặc trượt thanh chia để đối chiếu điểm ảnh</span>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="range"
            min={5}
            max={95}
            value={Math.round(splitRatio * 100)}
            onChange={(e) => setSplitRatio(Number(e.target.value) / 100)}
            className="lab-slider w-32"
            aria-label="Vị trí đường chia so sánh"
          />
          <span className="font-mono tabular-nums w-10 text-right">
            {Math.round(splitRatio * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
};

export const DifferenceMapCanvas: React.FC<
  BaseCanvasProps & {
    beforeMask: Uint8Array;
    afterMask: Uint8Array;
  }
> = ({ beforeMask, afterMask, width, height, hoverPoint, onHoverPoint }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(width, height);
    const buf = imgData.data;

    for (let i = 0; i < beforeMask.length; i++) {
      const b = beforeMask[i] > 0;
      const a = afterMask[i] > 0;
      const idx = i * 4;

      if (b && a) {
        // Preserved foreground: crisp slate light
        buf[idx] = 226;
        buf[idx + 1] = 232;
        buf[idx + 2] = 240;
      } else if (b && !a) {
        // Removed foreground (noise eliminated / erosion): Coral Red
        buf[idx] = 239;
        buf[idx + 1] = 68;
        buf[idx + 2] = 68;
      } else if (!b && a) {
        // Added foreground (holes filled / dilation): Emerald Green
        buf[idx] = 16;
        buf[idx + 1] = 185;
        buf[idx + 2] = 129;
      } else {
        // Preserved background: Deep slate
        buf[idx] = 15;
        buf[idx + 1] = 23;
        buf[idx + 2] = 42;
      }
      buf[idx + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);

    if (hoverPoint) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPoint.x + 0.5, 0);
      ctx.lineTo(hoverPoint.x + 0.5, height);
      ctx.moveTo(0, hoverPoint.y + 0.5);
      ctx.lineTo(width, hoverPoint.y + 0.5);
      ctx.stroke();
    }
  }, [beforeMask, afterMask, width, height, hoverPoint]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-label="Bản đồ sai khác pixel trước và sau xử lý"
      onMouseMove={(e) => onHoverPoint(getCanvasCoords(e, width, height))}
      onMouseLeave={() => onHoverPoint(null)}
      className="w-full h-auto block cursor-crosshair bg-slate-950 rounded border border-slate-200"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export const RegionLabelCanvas: React.FC<
  BaseCanvasProps & {
    labelMap: Int32Array;
    regions: ObjectRegion[];
    showBoxes: boolean;
    title: string;
  }
> = ({ labelMap, regions, width, height, showBoxes, hoverPoint, onHoverPoint, title }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const regionById = new Map(regions.map((r) => [r.id, r]));
    const imgData = ctx.createImageData(width, height);
    const buf = imgData.data;

    for (let i = 0; i < labelMap.length; i++) {
      const lbl = labelMap[i];
      const idx = i * 4;
      if (lbl === 0) {
        buf[idx] = 15;
        buf[idx + 1] = 23;
        buf[idx + 2] = 42;
      } else {
        const reg = regionById.get(lbl);
        if (reg?.isSmallNoise) {
          // Small noise specks colored soft amber-rose so user sees them distinctly
          buf[idx] = 244;
          buf[idx + 1] = 63;
          buf[idx + 2] = 94;
        } else {
          const [r, g, b] = REGION_PALETTE[(lbl - 1) % REGION_PALETTE.length];
          buf[idx] = r;
          buf[idx + 1] = g;
          buf[idx + 2] = b;
        }
      }
      buf[idx + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);

    if (showBoxes) {
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textBaseline = 'top';
      for (const reg of regions) {
        if (reg.isSmallNoise) continue;
        const { minX, minY, width: bw, height: bh } = reg.bbox;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(minX + 0.5, minY + 0.5, Math.max(1, bw - 1), Math.max(1, bh - 1));

        const tag = `#${reg.id}`;
        const textW = ctx.measureText(tag).width + 6;
        const tx = Math.min(width - textW - 1, Math.max(1, minX));
        const ty = minY >= 14 ? minY - 13 : minY + 2;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(tx, ty, textW, 12);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tag, tx + 3, ty + 1);
      }
    }

    if (hoverPoint) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPoint.x + 0.5, 0);
      ctx.lineTo(hoverPoint.x + 0.5, height);
      ctx.moveTo(0, hoverPoint.y + 0.5);
      ctx.lineTo(width, hoverPoint.y + 0.5);
      ctx.stroke();
    }
  }, [labelMap, regions, width, height, showBoxes, hoverPoint]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-label={title}
      onMouseMove={(e) => onHoverPoint(getCanvasCoords(e, width, height))}
      onMouseLeave={() => onHoverPoint(null)}
      className="w-full h-auto block cursor-crosshair bg-slate-950 rounded border border-slate-200"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export const NeighborhoodInspector: React.FC<{
  hoverPoint: HoverPoint | null;
  width: number;
  height: number;
  original: Uint8Array;
  intermediate: Uint8Array;
  final: Uint8Array;
}> = ({ hoverPoint, width, height, original, intermediate, final }) => {
  if (!hoverPoint) {
    return (
      <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 flex items-center justify-between">
        <span>Di chuột lên bất kỳ ảnh nào để soi giá trị cường độ điểm ảnh và ma trận lân cận 3×3 tại tọa độ (x, y).</span>
        <span className="font-mono tabular-nums text-slate-400">(--, --)</span>
      </div>
    );
  }

  const { x, y } = hoverPoint;
  const idx = y * width + x;
  const origVal = original[idx];
  const midVal = intermediate[idx];
  const finVal = final[idx];

  const patch: Array<Array<{ val: number; isCenter: boolean }>> = [];
  let localMin = 255;
  let localMax = 0;

  for (let dy = -1; dy <= 1; dy++) {
    const row: Array<{ val: number; isCenter: boolean }> = [];
    for (let dx = -1; dx <= 1; dx++) {
      const cx = Math.max(0, Math.min(width - 1, x + dx));
      const cy = Math.max(0, Math.min(height - 1, y + dy));
      const val = original[cy * width + cx];
      if (val < localMin) localMin = val;
      if (val > localMax) localMax = val;
      row.push({ val, isCenter: dx === 0 && dy === 0 });
    }
    patch.push(row);
  }

  return (
    <div className="px-4 py-3 bg-white border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-4 text-xs">
      <div className="flex flex-wrap items-center gap-5">
        <div>
          <span className="text-slate-500 block">Tọa độ (x, y)</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            ({x}, {y})
          </span>
        </div>
        <div className="h-7 w-px bg-slate-200 hidden sm:block" />
        <div>
          <span className="text-slate-500 block">Ảnh gốc</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">{origVal}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Sau lọc Max/Min</span>
          <span className="font-mono font-semibold tabular-nums text-cyan-700">{midVal}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Kết quả cuối</span>
          <span className="font-mono font-semibold tabular-nums text-blue-700">{finVal}</span>
        </div>
        <div className="h-7 w-px bg-slate-200 hidden sm:block" />
        <div>
          <span className="text-slate-500 block">Cực trị cửa sổ 3×3 gốc</span>
          <span className="font-mono tabular-nums text-slate-700">
            Min = <strong className="text-slate-900">{localMin}</strong> · Max ={' '}
            <strong className="text-slate-900">{localMax}</strong>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-slate-500 whitespace-nowrap">Lân cận 3×3 (Gốc):</span>
        <div className="grid grid-cols-3 gap-0.5 bg-slate-200 p-0.5 rounded">
          {patch.flatMap((row, rIdx) =>
            row.map((cell, cIdx) => (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`w-8 h-6 flex items-center justify-center font-mono text-[11px] tabular-nums rounded-[2px] ${
                  cell.isCenter
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-white text-slate-800'
                }`}
              >
                {cell.val}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
