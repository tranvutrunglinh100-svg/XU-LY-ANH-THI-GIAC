export type KernelShape = 'square' | 'cross' | 'disk';
export type RankFilterMode = 'none' | 'min' | 'max' | 'min-max' | 'max-min';
export type MorphOperation =
  | 'none'
  | 'erosion'
  | 'dilation'
  | 'opening'
  | 'closing'
  | 'open-close'
  | 'close-open';

export type DomainMode = 'binary' | 'grayscale';

export interface KernelMask {
  size: number;
  shape: KernelShape;
  offsets: Array<{ dx: number; dy: number }>;
  matrix: number[][];
}

export interface ObjectRegion {
  id: number;
  area: number;
  perimeter: number;
  circularity: number;
  holes: number;
  centroid: { x: number; y: number };
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  isSmallNoise: boolean;
}

export interface MatchedRegionRow {
  key: string;
  beforeId: number | null;
  afterId: number | null;
  status: 'preserved' | 'merged' | 'split' | 'removed' | 'emerged';
  beforeArea: number;
  afterArea: number;
  areaDelta: number;
  areaDeltaPct: number;
  beforeHoles: number;
  afterHoles: number;
  beforeCircularity: number;
  afterCircularity: number;
  centroid: { x: number; y: number };
}

export interface AnalysisSummary {
  beforeRegions: ObjectRegion[];
  afterRegions: ObjectRegion[];
  beforeLabelMap: Int32Array;
  afterLabelMap: Int32Array;
  beforeTotalArea: number;
  afterTotalArea: number;
  beforeTotalHoles: number;
  afterTotalHoles: number;
  beforeSmallNoiseCount: number;
  afterSmallNoiseCount: number;
  matchedRows: MatchedRegionRow[];
  removedPixels: number;
  addedPixels: number;
  unchangedFgPixels: number;
  changedPercent: number;
  iouVsClean: number | null;
  psnrVsClean: number | null;
  beforeIouVsClean: number | null;
  beforePsnrVsClean: number | null;
  beforeHistogram: number[];
  afterHistogram: number[];
}

export function generateKernel(size: number, shape: KernelShape): KernelMask {
  const safeSize = size % 2 === 0 ? size + 1 : size;
  const r = Math.floor(safeSize / 2);
  const offsets: Array<{ dx: number; dy: number }> = [];
  const matrix: number[][] = [];

  for (let y = -r; y <= r; y++) {
    const row: number[] = [];
    for (let x = -r; x <= r; x++) {
      let active = false;
      if (shape === 'square') {
        active = true;
      } else if (shape === 'cross') {
        active = x === 0 || y === 0;
      } else {
        active = x * x + y * y <= r * r + 0.35;
      }
      row.push(active ? 1 : 0);
      if (active) {
        offsets.push({ dx: x, dy: y });
      }
    }
    matrix.push(row);
  }

  return { size: safeSize, shape, offsets, matrix };
}

export function applyMinFilter(
  src: Uint8Array,
  width: number,
  height: number,
  kernel: KernelMask
): Uint8Array {
  const dst = new Uint8Array(src.length);
  const offsets = kernel.offsets;
  const oLen = offsets.length;
  const maxX = width - 1;
  const maxY = height - 1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let minVal = 255;
      for (let k = 0; k < oLen; k++) {
        const nx = x + offsets[k].dx;
        const ny = y + offsets[k].dy;
        const cx = nx < 0 ? 0 : nx > maxX ? maxX : nx;
        const cy = ny < 0 ? 0 : ny > maxY ? maxY : ny;
        const val = src[cy * width + cx];
        if (val < minVal) {
          minVal = val;
          if (minVal === 0) break;
        }
      }
      dst[rowOffset + x] = minVal;
    }
  }
  return dst;
}

export function applyMaxFilter(
  src: Uint8Array,
  width: number,
  height: number,
  kernel: KernelMask
): Uint8Array {
  const dst = new Uint8Array(src.length);
  const offsets = kernel.offsets;
  const oLen = offsets.length;
  const maxX = width - 1;
  const maxY = height - 1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let maxVal = 0;
      for (let k = 0; k < oLen; k++) {
        const nx = x + offsets[k].dx;
        const ny = y + offsets[k].dy;
        const cx = nx < 0 ? 0 : nx > maxX ? maxX : nx;
        const cy = ny < 0 ? 0 : ny > maxY ? maxY : ny;
        const val = src[cy * width + cx];
        if (val > maxVal) {
          maxVal = val;
          if (maxVal === 255) break;
        }
      }
      dst[rowOffset + x] = maxVal;
    }
  }
  return dst;
}

