import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  analyzeProcessingResults,
  applyMorphology,
  applyRankFilter,
  applyThreshold,
  computeOtsuThreshold,
  DomainMode,
  generateKernel,
  KernelShape,
  MorphOperation,
  RankFilterMode,
} from './utils/imageProcessing';
import {
  generateSpecimen,
  loadCustomImageFile,
  SPECIMEN_META,
  SpecimenId,
} from './utils/specimens';
import {
  DifferenceMapCanvas,
  GrayscaleCanvas,
  HoverPoint,
  NeighborhoodInspector,
  RegionLabelCanvas,
  SplitCompareCanvas,
} from './components/CanvasRenderers';
import { AnalysisDeck } from './components/AnalysisDeck';
import { KernelPreview } from './components/KernelPreview';
import { TheorySection } from './components/TheorySection';
import { CodeExportModal } from './components/CodeExportModal';

type ViewMode = 'stages' | 'split' | 'diff' | 'regions';

const RANK_OPTIONS: Array<{ value: RankFilterMode; label: string; hint: string }> = [
  { value: 'none', label: 'Không dùng (Bỏ qua)', hint: 'Giữ nguyên ảnh đầu vào' },
  { value: 'min', label: 'Bộ lọc Min', hint: 'Xóa điểm sáng cô lập (nhiễu muối)' },
  { value: 'max', label: 'Bộ lọc Max', hint: 'Xóa điểm tối cô lập (nhiễu tiêu)' },
  { value: 'min-max', label: 'Min → Max', hint: 'Lọc Min rồi Max (Mở xám)' },
  { value: 'max-min', label: 'Max → Min', hint: 'Lọc Max rồi Min (Đóng xám)' },
];

const MORPH_OPTIONS: Array<{ value: MorphOperation; label: string; hint: string }> = [
  { value: 'none', label: 'Không áp dụng', hint: 'Chỉ xem kết quả từ lọc Max/Min' },
  { value: 'erosion', label: 'Phép Co (Erosion)', hint: 'Thu hẹp biên sáng, xóa gai nhỏ' },
  { value: 'dilation', label: 'Phép Giãn (Dilation)', hint: 'Mở rộng biên, nối đứt gãy' },
  { value: 'opening', label: 'Phép Mở (Opening)', hint: 'Co → Giãn: lọc nhiễu dương ngoài' },
  { value: 'closing', label: 'Phép Đóng (Closing)', hint: 'Giãn → Co: lấp lỗ khuyết trong' },
  { value: 'open-close', label: 'Mở → Đóng', hint: 'Xóa nhiễu ngoài trước, lấp lỗ trong sau' },
  { value: 'close-open', label: 'Đóng → Mở', hint: 'Lấp lỗ khuyết trước, làm sạch nền sau' },
];

const SHAPE_OPTIONS: Array<{ value: KernelShape; label: string }> = [
  { value: 'square', label: 'Vuông' },
  { value: 'cross', label: 'Chữ thập' },
  { value: 'disk', label: 'Đĩa tròn' },
];

