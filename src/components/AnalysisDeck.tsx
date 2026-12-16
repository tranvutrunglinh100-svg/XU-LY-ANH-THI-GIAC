import React, { useMemo, useState } from 'react';
import { AnalysisSummary, MatchedRegionRow } from '../utils/imageProcessing';

interface AnalysisDeckProps {
  analysis: AnalysisSummary;
  width: number;
  height: number;
}

const STATUS_LABELS: Record<
  MatchedRegionRow['status'],
  { label: string; symbol: string; toneClass: string }
> = {
  preserved: {
    label: 'Giữ nguyên cấu trúc',
    symbol: '●',
    toneClass: 'text-emerald-700',
  },
  merged: {
    label: 'Hợp nhất / Nối khe',
    symbol: '◆',
    toneClass: 'text-blue-700',
  },
  split: {
    label: 'Tách vùng đối tượng',
    symbol: '◇',
    toneClass: 'text-amber-700',
  },
  removed: {
    label: 'Nhiễu đã loại bỏ',
    symbol: '✕',
    toneClass: 'text-rose-700',
  },
  emerged: {
    label: 'Vùng mới xuất hiện',
    symbol: '+',
    toneClass: 'text-cyan-700',
  },
};

export const AnalysisDeck: React.FC<AnalysisDeckProps> = ({ analysis, width, height }) => {
  const [showNoiseRows, setShowNoiseRows] = useState(false);

  const totalPixels = width * height;
  const beforeMainCount = analysis.beforeRegions.length - analysis.beforeSmallNoiseCount;
  const afterMainCount = analysis.afterRegions.length - analysis.afterSmallNoiseCount;
  const areaDiff = analysis.afterTotalArea - analysis.beforeTotalArea;
  const areaDiffPct =
    analysis.beforeTotalArea > 0 ? (areaDiff / analysis.beforeTotalArea) * 100 : 0;
  const holesDiff = analysis.afterTotalHoles - analysis.beforeTotalHoles;

  const visibleRows = useMemo(() => {
    if (showNoiseRows) return analysis.matchedRows.slice(0, 60);
    return analysis.matchedRows.filter(
      (r) => !(r.status === 'removed' && r.beforeArea <= 24)
    );
  }, [analysis.matchedRows, showNoiseRows]);

  const hiddenNoiseRowCount = analysis.matchedRows.length - visibleRows.length;

  // Histogram normalization for SVG
  const maxHistBin = useMemo(() => {
    const all = [...analysis.beforeHistogram, ...analysis.afterHistogram];
    return Math.max(1, ...all);
  }, [analysis.beforeHistogram, analysis.afterHistogram]);

  return (
    <section id="analysis" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Phân tích định lượng &amp; Biến đổi vùng đối tượng
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Đo lường sự thay đổi số lượng đối tượng, diện tích tiền cảnh, lỗ khuyết nội tại và chỉ số khôi phục.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          Khung hình: {width} × {height} px ({totalPixels.toLocaleString('vi-VN')} điểm ảnh)
        </div>
      </div>

      {/* 4-Column Quantitative KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Tổng vùng liên thông (Trước → Sau)
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {analysis.beforeRegions.length} → {analysis.afterRegions.length}
            </span>
            <span className="text-xs font-mono text-slate-400">vùng</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            Đối tượng chính: <strong className="font-mono">{beforeMainCount} → {afterMainCount}</strong>
            {' · '}
            Nhiễu nhỏ (≤24px):{' '}
            <strong className="font-mono">
              {analysis.beforeSmallNoiseCount} → {analysis.afterSmallNoiseCount}
            </strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Tổng diện tích đối tượng (Foreground)
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {analysis.afterTotalArea.toLocaleString('vi-VN')}
            </span>
            <span className="text-xs font-mono text-slate-400">px</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
            Biến thiên: {areaDiff >= 0 ? '+' : ''}
            {areaDiff.toLocaleString('vi-VN')} px ({areaDiffPct >= 0 ? '+' : ''}
            {areaDiffPct.toFixed(2)}%)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Số lỗ khuyết bên trong đối tượng
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {analysis.beforeTotalHoles} → {analysis.afterTotalHoles}
            </span>
            <span className="text-xs font-mono text-slate-400">lỗ</span>
          </div>
          <div className="mt-2 text-xs font-mono tabular-nums">
            {holesDiff < 0 ? (
              <span className="text-emerald-700">
                ● Đã lấp {Math.abs(holesDiff)} vùng khuyết
              </span>
            ) : holesDiff > 0 ? (
              <span className="text-amber-700">
                ▲ Phát sinh +{holesDiff} lỗ hổng
              </span>
            ) : (
              <span className="text-slate-500">● Không đổi số lượng lỗ</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            {analysis.iouVsClean !== null
              ? 'Độ khớp chuẩn IoU & PSNR'
              : 'Mức độ biến đổi điểm ảnh'}
          </div>
          {analysis.iouVsClean !== null && analysis.beforeIouVsClean !== null ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tabular-nums text-blue-700">
                  {analysis.iouVsClean.toFixed(2)}%
                </span>
                <span className="text-xs font-mono text-slate-400">IoU</span>
              </div>
              <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
                Trước: {analysis.beforeIouVsClean.toFixed(1)}% · PSNR:{' '}
                {analysis.psnrVsClean?.toFixed(1)} dB
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                  {analysis.changedPercent.toFixed(2)}%
                </span>
                <span className="text-xs font-mono text-slate-400">thay đổi</span>
              </div>
              <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
                Xóa {analysis.removedPixels} px · Bù {analysis.addedPixels} px
              </div>
            </>
          )}
        </div>
      </div>

      {/* Histogram + Top Object Areas Chart Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Phân bố cường độ xám (32 dải mức xám)
            </h3>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-0.5 bg-slate-400" /> Ảnh gốc
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-0.5 bg-blue-600" /> Sau xử lý
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 320 110"
            className="w-full h-36 bg-slate-50 rounded border border-slate-100"
            role="img"
            aria-label="Biểu đồ phân bố mức xám trước và sau xử lý"
          >
            {/* Subtle horizontal grid */}
            <line x1="8" y1="25" x2="312" y2="25" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="8" y1="55" x2="312" y2="55" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="8" y1="85" x2="312" y2="85" stroke="#cbd5e1" strokeWidth="1" />

            {/* Before polyline */}
            <polyline
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.75"
              strokeDasharray="3 2"
              points={analysis.beforeHistogram
                .map((val, i) => {
                  const x = 10 + (i / 31) * 300;
                  const y = 85 - (Math.log1p(val) / Math.log1p(maxHistBin)) * 70;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />

            {/* After polyline */}
            <polyline
              fill="none"
              stroke="#2563eb"
              strokeWidth="2"
              points={analysis.afterHistogram
                .map((val, i) => {
                  const x = 10 + (i / 31) * 300;
                  const y = 85 - (Math.log1p(val) / Math.log1p(maxHistBin)) * 70;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />

            <text x="10" y="102" fontSize="8" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
              0 (Đen)
            </text>
            <text x="148" y="102" fontSize="8" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
              128
            </text>
            <text x="275" y="102" fontSize="8" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
              255 (Trắng)
            </text>
          </svg>
          <p className="text-xs text-slate-500">
            Thang logarit giúp quan sát rõ sự triệt tiêu các điểm nhiễu ở hai đầu phổ (0 và 255).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Cân bằng điểm ảnh thay đổi theo loại tác động
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {analysis.unchangedFgPixels.toLocaleString('vi-VN')} px giữ nguyên
            </span>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">
                  ✕ Điểm ảnh bị loại bỏ (Khử nhiễu muối / Co rìa)
                </span>
                <span className="font-mono tabular-nums text-rose-700">
                  -{analysis.removedPixels.toLocaleString('vi-VN')} px (
                  {((analysis.removedPixels / totalPixels) * 100).toFixed(2)}%)
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded overflow-hidden">
                <div
                  className="h-full bg-rose-500 rounded"
                  style={{
                    width: `${Math.min(
                      100,
                      (analysis.removedPixels / Math.max(1, analysis.beforeTotalArea)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">
                  + Điểm ảnh được bù đắp (Lấp lỗ khuyết / Giãn rìa)
                </span>
                <span className="font-mono tabular-nums text-emerald-700">
                  +{analysis.addedPixels.toLocaleString('vi-VN')} px (
                  {((analysis.addedPixels / totalPixels) * 100).toFixed(2)}%)
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded"
                  style={{
                    width: `${Math.min(
                      100,
                      (analysis.addedPixels / Math.max(1, analysis.afterTotalArea)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">
                  ● Diện tích đối tượng bảo toàn
                </span>
                <span className="font-mono tabular-nums text-blue-700">
                  {analysis.unchangedFgPixels.toLocaleString('vi-VN')} px (
                  {(
                    (analysis.unchangedFgPixels / Math.max(1, analysis.beforeTotalArea)) *
                    100
                  ).toFixed(1)}
                  % vùng gốc)
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded"
                  style={{
                    width: `${Math.min(
                      100,
                      (analysis.unchangedFgPixels / Math.max(1, analysis.beforeTotalArea)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Object Region Delta Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Bảng so sánh sự thay đổi từng vùng đối tượng
            </h3>
            <p className="text-xs text-slate-500">
              Đối chiếu vùng liên thông 8-lân cận trước và sau khi qua bộ lọc Max/Min &amp; Hình thái.
            </p>
          </div>
          {hiddenNoiseRowCount > 0 || showNoiseRows ? (
            <button
              type="button"
              onClick={() => setShowNoiseRows((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {showNoiseRows
                ? 'Ẩn các hạt nhiễu đã lọc (≤24 px)'
                : `Hiện thêm ${hiddenNoiseRowCount} hạt nhiễu đã lọc`}
            </button>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Mã vùng (Trước → Sau)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Trạng thái biến đổi</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Diện tích gốc</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Diện tích sau</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Chênh lệch</th>
                <th className="py-2.5 px-4 text-center whitespace-nowrap">Lỗ khuyết (Trước → Sau)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Độ tròn</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Tâm (cx, cy)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                    Không phát hiện vùng đối tượng nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const st = STATUS_LABELS[row.status];
                  return (
                    <tr key={row.key} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {row.beforeId ? `#${row.beforeId}` : '—'} →{' '}
                        {row.afterId ? `#${row.afterId}` : '—'}
                      </td>
                      <td className={`py-2.5 px-4 font-medium whitespace-nowrap ${st.toneClass}`}>
                        <span aria-hidden="true" className="mr-1.5">
                          {st.symbol}
                        </span>
                        {st.label}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.beforeArea.toLocaleString('vi-VN')} px
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 font-medium">
                        {row.afterArea.toLocaleString('vi-VN')} px
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          row.areaDelta > 0
                            ? 'text-emerald-700'
                            : row.areaDelta < 0
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {row.areaDelta > 0 ? '+' : ''}
                        {row.areaDelta} px ({row.areaDeltaPct > 0 ? '+' : ''}
                        {row.areaDeltaPct.toFixed(1)}%)
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono tabular-nums text-slate-700">
                        {row.beforeHoles} → {row.afterHoles}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.afterId ? row.afterCircularity.toFixed(2) : row.beforeCircularity.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        ({row.centroid.x.toFixed(0)}, {row.centroid.y.toFixed(0)})
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