export function applyRankFilter(
  src: Uint8Array,
  width: number,
  height: number,
  mode: RankFilterMode,
  kernel: KernelMask
): Uint8Array {
  if (mode === 'none') return new Uint8Array(src);
  if (mode === 'min') return applyMinFilter(src, width, height, kernel);
  if (mode === 'max') return applyMaxFilter(src, width, height, kernel);
  if (mode === 'min-max') {
    const step1 = applyMinFilter(src, width, height, kernel);
    return applyMaxFilter(step1, width, height, kernel);
  }
  const step1 = applyMaxFilter(src, width, height, kernel);
  return applyMinFilter(step1, width, height, kernel);
}

export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Int32Array(256);
  const total = gray.length;
  for (let i = 0; i < total; i++) {
    hist[gray[i]]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) {
    sum += t * hist[t];
  }

  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let firstBest = 128;
  let lastBest = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const diff = mB - mF;
    const betweenVar = wB * wF * diff * diff;

    if (betweenVar > maxVariance) {
      maxVariance = betweenVar;
      firstBest = t;
      lastBest = t;
    } else if (betweenVar === maxVariance) {
      // Cao nguyên phương sai (các mức xám trống giữa 2 đỉnh): ghi nhận điểm cuối
      lastBest = t;
    }
  }

  // t là mức xám CUỐI CÙNG của lớp nền, còn applyThreshold dùng "gray >= ngưỡng"
  // nên ngưỡng phải là mức xám ĐẦU TIÊN của lớp đối tượng: lấy giữa cao nguyên + 1.
  const mid = Math.floor((firstBest + lastBest) / 2) + 1;
  return Math.min(255, mid);
}

export function applyThreshold(gray: Uint8Array, threshold: number): Uint8Array {
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    out[i] = gray[i] >= threshold ? 255 : 0;
  }
  return out;
}

function iterateOp(
  src: Uint8Array,
  width: number,
  height: number,
  kernel: KernelMask,
  iterations: number,
  op: 'erode' | 'dilate'
): Uint8Array {
  let cur: Uint8Array = new Uint8Array(src);
  for (let i = 0; i < iterations; i++) {
    cur =
      op === 'erode'
        ? applyMinFilter(cur, width, height, kernel)
        : applyMaxFilter(cur, width, height, kernel);
  }
  return cur;
}

export function applyMorphology(
  src: Uint8Array,
  width: number,
  height: number,
  operation: MorphOperation,
  kernel: KernelMask,
  iterations: number
): Uint8Array {
  const iter = Math.max(1, Math.min(4, iterations));
  if (operation === 'none') return new Uint8Array(src);
  if (operation === 'erosion') return iterateOp(src, width, height, kernel, iter, 'erode');
  if (operation === 'dilation') return iterateOp(src, width, height, kernel, iter, 'dilate');

  if (operation === 'opening') {
    const eroded = iterateOp(src, width, height, kernel, iter, 'erode');
    return iterateOp(eroded, width, height, kernel, iter, 'dilate');
  }
  if (operation === 'closing') {
    const dilated = iterateOp(src, width, height, kernel, iter, 'dilate');
    return iterateOp(dilated, width, height, kernel, iter, 'erode');
  }
  if (operation === 'open-close') {
    const eroded = iterateOp(src, width, height, kernel, iter, 'erode');
    const opened = iterateOp(eroded, width, height, kernel, iter, 'dilate');
    const dilated = iterateOp(opened, width, height, kernel, iter, 'dilate');
    return iterateOp(dilated, width, height, kernel, iter, 'erode');
  }

  // close-open
  const dilated = iterateOp(src, width, height, kernel, iter, 'dilate');
  const closed = iterateOp(dilated, width, height, kernel, iter, 'erode');
  const eroded = iterateOp(closed, width, height, kernel, iter, 'erode');
  return iterateOp(eroded, width, height, kernel, iter, 'dilate');
}

