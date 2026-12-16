import React from 'react';
import { KernelMask } from '../utils/imageProcessing';

interface KernelPreviewProps {
  kernel: KernelMask;
  title: string;
}

export const KernelPreview: React.FC<KernelPreviewProps> = ({ kernel, title }) => {
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      <div className="text-xs text-slate-600">
        <div className="font-medium text-slate-700">{title}</div>
        <div className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
          {kernel.size}×{kernel.size} · {kernel.offsets.length} phần tử hoạt động
        </div>
      </div>
      <div
        className="grid gap-0.5 p-1 bg-slate-100 border border-slate-200 rounded shrink-0"
        style={{
          gridTemplateColumns: `repeat(${kernel.size}, minmax(0, 1fr))`,
        }}
        aria-label={`Ma trận phần tử cấu trúc ${kernel.size}×${kernel.size}`}
      >
        {kernel.matrix.flatMap((row, rIdx) =>
          row.map((cell, cIdx) => {
            const isCenter =
              rIdx === Math.floor(kernel.size / 2) && cIdx === Math.floor(kernel.size / 2);
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`w-2.5 h-2.5 rounded-[1px] ${
                  cell === 1
                    ? isCenter
                      ? 'bg-blue-700'
                      : 'bg-blue-500/80'
                    : 'bg-white'
                }`}
              />
            );
          })
        )}
      </div>
    </div>
  );
};