export default function App() {
  // Specimen & Noise State
  const [specimenId, setSpecimenId] = useState<SpecimenId>('industrial_parts');
  const [saltPct, setSaltPct] = useState<number>(2.5);
  const [pepperPct, setPepperPct] = useState<number>(2.0);
  const [addHoles, setAddHoles] = useState<boolean>(true);
  const [customImage, setCustomImage] = useState<{
    width: number;
    height: number;
    gray: Uint8Array;
    name: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stage 1: Max/Min Rank Filter State
  const [rankMode, setRankMode] = useState<RankFilterMode>('min');
  const [rankSize, setRankSize] = useState<number>(3);
  const [rankShape, setRankShape] = useState<KernelShape>('square');

  // Stage 2: Morphological Operation State
  const [domainMode, setDomainMode] = useState<DomainMode>('binary');
  const [useOtsu, setUseOtsu] = useState<boolean>(true);
  const [manualThreshold, setManualThreshold] = useState<number>(128);
  const [morphOp, setMorphOp] = useState<MorphOperation>('closing');
  const [morphSize, setMorphSize] = useState<number>(5);
  const [morphShape, setMorphShape] = useState<KernelShape>('disk');
  const [morphIterations, setMorphIterations] = useState<number>(1);

  // Viewport Inspection State
  const [viewMode, setViewMode] = useState<ViewMode>('stages');
  const [showCleanRef, setShowCleanRef] = useState<boolean>(false);
  const [showRegionBoxes, setShowRegionBoxes] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<HoverPoint | null>(null);
  const [showCodeModal, setShowCodeModal] = useState<boolean>(false);

  // 1. Source Specimen Generation
  const sourceData = useMemo(() => {
    if (specimenId === 'custom_upload' && customImage) {
      return {
        id: 'custom_upload' as SpecimenId,
        name: customImage.name,
        subtitle: 'Ảnh tải lên từ thiết bị (tự động chuyển mức xám)',
        width: customImage.width,
        height: customImage.height,
        cleanGray: null,
        noisyGray: customImage.gray,
      };
    }
    const safeId = specimenId === 'custom_upload' ? 'industrial_parts' : specimenId;
    return generateSpecimen(safeId, saltPct / 100, pepperPct / 100, addHoles);
  }, [specimenId, customImage, saltPct, pepperPct, addHoles]);

  // 2. Kernels
  const rankKernel = useMemo(() => generateKernel(rankSize, rankShape), [rankSize, rankShape]);
  const morphKernel = useMemo(() => generateKernel(morphSize, morphShape), [morphSize, morphShape]);

  // 3. Threshold calculation (Otsu or manual)
  const otsuThreshold = useMemo(
    () => computeOtsuThreshold(sourceData.noisyGray),
    [sourceData.noisyGray]
  );
  const activeThreshold = useOtsu ? otsuThreshold : manualThreshold;

  // 4. Image Processing Pipeline Execution
  const pipeline = useMemo(() => {
    const { width, height, noisyGray, cleanGray } = sourceData;

    // Stage 1: Max/Min Rank Filter on grayscale input
    const afterRankGray = applyRankFilter(noisyGray, width, height, rankMode, rankKernel);

    // Stage 2: Morphology on binary (thresholded) or grayscale domain
    const stage2Input =
      domainMode === 'binary' ? applyThreshold(afterRankGray, activeThreshold) : afterRankGray;
    const finalOutput = applyMorphology(
      stage2Input,
      width,
      height,
      morphOp,
      morphKernel,
      morphIterations
    );

    // Binary masks for Connected Component Region Analysis & Difference Map
    const beforeMask = applyThreshold(noisyGray, activeThreshold);
    const afterMask =
      domainMode === 'binary' ? finalOutput : applyThreshold(finalOutput, activeThreshold);

    const analysis = analyzeProcessingResults(
      noisyGray,
      finalOutput,
      beforeMask,
      afterMask,
      width,
      height,
      cleanGray
    );

    return {
      afterRankGray,
      finalOutput,
      beforeMask,
      afterMask,
      analysis,
    };
  }, [
    sourceData,
    rankMode,
    rankKernel,
    domainMode,
    activeThreshold,
    morphOp,
    morphKernel,
    morphIterations,
  ]);

  // Cấu hình xuất code Python (memo để không sinh lại code Python ở mỗi lần render)
  const exportConfig = useMemo(
    () => ({
      rankMode,
      rankSize,
      rankShape,
      domainMode,
      threshold: activeThreshold,
      useOtsu,
      morphOp,
      morphSize,
      morphShape,
      morphIterations,
      saltPct,
      pepperPct,
    }),
    [
      rankMode,
      rankSize,
      rankShape,
      domainMode,
      activeThreshold,
      useOtsu,
      morphOp,
      morphSize,
      morphShape,
      morphIterations,
      saltPct,
      pepperPct,
    ]
  );

  // Handlers
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const loaded = await loadCustomImageFile(file);
      setCustomImage(loaded);
      setSpecimenId('custom_upload');
      setShowCleanRef(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể tải tệp ảnh.');
    } finally {
      e.target.value = '';
    }
  };

  const applyPreset = (
    preset: 'salt_min_open' | 'pepper_max_close' | 'dual_clean' | 'raw_reset'
  ) => {
    if (preset === 'salt_min_open') {
      setRankMode('min');
      setRankSize(3);
      setRankShape('square');
      setDomainMode('binary');
      setUseOtsu(true);
      setMorphOp('opening');
      setMorphSize(3);
      setMorphShape('disk');
      setMorphIterations(1);
    } else if (preset === 'pepper_max_close') {
      setRankMode('max');
      setRankSize(3);
      setRankShape('square');
      setDomainMode('binary');
      setUseOtsu(true);
      setMorphOp('closing');
      setMorphSize(5);
      setMorphShape('disk');
      setMorphIterations(1);
    } else if (preset === 'dual_clean') {
      setRankMode('min');
      setRankSize(3);
      setRankShape('cross');
      setDomainMode('binary');
      setUseOtsu(true);
      setMorphOp('open-close');
      setMorphSize(5);
      setMorphShape('disk');
      setMorphIterations(1);
    } else {
      setRankMode('none');
      setMorphOp('none');
      setDomainMode('grayscale');
    }
  };

  const handleExportPng = () => {
    const { width, height, noisyGray } = sourceData;
    const { afterRankGray, finalOutput, beforeMask, afterMask } = pipeline;

    const pad = 16;
    const headerH = 26;
    const cellW = width;
    const cellH = height + headerH;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = cellW * 2 + pad * 3;
    outCanvas.height = cellH * 2 + pad * 3;
    const ctx = outCanvas.getContext('2d')!;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    const drawGrayTo = (buf: Uint8Array, ox: number, oy: number, title: string) => {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(title, ox, oy + 16);

      const img = ctx.createImageData(width, height);
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i];
        const idx = i * 4;
        img.data[idx] = v;
        img.data[idx + 1] = v;
        img.data[idx + 2] = v;
        img.data[idx + 3] = 255;
      }
      ctx.putImageData(img, ox, oy + headerH);
    };

    drawGrayTo(noisyGray, pad, pad, '1. Ảnh gốc (Có nhiễu / khuyết)');
    drawGrayTo(afterRankGray, pad * 2 + cellW, pad, '2. Sau bộ lọc Max / Min');
    drawGrayTo(finalOutput, pad, pad * 2 + cellH, '3. Kết quả sau Hình thái học');

    // Panel 4: Difference map
    const dx = pad * 2 + cellW;
    const dy = pad * 2 + cellH;
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('4. Bản đồ sai khác (Đỏ: Đã xóa | Xanh: Đã lấp)', dx, dy + 16);

    const diffImg = ctx.createImageData(width, height);
    for (let i = 0; i < beforeMask.length; i++) {
      const b = beforeMask[i] > 0;
      const a = afterMask[i] > 0;
      const idx = i * 4;
      if (b && a) {
        diffImg.data[idx] = 226;
        diffImg.data[idx + 1] = 232;
        diffImg.data[idx + 2] = 240;
      } else if (b && !a) {
        diffImg.data[idx] = 239;
        diffImg.data[idx + 1] = 68;
        diffImg.data[idx + 2] = 68;
      } else if (!b && a) {
        diffImg.data[idx] = 16;
        diffImg.data[idx + 1] = 185;
        diffImg.data[idx + 2] = 129;
      } else {
        diffImg.data[idx] = 15;
        diffImg.data[idx + 1] = 23;
        diffImg.data[idx + 2] = 42;
      }
      diffImg.data[idx + 3] = 255;
    }
    ctx.putImageData(diffImg, dx, dy + headerH);

    const link = document.createElement('a');
    link.download = `morpholab-${specimenId}.png`;
    link.href = outCanvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MorphoLab
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#controls"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Tham số lọc
            </a>
            <a
              href="#viewport"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              So sánh ảnh
            </a>
            <a
              href="#analysis"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Phân tích vùng
            </a>
            <a
              href="#theory"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Thuật toán
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Xuất ảnh PNG
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 space-y-8">
        {/* Compact Title & Quick Experiment Presets */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-slate-200 pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Bộ lọc Max, Min và Phép toán Hình thái học
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Thiết lập quy trình lọc phi tuyến kết hợp phép Mở và Đóng hình thái để triệt tiêu nhiễu muối tiêu, lấp vùng khuyết nhỏ và định lượng biến đổi vùng đối tượng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-slate-500 mr-1">Cấu hình nhanh:</span>
            <button
              type="button"
              onClick={() => applyPreset('salt_min_open')}
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Khử nhiễu muối (Min + Mở)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('pepper_max_close')}
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Lấp khuyết (Max + Đóng)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('dual_clean')}
              className="px-3 py-1.5 text-xs font-medium rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              Làm sạch kép (Mở → Đóng)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('raw_reset')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Đặt lại
            </button>
            <button
              type="button"
              onClick={() => setShowCodeModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-900 bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              Xuất file code bài
            </button>
          </div>
        </section>

        {/* Asymmetric Split Console: Left Parameters (360px) + Main Viewport (Flex-1) */}
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
          {/* Left Control & Parameter Column */}
          <aside
            id="controls"
            className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
          >
            {/* Block 1: Specimen & Noise Injection */}
            <div className="p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  1. Mẫu ảnh &amp; Tạo nhiễu
                </h2>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Tải ảnh lên
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {uploadError && (
                <div className="p-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-1.5">
                {SPECIMEN_META.map((item) => {
                  const active = specimenId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSpecimenId(item.id)}
                      className={`text-left px-3 py-2 rounded border transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</div>
                    </button>
                  );
                })}
                {customImage && (
                  <button
                    type="button"
                    onClick={() => setSpecimenId('custom_upload')}
                    className={`text-left px-3 py-2 rounded border transition-colors ${
                      specimenId === 'custom_upload'
                        ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">
                      Ảnh của bạn: {customImage.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {customImage.width} × {customImage.height} px
                    </div>
                  </button>
                )}
              </div>

              {specimenId !== 'custom_upload' && (
                <div className="pt-2 space-y-2.5 border-t border-slate-100">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="salt-slider" className="text-slate-600">
                        Nhiễu muối (Salt — điểm trắng)
                      </label>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {saltPct.toFixed(1)}%
                      </span>
                    </div>
                    <input
                      id="salt-slider"
                      type="range"
                      min={0}
                      max={8}
                      step={0.5}
                      value={saltPct}
                      onChange={(e) => setSaltPct(Number(e.target.value))}
                      className="lab-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="pepper-slider" className="text-slate-600">
                        Nhiễu tiêu (Pepper — điểm đen)
                      </label>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {pepperPct.toFixed(1)}%
                      </span>
                    </div>
                    <input
                      id="pepper-slider"
                      type="range"
                      min={0}
                      max={8}
                      step={0.5}
                      value={pepperPct}
                      onChange={(e) => setPepperPct(Number(e.target.value))}
                      className="lab-slider w-full"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer pt-0.5">
                    <span>Chèn lỗ khuyết &amp; vết nứt hẹp trên vật thể</span>
                    <input
                      type="checkbox"
                      checked={addHoles}
                      onChange={(e) => setAddHoles(e.target.checked)}
                      className="w-4 h-4 accent-blue-600 rounded"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Block 2: Stage 1 — Max / Min Rank Filter */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-cyan-600" aria-hidden="true" />
                  2. Bộ lọc Max / Min (Giai đoạn 1)
                </h2>
                <span className="text-[11px] font-mono text-slate-500">Mức xám</span>
              </div>

              <div className="space-y-1">
                <label htmlFor="rank-mode" className="sr-only">
                  Chế độ bộ lọc Max/Min
                </label>
                <select
                  id="rank-mode"
                  value={rankMode}
                  onChange={(e) => setRankMode(e.target.value as RankFilterMode)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-600"
                >
                  {RANK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {RANK_OPTIONS.find((o) => o.value === rankMode)?.hint}
                </p>
              </div>

              {rankMode !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Kích thước cửa sổ</span>
                      <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                        {[3, 5, 7].map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setRankSize(sz)}
                            className={`flex-1 py-1 text-xs font-mono tabular-nums rounded transition-colors ${
                              rankSize === sz
                                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {sz}×{sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Hình dạng mặt nạ</span>
                      <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                        {SHAPE_OPTIONS.map((sh) => (
                          <button
                            key={sh.value}
                            type="button"
                            onClick={() => setRankShape(sh.value)}
                            className={`flex-1 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${
                              rankShape === sh.value
                                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {sh.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <KernelPreview kernel={rankKernel} title="Mặt nạ bộ lọc cực trị" />
                </div>
              )}
            </div>

            {/* Block 3: Stage 2 — Morphological Operations */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  3. Phép toán Hình thái (Giai đoạn 2)
                </h2>
              </div>

              <div>
                <span className="block text-[11px] text-slate-500 mb-1">Miền xử lý hình thái</span>
                <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDomainMode('binary')}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      domainMode === 'binary'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Nhị phân (Ngưỡng)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDomainMode('grayscale')}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      domainMode === 'grayscale'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Ảnh xám trực tiếp
                  </button>
                </div>
              </div>

              <div className="space-y-2 p-2.5 bg-slate-50 border border-slate-200 rounded">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Ngưỡng tách đối tượng:{' '}
                    <span className="font-mono tabular-nums text-blue-700">{activeThreshold}</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useOtsu}
                      onChange={(e) => setUseOtsu(e.target.checked)}
                      className="w-3.5 h-3.5 accent-blue-600 rounded"
                    />
                    Tự động (Otsu)
                  </label>
                </div>
                {!useOtsu && (
                  <input
                    type="range"
                    min={10}
                    max={245}
                    value={manualThreshold}
                    onChange={(e) => setManualThreshold(Number(e.target.value))}
                    className="lab-slider w-full"
                    aria-label="Ngưỡng nhị phân thủ công"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="morph-op" className="block text-[11px] text-slate-500">
                  Phép toán hình thái kết hợp
                </label>
                <select
                  id="morph-op"
                  value={morphOp}
                  onChange={(e) => setMorphOp(e.target.value as MorphOperation)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-600"
                >
                  {MORPH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {MORPH_OPTIONS.find((o) => o.value === morphOp)?.hint}
                </p>
              </div>

              {morphOp !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <span className="block text-[11px] text-slate-500 mb-1">
                      Kích thước phần tử cấu trúc (B)
                    </span>
                    <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                      {[3, 5, 7, 9].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setMorphSize(sz)}
                          className={`flex-1 py-1 text-xs font-mono tabular-nums rounded transition-colors ${
                            morphSize === sz
                              ? 'bg-white text-slate-900 font-semibold shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Hình dạng B</span>
                      <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                        {SHAPE_OPTIONS.map((sh) => (
                          <button
                            key={sh.value}
                            type="button"
                            onClick={() => setMorphShape(sh.value)}
                            className={`flex-1 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${
                              morphShape === sh.value
                                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {sh.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Số lần lặp</span>
                      <div className="flex p-0.5 bg-slate-100 rounded border border-slate-200">
                        {[1, 2, 3].map((it) => (
                          <button
                            key={it}
                            type="button"
                            onClick={() => setMorphIterations(it)}
                            className={`flex-1 py-1 text-xs font-mono tabular-nums rounded transition-colors ${
                              morphIterations === it
                                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ×{it}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <KernelPreview kernel={morphKernel} title="Phần tử cấu trúc B" />
                </div>
              )}
            </div>
          </aside>

          {/* Main Comparison Viewport */}
          <section id="viewport" className="space-y-4 min-w-0">
            {/* Viewport Toolbar */}
            <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'stages', label: '3 bước xử lý' },
                    { id: 'split', label: 'Thanh kéo đối chiếu' },
                    { id: 'diff', label: 'Bản đồ sai khác' },
                    { id: 'regions', label: 'Vùng đối tượng' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      viewMode === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-600">
                {sourceData.cleanGray && viewMode === 'stages' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showCleanRef}
                      onChange={(e) => setShowCleanRef(e.target.checked)}
                      className="w-3.5 h-3.5 accent-blue-600 rounded"
                    />
                    Hiện ảnh sạch chuẩn (Ground Truth)
                  </label>
                )}
                {viewMode === 'regions' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showRegionBoxes}
                      onChange={(e) => setShowRegionBoxes(e.target.checked)}
                      className="w-3.5 h-3.5 accent-blue-600 rounded"
                    />
                    Hiện khung bao &amp; mã vùng
                  </label>
                )}
                <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
                  {sourceData.width}×{sourceData.height} px
                </span>
              </div>
            </div>

            {/* Active Canvas Stage */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
              {viewMode === 'stages' && (
                <div
                  className={`grid grid-cols-1 gap-4 ${
                    showCleanRef && sourceData.cleanGray
                      ? 'md:grid-cols-2 xl:grid-cols-4'
                      : 'md:grid-cols-3'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-900">1. Ảnh đầu vào</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {pipeline.analysis.beforeRegions.length} vùng
                      </span>
                    </div>
                    <GrayscaleCanvas
                      data={sourceData.noisyGray}
                      width={sourceData.width}
                      height={sourceData.height}
                      hoverPoint={hoverPoint}
                      onHoverPoint={setHoverPoint}
                      label="Ảnh đầu vào có nhiễu và khuyết"
                    />
                    <p className="text-[11px] text-slate-500">
                      {specimenId === 'custom_upload'
                        ? 'Ảnh xám gốc chưa qua lọc'
                        : `Muối ${saltPct}% · Tiêu ${pepperPct}% · ${
                            addHoles ? 'Có lỗ khuyết' : 'Không lỗ khuyết'
                          }`}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-cyan-800">2. Sau lọc Max / Min</span>
                      <span className="text-slate-500 font-mono">
                        {rankMode === 'none' ? 'Bỏ qua' : `${rankMode.toUpperCase()} ${rankSize}×${rankSize}`}
                      </span>
                    </div>
                    <GrayscaleCanvas
                      data={pipeline.afterRankGray}
                      width={sourceData.width}
                      height={sourceData.height}
                      hoverPoint={hoverPoint}
                      onHoverPoint={setHoverPoint}
                      label="Ảnh trung gian sau bộ lọc Max hoặc Min"
                    />
                    <p className="text-[11px] text-slate-500">
                      {RANK_OPTIONS.find((o) => o.value === rankMode)?.hint}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-blue-700">3. Kết quả Hình thái</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {pipeline.analysis.afterRegions.length} vùng
                      </span>
                    </div>
                    <GrayscaleCanvas
                      data={pipeline.finalOutput}
                      width={sourceData.width}
                      height={sourceData.height}
                      hoverPoint={hoverPoint}
                      onHoverPoint={setHoverPoint}
                      label="Ảnh kết quả cuối cùng sau phép toán hình thái"
                    />
                    <p className="text-[11px] text-slate-500">
                      {morphOp === 'none'
                        ? domainMode === 'binary'
                          ? `Nhị phân hóa (ngưỡng ${activeThreshold})`
                          : 'Giữ nguyên kết quả giai đoạn 1'
                        : `${MORPH_OPTIONS.find((o) => o.value === morphOp)?.label} · B ${morphSize}×${morphSize} (×${morphIterations})`}
                    </p>
                  </div>

                  {showCleanRef && sourceData.cleanGray && (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-emerald-700">Đối chiếu ảnh sạch</span>
                        <span className="text-slate-500 font-mono tabular-nums">
                          IoU {pipeline.analysis.iouVsClean?.toFixed(1)}%
                        </span>
                      </div>
                      <GrayscaleCanvas
                        data={sourceData.cleanGray}
                        width={sourceData.width}
                        height={sourceData.height}
                        hoverPoint={hoverPoint}
                        onHoverPoint={setHoverPoint}
                        label="Ảnh sạch lý tưởng làm chuẩn so sánh"
                      />
                      <p className="text-[11px] text-slate-500">
                        Mẫu lý tưởng không nhiễu, không lỗ khuyết
                      </p>
                    </div>
                  )}
                </div>
              )}

              {viewMode === 'split' && (
                <div className="max-w-3xl mx-auto">
                  <SplitCompareCanvas
                    beforeData={sourceData.noisyGray}
                    afterData={pipeline.finalOutput}
                    width={sourceData.width}
                    height={sourceData.height}
                    hoverPoint={hoverPoint}
                    onHoverPoint={setHoverPoint}
                  />
                </div>
              )}

              {viewMode === 'diff' && (
                <div className="space-y-3 max-w-3xl mx-auto">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="font-semibold text-slate-900">
                      Bản đồ sai khác điểm ảnh (Trước xử lý vs Sau xử lý)
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-[2px] bg-rose-500 inline-block" />
                        Đã loại bỏ: <strong className="font-mono tabular-nums">{pipeline.analysis.removedPixels}</strong> px
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-[2px] bg-emerald-500 inline-block" />
                        Đã lấp / mở rộng: <strong className="font-mono tabular-nums">{pipeline.analysis.addedPixels}</strong> px
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-[2px] bg-slate-200 border border-slate-300 inline-block" />
                        Giữ nguyên: <strong className="font-mono tabular-nums">{pipeline.analysis.unchangedFgPixels}</strong> px
                      </span>
                    </div>
                  </div>
                  <DifferenceMapCanvas
                    beforeMask={pipeline.beforeMask}
                    afterMask={pipeline.afterMask}
                    width={sourceData.width}
                    height={sourceData.height}
                    hoverPoint={hoverPoint}
                    onHoverPoint={setHoverPoint}
                  />
                </div>
              )}

              {viewMode === 'regions' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                    <span>
                      Gán nhãn thành phần liên thông 8-lân cận để theo dõi sự tiêu biến của hạt nhiễu và hợp nhất vùng khuyết.
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-[2px] bg-rose-500 inline-block" />
                        Hạt nhiễu rời rạc (≤ 24 px)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-[2px] bg-blue-600 inline-block" />
                        Vùng đối tượng chính
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-slate-900">
                          Vùng đối tượng trước xử lý
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {pipeline.analysis.beforeRegions.length} vùng (
                          {pipeline.analysis.beforeSmallNoiseCount} hạt nhiễu)
                        </span>
                      </div>
                      <RegionLabelCanvas
                        labelMap={pipeline.analysis.beforeLabelMap}
                        regions={pipeline.analysis.beforeRegions}
                        width={sourceData.width}
                        height={sourceData.height}
                        showBoxes={showRegionBoxes}
                        hoverPoint={hoverPoint}
                        onHoverPoint={setHoverPoint}
                        title="Phân vùng đối tượng trước khi xử lý"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-blue-700">
                          Vùng đối tượng sau xử lý
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {pipeline.analysis.afterRegions.length} vùng (
                          {pipeline.analysis.afterSmallNoiseCount} hạt nhiễu)
                        </span>
                      </div>
                      <RegionLabelCanvas
                        labelMap={pipeline.analysis.afterLabelMap}
                        regions={pipeline.analysis.afterRegions}
                        width={sourceData.width}
                        height={sourceData.height}
                        showBoxes={showRegionBoxes}
                        hoverPoint={hoverPoint}
                        onHoverPoint={setHoverPoint}
                        title="Phân vùng đối tượng sau khi xử lý"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Pixel Coordinate & 3x3 Matrix Inspector */}
              <NeighborhoodInspector
                hoverPoint={hoverPoint}
                width={sourceData.width}
                height={sourceData.height}
                original={sourceData.noisyGray}
                intermediate={pipeline.afterRankGray}
                final={pipeline.finalOutput}
              />
            </div>
          </section>
        </div>

        {/* Lower Quantitative Region & Metrics Analysis */}
        <AnalysisDeck
          analysis={pipeline.analysis}
          width={sourceData.width}
          height={sourceData.height}
        />

        {/* Mathematical Reference */}
        <TheorySection />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>MorphoLab · Thực nghiệm xử lý ảnh số với bộ lọc Max, Min &amp; Hình thái học</span>
          <span className="font-mono tabular-nums">
            {sourceData.name} · Ngưỡng Otsu {otsuThreshold}
          </span>
        </div>
      </footer>

      <CodeExportModal
        open={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        config={exportConfig}
      />
    </div>
  );
}