export function extractConnectedRegions(
  binaryMask: Uint8Array,
  width: number,
  height: number,
  noiseAreaThreshold = 24
): { regions: ObjectRegion[]; labelMap: Int32Array } {
  const total = width * height;
  const labelMap = new Int32Array(total);
  const queue = new Int32Array(total);
  const rawRegions: Array<{
    tempId: number;
    area: number;
    perimeter: number;
    sumX: number;
    sumY: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }> = [];

  let currentLabel = 0;

  // 8-connectivity for foreground objects
  for (let startIdx = 0; startIdx < total; startIdx++) {
    if (binaryMask[startIdx] === 0 || labelMap[startIdx] !== 0) continue;

    currentLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    labelMap[startIdx] = currentLabel;

    let area = 0;
    let perimeter = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      area++;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      // 4-connected perimeter check
      const isEdge =
        x === 0 ||
        x === width - 1 ||
        y === 0 ||
        y === height - 1 ||
        binaryMask[idx - 1] === 0 ||
        binaryMask[idx + 1] === 0 ||
        binaryMask[idx - width] === 0 ||
        binaryMask[idx + width] === 0;
      if (isEdge) perimeter++;

      // 8-neighbors
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nIdx = ny * width + nx;
          if (binaryMask[nIdx] !== 0 && labelMap[nIdx] === 0) {
            labelMap[nIdx] = currentLabel;
            queue[tail++] = nIdx;
          }
        }
      }
    }

    rawRegions.push({
      tempId: currentLabel,
      area,
      perimeter,
      sumX,
      sumY,
      minX,
      minY,
      maxX,
      maxY,
    });
  }

  // Exact hole detection via 4-connected background components
  const bgVisited = new Uint8Array(total);
  const holeCountsByTempId = new Int32Array(currentLabel + 1);

  for (let startIdx = 0; startIdx < total; startIdx++) {
    if (binaryMask[startIdx] !== 0 || bgVisited[startIdx] !== 0) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    bgVisited[startIdx] = 1;

    let touchesBorder = false;
    let adjacentLabel = -1;
    let multipleLabels = false;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
        touchesBorder = true;
      }

      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < width - 1 ? idx + 1 : -1,
        y > 0 ? idx - width : -1,
        y < height - 1 ? idx + width : -1,
      ];

      for (let i = 0; i < 4; i++) {
        const nIdx = neighbors[i];
        if (nIdx === -1) continue;
        if (binaryMask[nIdx] === 0) {
          if (bgVisited[nIdx] === 0) {
            bgVisited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        } else {
          const lbl = labelMap[nIdx];
          if (adjacentLabel === -1) {
            adjacentLabel = lbl;
          } else if (adjacentLabel !== lbl) {
            multipleLabels = true;
          }
        }
      }
    }

    if (!touchesBorder && adjacentLabel > 0 && !multipleLabels) {
      holeCountsByTempId[adjacentLabel]++;
    } else if (!touchesBorder && adjacentLabel > 0 && multipleLabels) {
      // Enclosed cavity shared by touching components: attribute to adjacentLabel
      holeCountsByTempId[adjacentLabel]++;
    }
  }

  // Sort regions by area descending and remap labelMap to clean 1..N IDs
  const sorted = [...rawRegions].sort((a, b) => b.area - a.area);
  const remap = new Int32Array(currentLabel + 1);
  const regions: ObjectRegion[] = sorted.map((r, idx) => {
    const newId = idx + 1;
    remap[r.tempId] = newId;
    const p = Math.max(1, r.perimeter);
    const circularity = Math.min(1, (4 * Math.PI * r.area) / (p * p));
    return {
      id: newId,
      area: r.area,
      perimeter: r.perimeter,
      circularity,
      holes: holeCountsByTempId[r.tempId],
      centroid: {
        x: Math.round((r.sumX / r.area) * 10) / 10,
        y: Math.round((r.sumY / r.area) * 10) / 10,
      },
      bbox: {
        minX: r.minX,
        minY: r.minY,
        maxX: r.maxX,
        maxY: r.maxY,
        width: r.maxX - r.minX + 1,
        height: r.maxY - r.minY + 1,
      },
      isSmallNoise: r.area <= noiseAreaThreshold,
    };
  });

  const remappedLabels = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    const oldLbl = labelMap[i];
    if (oldLbl > 0) {
      remappedLabels[i] = remap[oldLbl];
    }
  }

  return { regions, labelMap: remappedLabels };
}

function computeHistogram(gray: Uint8Array): number[] {
  const bins = new Array(32).fill(0);
  for (let i = 0; i < gray.length; i++) {
    const bin = Math.min(31, gray[i] >> 3);
    bins[bin]++;
  }
  return bins;
}

