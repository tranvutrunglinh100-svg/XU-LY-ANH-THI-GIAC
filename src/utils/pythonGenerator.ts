import {
  DomainMode,
  KernelShape,
  MorphOperation,
  RankFilterMode,
} from './imageProcessing';

export interface PythonExportConfig {
  rankMode: RankFilterMode;
  rankSize: number;
  rankShape: KernelShape;
  domainMode: DomainMode;
  threshold: number;
  useOtsu: boolean;
  morphOp: MorphOperation;
  morphSize: number;
  morphShape: KernelShape;
  morphIterations: number;
  saltPct: number;
  pepperPct: number;
}

// Lưu ý: file Python sinh ra TỰ CÀI ĐẶT toàn bộ thuật toán bằng vòng lặp Python thuần
// (không dùng cv2 / numpy / scipy). matplotlib chỉ dùng để HIỂN THỊ (không bắt buộc).
export function generatePythonExerciseCode(cfg: PythonExportConfig): string {
  const iterations = Math.max(1, Math.min(4, Math.round(cfg.morphIterations)));
  return `"""
Bài tập Xử lý ảnh số:
Cài đặt bộ lọc Max, Min và các phép toán hình thái (Co, Giãn, Mở, Đóng)
để xử lý nhiễu, lấp vùng khuyết nhỏ và so sánh sự thay đổi của các vùng đối tượng.

TẤT CẢ thuật toán được TỰ CÀI ĐẶT bằng Python thuần (không dùng cv2, numpy, scipy):
vẽ ảnh mẫu, tạo phần tử cấu trúc, lọc Min/Max, Co/Giãn/Mở/Đóng, phân ngưỡng, Otsu,
gán nhãn thành phần liên thông, đếm lỗ khuyết, IoU.
matplotlib (nếu có) chỉ dùng để hiển thị kết quả: pip install matplotlib
Nếu không có matplotlib, chương trình tự ghi ảnh ra file .pgm / .ppm.
"""

# ==============================================================================
# 0. TIỆN ÍCH ẢNH: ảnh xám = list các hàng, mỗi hàng là list số nguyên 0..255
# ==============================================================================
def new_image(h, w, value=0):
    return [[value] * w for _ in range(h)]


def copy_image(img):
    return [row[:] for row in img]


def image_size(img):
    return len(img), len(img[0])


def fill_circle(img, cx, cy, r, value):
    """Tô hình tròn đặc tâm (cx, cy), bán kính r."""
    h, w = image_size(img)
    for y in range(cy - r, cy + r + 1):
        if y < 0 or y >= h:
            continue
        for x in range(cx - r, cx + r + 1):
            if x < 0 or x >= w:
                continue
            if (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r:
                img[y][x] = value


def fill_rect(img, x0, y0, x1, y1, value):
    """Tô hình chữ nhật đặc, gồm cả hai đầu mút (x0..x1, y0..y1)."""
    h, w = image_size(img)
    for y in range(max(0, y0), min(h - 1, y1) + 1):
        for x in range(max(0, x0), min(w - 1, x1) + 1):
            img[y][x] = value


class SimpleRandom:
    """Bộ sinh số ngẫu nhiên Mulberry32 tự cài đặt (kết quả lặp lại được)."""

    def __init__(self, seed):
        self.state = seed & 0xFFFFFFFF

    def random(self):
        self.state = (self.state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t = (t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0


# ==============================================================================
# 1. TẠO PHẦN TỬ CẤU TRÚC (STRUCTURING ELEMENT / KERNEL)
# ==============================================================================
def create_kernel(size, shape="square"):
    """Tạo phần tử cấu trúc size x size (size lẻ). Trả về danh sách độ lệch (dy, dx)."""
    if size % 2 == 0:
        size += 1
    r = size // 2
    offsets = []
    matrix = []
    for dy in range(-r, r + 1):
        row = []
        for dx in range(-r, r + 1):
            if shape == "cross":
                active = (dx == 0 or dy == 0)
            elif shape == "disk":
                active = (dx * dx + dy * dy) <= (r * r + 0.35)
            else:  # square
                active = True
            row.append(1 if active else 0)
            if active:
                offsets.append((dy, dx))
        matrix.append(row)
    return {"size": size, "radius": r, "offsets": offsets, "matrix": matrix}


# ==============================================================================
# 2. CÀI ĐẶT BỘ LỌC MIN VÀ BỘ LỌC MAX (TỰ CÀI ĐẶT, KHÔNG DÙNG HÀM CÓ SẴN)
# ==============================================================================
def _rank_filter(image, kernel, take_min):
    """
    Với mỗi điểm ảnh (y, x), lấy cực trị (nhỏ nhất / lớn nhất) trong cửa sổ kernel.
    Biên ảnh được xử lý bằng cách lặp lại điểm biên (replicate).
    Cài đặt theo từng độ lệch của kernel để chạy nhanh hơn trong Python thuần.
    """
    h, w = image_size(image)
    r = kernel["radius"]

    # Đệm biên: lặp lại cột đầu/cuối rồi hàng đầu/cuối
    padded = []
    for row in image:
        padded.append([row[0]] * r + row + [row[w - 1]] * r)
    top = padded[0]
    bottom = padded[h - 1]
    padded = [top] * r + padded + [bottom] * r

    result = []
    for y in range(h):
        acc = None
        for dy, dx in kernel["offsets"]:
            seg = padded[y + dy + r][dx + r: dx + r + w]
            if acc is None:
                acc = seg
            elif take_min:
                acc = [a if a < b else b for a, b in zip(acc, seg)]
            else:
                acc = [a if a > b else b for a, b in zip(acc, seg)]
        result.append(acc)
    return result


def min_filter(image, kernel):
    """Bộ lọc Min (Co mức xám): xóa điểm sáng đơn lẻ (nhiễu muối)."""
    return _rank_filter(image, kernel, True)


def max_filter(image, kernel):
    """Bộ lọc Max (Giãn mức xám): xóa điểm tối đơn lẻ (nhiễu tiêu), lấp lỗ nhỏ."""
    return _rank_filter(image, kernel, False)


def apply_rank_pipeline(image, mode, kernel):
    if mode == "min":
        return min_filter(image, kernel)
    if mode == "max":
        return max_filter(image, kernel)
    if mode == "min-max":
        return max_filter(min_filter(image, kernel), kernel)
    if mode == "max-min":
        return min_filter(max_filter(image, kernel), kernel)
    return copy_image(image)


# ==============================================================================
# 3. CÁC PHÉP TOÁN HÌNH THÁI (CO, GIÃN, MỞ, ĐÓNG)
# ==============================================================================
def morph_erode(image, kernel, iterations=1):
    out = copy_image(image)
    for _ in range(iterations):
        out = min_filter(out, kernel)
    return out


def morph_dilate(image, kernel, iterations=1):
    out = copy_image(image)
    for _ in range(iterations):
        out = max_filter(out, kernel)
    return out


def morph_opening(image, kernel, iterations=1):
    """Phép Mở = Co -> Giãn: xóa nhiễu sáng nhỏ, giữ kích thước vật chính."""
    return morph_dilate(morph_erode(image, kernel, iterations), kernel, iterations)


def morph_closing(image, kernel, iterations=1):
    """Phép Đóng = Giãn -> Co: lấp lỗ khuyết nhỏ và nối khe hẹp."""
    return morph_erode(morph_dilate(image, kernel, iterations), kernel, iterations)


def apply_morphology(image, op, kernel, iterations=1):
    if op == "erosion":
        return morph_erode(image, kernel, iterations)
    if op == "dilation":
        return morph_dilate(image, kernel, iterations)
    if op == "opening":
        return morph_opening(image, kernel, iterations)
    if op == "closing":
        return morph_closing(image, kernel, iterations)
    if op == "open-close":
        return morph_closing(morph_opening(image, kernel, iterations), kernel, iterations)
    if op == "close-open":
        return morph_opening(morph_closing(image, kernel, iterations), kernel, iterations)
    return copy_image(image)


# ==============================================================================
# 4. PHÂN NGƯỠNG: NGƯỠNG CỐ ĐỊNH VÀ NGƯỠNG OTSU (TỰ CÀI ĐẶT)
# ==============================================================================
def threshold_image(image, t):
    """Điểm ảnh >= t là đối tượng (255), ngược lại là nền (0)."""
    return [[255 if v >= t else 0 for v in row] for row in image]


def otsu_threshold(image):
    """
    Ngưỡng Otsu: chọn t làm cực đại phương sai giữa hai lớp.
    t là mức xám cuối cùng của lớp nền nên ngưỡng trả về = mức đầu tiên của lớp đối tượng
    (lấy giữa cao nguyên phương sai khi ảnh chỉ có hai đỉnh).
    """
    hist = [0] * 256
    total = 0
    for row in image:
        for v in row:
            hist[v] += 1
            total += 1

    sum_all = 0
    for t in range(256):
        sum_all += t * hist[t]

    sum_b = 0
    w_b = 0
    max_var = -1.0
    first_best = 128
    last_best = 128
    for t in range(256):
        w_b += hist[t]
        if w_b == 0:
            continue
        w_f = total - w_b
        if w_f == 0:
            break
        sum_b += t * hist[t]
        m_b = sum_b / w_b
        m_f = (sum_all - sum_b) / w_f
        between = w_b * w_f * (m_b - m_f) * (m_b - m_f)
        if between > max_var:
            max_var = between
            first_best = t
            last_best = t
        elif between == max_var:
            last_best = t

    mid = (first_best + last_best) // 2 + 1
    return 255 if mid > 255 else mid


# ==============================================================================
# 5. PHÂN TÍCH VÙNG ĐỐI TƯỢNG: THÀNH PHẦN LIÊN THÔNG + LỖ KHUYẾT (TỰ CÀI ĐẶT)
# ==============================================================================
def label_components(mask):
    """Gán nhãn thành phần liên thông 8-lân cận bằng BFS. Trả về (labels, regions)."""
    h, w = image_size(mask)
    labels = [[0] * w for _ in range(h)]
    regions = []
    current = 0
    for sy in range(h):
        for sx in range(w):
            if mask[sy][sx] == 0 or labels[sy][sx] != 0:
                continue
            current += 1
            labels[sy][sx] = current
            queue = [(sy, sx)]
            head = 0
            area = 0
            sum_x = 0
            sum_y = 0
            while head < len(queue):
                y, x = queue[head]
                head += 1
                area += 1
                sum_x += x
                sum_y += y
                for ny in (y - 1, y, y + 1):
                    if ny < 0 or ny >= h:
                        continue
                    for nx in (x - 1, x, x + 1):
                        if nx < 0 or nx >= w or (ny == y and nx == x):
                            continue
                        if mask[ny][nx] != 0 and labels[ny][nx] == 0:
                            labels[ny][nx] = current
                            queue.append((ny, nx))
            regions.append({
                "id": current,
                "area": area,
                "cx": sum_x / area,
                "cy": sum_y / area,
                "holes": 0,
            })
    return labels, regions


def count_holes(mask, labels, regions):
    """
    Lỗ khuyết = thành phần nền (4-lân cận) không chạm biên ảnh, bị đối tượng bao quanh.
    Mỗi lỗ được cộng vào vùng đối tượng đang bao nó.
    """
    h, w = image_size(mask)
    visited = [[False] * w for _ in range(h)]
    for sy in range(h):
        for sx in range(w):
            if mask[sy][sx] != 0 or visited[sy][sx]:
                continue
            visited[sy][sx] = True
            queue = [(sy, sx)]
            head = 0
            touches_border = False
            owner = 0
            while head < len(queue):
                y, x = queue[head]
                head += 1
                if y == 0 or y == h - 1 or x == 0 or x == w - 1:
                    touches_border = True
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if ny < 0 or ny >= h or nx < 0 or nx >= w:
                        continue
                    if mask[ny][nx] == 0:
                        if not visited[ny][nx]:
                            visited[ny][nx] = True
                            queue.append((ny, nx))
                    elif owner == 0:
                        owner = labels[ny][nx]
            if not touches_border and owner > 0:
                regions[owner - 1]["holes"] += 1


def analyze_regions(binary_mask, noise_thresh=24):
    """Thống kê số vùng liên thông, đối tượng chính, hạt nhiễu, diện tích và số lỗ khuyết."""
    labels, regions = label_components(binary_mask)
    count_holes(binary_mask, labels, regions)
    noise_count = 0
    main_count = 0
    total_area = 0
    total_holes = 0
    for reg in regions:
        if reg["area"] <= noise_thresh:
            noise_count += 1
        else:
            main_count += 1
        total_area += reg["area"]
        total_holes += reg["holes"]
    return {
        "total_regions": len(regions),
        "main_objects": main_count,
        "noise_specks": noise_count,
        "total_fg_area": total_area,
        "holes": total_holes,
        "regions": regions,
    }


def compute_iou(mask_a, mask_b):
    """IoU (%) giữa hai mặt nạ nhị phân."""
    inter = 0
    union = 0
    for row_a, row_b in zip(mask_a, mask_b):
        for a, b in zip(row_a, row_b):
            fa = a > 0
            fb = b > 0
            if fa and fb:
                inter += 1
            if fa or fb:
                union += 1
    return (inter / union * 100.0) if union > 0 else 100.0


# ==============================================================================
# 6. TẠO ẢNH MẪU CÓ NHIỄU & LỖ KHUYẾT / ĐỌC ẢNH PGM-PPM / GHI ẢNH
# ==============================================================================
def create_sample_image(salt_ratio=${(cfg.saltPct / 100).toFixed(3)}, pepper_ratio=${(cfg.pepperPct / 100).toFixed(3)}):
    h, w = 240, 360
    clean = new_image(h, w, 12)

    # Vẽ các đối tượng hình học chuẩn
    fill_circle(clean, 92, 120, 46, 240)
    fill_rect(clean, 168, 48, 254, 114, 240)
    fill_rect(clean, 168, 142, 314, 186, 240)
    fill_circle(clean, 298, 82, 30, 240)

    noisy = copy_image(clean)
    # Chèn các lỗ khuyết nhỏ và vết nứt hẹp
    for (hx, hy, hr) in [(82, 112, 3), (104, 128, 3), (192, 74, 3), (226, 92, 2), (262, 162, 3)]:
        fill_circle(noisy, hx, hy, hr, 12)
    fill_rect(noisy, 232, 142, 235, 186, 12)

    # Chèn nhiễu muối (255) và nhiễu tiêu (10)
    rng = SimpleRandom(42)
    for y in range(h):
        for x in range(w):
            r = rng.random()
            if r < salt_ratio:
                noisy[y][x] = 255
            elif r < salt_ratio + pepper_ratio:
                noisy[y][x] = 10
    return clean, noisy


def read_pnm(path):
    """Đọc ảnh PGM (P2/P5) hoặc PPM (P3/P6) và đổi sang ảnh xám. Tự cài đặt, không dùng thư viện."""
    with open(path, "rb") as f:
        data = f.read()

    pos = 0
    tokens = []
    while len(tokens) < 4:  # magic, width, height, maxval
        while pos < len(data) and data[pos] in b" \\t\\r\\n":
            pos += 1
        if pos < len(data) and data[pos] == 35:  # '#': bỏ qua dòng chú thích
            while pos < len(data) and data[pos] != 10:
                pos += 1
            continue
        start = pos
        while pos < len(data) and data[pos] not in b" \\t\\r\\n":
            pos += 1
        tokens.append(data[start:pos].decode("ascii"))

    magic = tokens[0]
    w = int(tokens[1])
    h = int(tokens[2])
    maxval = int(tokens[3])
    channels = 1 if magic in ("P2", "P5") else 3
    count = w * h * channels

    if magic in ("P5", "P6"):
        pos += 1  # đúng một ký tự trắng sau maxval
        values = list(data[pos: pos + count])
    else:
        values = [int(t) for t in data[pos:].split()[:count]]

    scale = 255.0 / maxval
    img = []
    for y in range(h):
        row = []
        for x in range(w):
            i = (y * w + x) * channels
            if channels == 1:
                v = values[i]
            else:
                v = 0.299 * values[i] + 0.587 * values[i + 1] + 0.114 * values[i + 2]
            row.append(int(v * scale + 0.5))
        img.append(row)
    return img


def write_pgm(path, img):
    h, w = image_size(img)
    with open(path, "wb") as f:
        f.write(("P5 %d %d 255 " % (w, h)).encode("ascii"))
        f.write(bytes([min(255, max(0, v)) for row in img for v in row]))


def write_ppm(path, img_rgb):
    h, w = image_size(img_rgb)
    out = bytearray()
    for row in img_rgb:
        for px in row:
            out.extend(px)
    with open(path, "wb") as f:
        f.write(("P6 %d %d 255 " % (w, h)).encode("ascii"))
        f.write(bytes(out))


def build_diff_map(before_mask, after_mask):
    """Bản đồ sai khác: Đỏ = đã xóa, Xanh lá = đã lấp, Xám sáng = giữ nguyên, Xanh đậm = nền."""
    h, w = image_size(before_mask)
    diff = []
    for y in range(h):
        row = []
        for x in range(w):
            b = before_mask[y][x] > 0
            a = after_mask[y][x] > 0
            if b and a:
                row.append((226, 232, 240))
            elif b and not a:
                row.append((239, 68, 68))
            elif a and not b:
                row.append((16, 185, 129))
            else:
                row.append((15, 23, 42))
        diff.append(row)
    return diff


def show_results(img_noisy, after_rank, final_output, diff_rgb, titles):
    """Hiển thị 4 khung bằng matplotlib; nếu không có thì ghi ra file ảnh."""
    try:
        import matplotlib.pyplot as plt
    except ImportError:
        write_pgm("1_anh_goc.pgm", img_noisy)
        write_pgm("2_sau_loc.pgm", after_rank)
        write_pgm("3_sau_hinh_thai.pgm", final_output)
        write_ppm("4_sai_khac.ppm", diff_rgb)
        print("Không có matplotlib -> đã ghi 4 file ảnh: 1_anh_goc.pgm, 2_sau_loc.pgm, 3_sau_hinh_thai.pgm, 4_sai_khac.ppm")
        return

    fig, axes = plt.subplots(2, 2, figsize=(11, 7))
    axes[0][0].imshow(img_noisy, cmap="gray", vmin=0, vmax=255)
    axes[0][0].set_title(titles[0])
    axes[0][1].imshow(after_rank, cmap="gray", vmin=0, vmax=255)
    axes[0][1].set_title(titles[1])
    axes[1][0].imshow(final_output, cmap="gray", vmin=0, vmax=255)
    axes[1][0].set_title(titles[2])
    axes[1][1].imshow(diff_rgb)
    axes[1][1].set_title(titles[3])
    for row_axes in axes:
        for ax in row_axes:
            ax.axis("off")
    plt.tight_layout()
    plt.show()


# ==============================================================================
# 7. CHƯƠNG TRÌNH CHÍNH
# ==============================================================================
def main():
    # Dùng ảnh riêng: đặt đường dẫn file .pgm / .ppm vào IMAGE_PATH (vd "anh.pgm").
    # Ảnh PNG/JPG hãy đổi sang PGM/PPM trước (hoặc tự đọc bằng thư viện bạn muốn).
    IMAGE_PATH = None

    if IMAGE_PATH:
        img_noisy = read_pnm(IMAGE_PATH)
        img_clean = None
    else:
        img_clean, img_noisy = create_sample_image()

    # Cấu hình tham số đồng bộ từ phòng thí nghiệm MorphoLab
    rank_mode = "${cfg.rankMode}"
    rank_kernel = create_kernel(${cfg.rankSize}, "${cfg.rankShape}")

    domain_mode = "${cfg.domainMode}"
    use_otsu = ${cfg.useOtsu ? 'True' : 'False'}
    manual_threshold = ${Math.round(cfg.threshold)}

    morph_op = "${cfg.morphOp}"
    morph_kernel = create_kernel(${cfg.morphSize}, "${cfg.morphShape}")
    morph_iterations = ${iterations}

    # --- Giai đoạn 1: Lọc Max / Min ---
    after_rank = apply_rank_pipeline(img_noisy, rank_mode, rank_kernel)

    # --- Phân ngưỡng nhị phân (Otsu tính trên ảnh gốc, giống bản web) ---
    thresh_val = otsu_threshold(img_noisy) if use_otsu else manual_threshold

    if domain_mode == "binary":
        stage2_input = threshold_image(after_rank, thresh_val)
    else:
        stage2_input = after_rank

    # --- Giai đoạn 2: Phép toán hình thái ---
    final_output = apply_morphology(stage2_input, morph_op, morph_kernel, morph_iterations)

    # --- So sánh vùng đối tượng trước và sau xử lý ---
    before_mask = threshold_image(img_noisy, thresh_val)
    if domain_mode == "binary":
        after_mask = final_output
    else:
        after_mask = threshold_image(final_output, thresh_val)

    stat_before = analyze_regions(before_mask)
    stat_after = analyze_regions(after_mask)

    print("=== KẾT QUẢ PHÂN TÍCH VÙNG ĐỐI TƯỢNG ===")
    print(f"Ngưỡng nhị phân áp dụng : {thresh_val}")
    print(f"Số vùng liên thông      : {stat_before['total_regions']} -> {stat_after['total_regions']}")
    print(f"Đối tượng chính (>24px) : {stat_before['main_objects']} -> {stat_after['main_objects']}")
    print(f"Hạt nhiễu nhỏ (<=24px)  : {stat_before['noise_specks']} -> {stat_after['noise_specks']}")
    print(f"Tổng diện tích (px)     : {stat_before['total_fg_area']} -> {stat_after['total_fg_area']}")
    print(f"Số lỗ khuyết bên trong  : {stat_before['holes']} -> {stat_after['holes']}")
    if img_clean is not None:
        clean_mask = threshold_image(img_clean, 128)
        print(f"Độ khớp chuẩn IoU       : {compute_iou(clean_mask, before_mask):.2f}% -> {compute_iou(clean_mask, after_mask):.2f}%")

    diff_rgb = build_diff_map(before_mask, after_mask)
    show_results(
        img_noisy,
        after_rank,
        final_output,
        diff_rgb,
        [
            f"1. Ảnh gốc ({stat_before['total_regions']} vùng)",
            f"2. Sau lọc {rank_mode.upper()} (${cfg.rankSize}x${cfg.rankSize})",
            f"3. Sau Hình thái {morph_op} ({stat_after['total_regions']} vùng)",
            "4. Sai khác (Đỏ: Xóa nhiễu | Xanh: Lấp khuyết)",
        ],
    )


if __name__ == "__main__":
    main()
`;
}