function computeIoU(a: Uint8Array, b: Uint8Array): number {
  let intersection = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const fgA = a[i] >= 128;
    const fgB = b[i] >= 128;
    if (fgA && fgB) intersection++;
    if (fgA || fgB) union++;
  }
  if (union === 0) return 100;
  return (intersection / union) * 100;
}

function computePSNR(a: Uint8Array, b: Uint8Array): number {
  let sumSq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sumSq += d * d;
  }
  const mse = sumSq / a.length;
  if (mse === 0) return 99.9;
  return 10 * Math.log10((255 * 255) / mse);
}

export function analyzeProcessingResults(
  beforeGray: Uint8Array,
  afterGray: Uint8Array,
  beforeMask: Uint8Array,
  afterMask: Uint8Array,
  width: number,
  height: number,
  cleanReferenceGray: Uint8Array | null
): AnalysisSummary {
  const beforeCC = extractConnectedRegions(beforeMask, width, height);
  const afterCC = extractConnectedRegions(afterMask, width, height);

  let removedPixels = 0;
  let addedPixels = 0;
  let unchangedFgPixels = 0;

  for (let i = 0; i < beforeMask.length; i++) {
    const b = beforeMask[i] > 0;
    const a = afterMask[i] > 0;
    if (b && a) unchangedFgPixels++;
    else if (b && !a) removedPixels++;
    else if (!b && a) addedPixels++;
  }

  const changedPercent = ((removedPixels + addedPixels) / beforeMask.length) * 100;

  // Match regions using pixel overlap between beforeLabelMap and afterLabelMap
  const overlapMatrix = new Map<string, number>();
  const beforeToAfter = new Map<number, Array<{ afterId: number; overlap: number }>>();
  const afterToBefore = new Map<number, Array<{ beforeId: number; overlap: number }>>();

  for (let i = 0; i < beforeCC.labelMap.length; i++) {
    const bId = beforeCC.labelMap[i];
    const aId = afterCC.labelMap[i];
    if (bId > 0 && aId > 0) {
      const key = `${bId}:${aId}`;
      overlapMatrix.set(key, (overlapMatrix.get(key) ?? 0) + 1);
    }
  }

  for (const [key, overlap] of overlapMatrix.entries()) {
    const [bStr, aStr] = key.split(':');
    const bId = Number(bStr);
    const aId = Number(aStr);
    if (!beforeToAfter.has(bId)) beforeToAfter.set(bId, []);
    beforeToAfter.get(bId)!.push({ afterId: aId, overlap });

    if (!afterToBefore.has(aId)) afterToBefore.set(aId, []);
    afterToBefore.get(aId)!.push({ beforeId: bId, overlap });
  }

  const beforeMap = new Map(beforeCC.regions.map((r) => [r.id, r]));
  const afterMap = new Map(afterCC.regions.map((r) => [r.id, r]));
  const matchedRows: MatchedRegionRow[] = [];
  const handledBefore = new Set<number>();
  const handledAfter = new Set<number>();

  // First pass: check after-regions (sorted by area desc)
  for (const aReg of afterCC.regions) {
    const sources = (afterToBefore.get(aReg.id) ?? []).sort((x, y) => y.overlap - x.overlap);
    const significantSources = sources.filter((s) => {
      const bReg = beforeMap.get(s.beforeId);
      return bReg && !bReg.isSmallNoise;
    });

    if (sources.length === 0) {
      handledAfter.add(aReg.id);
      matchedRows.push({
        key: `emerged-${aReg.id}`,
        beforeId: null,
        afterId: aReg.id,
        status: 'emerged',
        beforeArea: 0,
        afterArea: aReg.area,
        areaDelta: aReg.area,
        areaDeltaPct: 100,
        beforeHoles: 0,
        afterHoles: aReg.holes,
        beforeCircularity: 0,
        afterCircularity: aReg.circularity,
        centroid: aReg.centroid,
      });
      continue;
    }

    if (significantSources.length > 1) {
      // Multiple meaningful regions merged together (e.g., broken trace healed by Closing)
      let totalBArea = 0;
      let totalBHoles = 0;
      for (const s of significantSources) {
        const bReg = beforeMap.get(s.beforeId)!;
        totalBArea += bReg.area;
        totalBHoles += bReg.holes;
        handledBefore.add(bReg.id);
      }
      handledAfter.add(aReg.id);
      const primaryB = beforeMap.get(significantSources[0].beforeId)!;
      matchedRows.push({
        key: `merged-${aReg.id}`,
        beforeId: primaryB.id,
        afterId: aReg.id,
        status: 'merged',
        beforeArea: totalBArea,
        afterArea: aReg.area,
        areaDelta: aReg.area - totalBArea,
        areaDeltaPct: totalBArea > 0 ? ((aReg.area - totalBArea) / totalBArea) * 100 : 0,
        beforeHoles: totalBHoles,
        afterHoles: aReg.holes,
        beforeCircularity: primaryB.circularity,
        afterCircularity: aReg.circularity,
        centroid: aReg.centroid,
      });
      continue;
    }

    const primaryBeforeId = (significantSources[0] ?? sources[0]).beforeId;
    const primaryBefore = beforeMap.get(primaryBeforeId)!;
    const afterTargetsForBefore = (beforeToAfter.get(primaryBeforeId) ?? []).filter((t) => {
      const targetReg = afterMap.get(t.afterId);
      return targetReg && !targetReg.isSmallNoise;
    });

    // Một vùng gốc có nhiều vùng con đáng kể sau xử lý -> mọi vùng con đều là "split"
    const isSplit = afterTargetsForBefore.length > 1;
    handledBefore.add(primaryBeforeId);
    handledAfter.add(aReg.id);

    matchedRows.push({
      key: `pair-${primaryBeforeId}-${aReg.id}`,
      beforeId: primaryBeforeId,
      afterId: aReg.id,
      status: isSplit ? 'split' : 'preserved',
      beforeArea: primaryBefore.area,
      afterArea: aReg.area,
      areaDelta: aReg.area - primaryBefore.area,
      areaDeltaPct:
        primaryBefore.area > 0 ? ((aReg.area - primaryBefore.area) / primaryBefore.area) * 100 : 0,
      beforeHoles: primaryBefore.holes,
      afterHoles: aReg.holes,
      beforeCircularity: primaryBefore.circularity,
      afterCircularity: aReg.circularity,
      centroid: aReg.centroid,
    });
  }

  // Remaining before-regions that were completely removed (noise or small specks)
  for (const bReg of beforeCC.regions) {
    if (handledBefore.has(bReg.id)) continue;
    matchedRows.push({
      key: `removed-${bReg.id}`,
      beforeId: bReg.id,
      afterId: null,
      status: 'removed',
      beforeArea: bReg.area,
      afterArea: 0,
      areaDelta: -bReg.area,
      areaDeltaPct: -100,
      beforeHoles: bReg.holes,
      afterHoles: 0,
      beforeCircularity: bReg.circularity,
      afterCircularity: 0,
      centroid: bReg.centroid,
    });
  }

  let iouVsClean: number | null = null;
  let psnrVsClean: number | null = null;
  let beforeIouVsClean: number | null = null;
  let beforePsnrVsClean: number | null = null;

  if (cleanReferenceGray) {
    const cleanBin = applyThreshold(cleanReferenceGray, 128);
    iouVsClean = computeIoU(cleanBin, afterMask);
    psnrVsClean = computePSNR(cleanReferenceGray, afterGray);
    beforeIouVsClean = computeIoU(cleanBin, beforeMask);
    beforePsnrVsClean = computePSNR(cleanReferenceGray, beforeGray);
  }

  return {
    beforeRegions: beforeCC.regions,
    afterRegions: afterCC.regions,
    beforeLabelMap: beforeCC.labelMap,
    afterLabelMap: afterCC.labelMap,
    beforeTotalArea: beforeCC.regions.reduce((s, r) => s + r.area, 0),
    afterTotalArea: afterCC.regions.reduce((s, r) => s + r.area, 0),
    beforeTotalHoles: beforeCC.regions.reduce((s, r) => s + r.holes, 0),
    afterTotalHoles: afterCC.regions.reduce((s, r) => s + r.holes, 0),
    beforeSmallNoiseCount: beforeCC.regions.filter((r) => r.isSmallNoise).length,
    afterSmallNoiseCount: afterCC.regions.filter((r) => r.isSmallNoise).length,
    matchedRows,
    removedPixels,
    addedPixels,
    unchangedFgPixels,
    changedPercent,
    iouVsClean,
    psnrVsClean,
    beforeIouVsClean,
    beforePsnrVsClean,
    beforeHistogram: computeHistogram(beforeGray),
    afterHistogram: computeHistogram(afterGray),
  };
}
