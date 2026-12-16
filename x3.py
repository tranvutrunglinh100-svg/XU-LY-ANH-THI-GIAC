"""
ĐỀ 8: XỬ LÝ ẢNH BẰNG BỘ LỌC MAX, MIN VÀ CÁC PHÉP TOÁN HÌNH THÁI HỌC
BẢN GIAO DIỆN TƯƠNG TÁC – một file duy nhất, không cần web app.

Chạy:  python de8_giao_dien.py        (cần Python 3.9+ có tkinter; Windows/macOS cài sẵn)

TẤT CẢ thuật toán xử lý ảnh được TỰ CÀI ĐẶT bằng Python thuần (không dùng cv2, numpy, scipy, PIL):
  lọc Min / Max, Co / Giãn / Mở / Đóng, phân ngưỡng, Otsu, gán nhãn thành phần liên thông,
  đếm lỗ khuyết, IoU, vẽ ảnh mẫu, sinh nhiễu muối tiêu, đọc/ghi PGM-PPM, đổi cỡ ảnh.
tkinter chỉ dùng để dựng cửa sổ và hiển thị ảnh.

Chức năng: mở ảnh của bạn, 3 ảnh mẫu, chỉnh nhiễu muối/tiêu, chọn bộ lọc & phép hình thái,
vẽ/tẩy trực tiếp lên ảnh, hoàn tác (Ctrl+Z / Ctrl+Y), đối chiếu kéo thanh, bản đồ sai khác,
bản đồ vùng đối tượng, bảng thống kê, soi điểm ảnh 3x3, lưu ảnh kết quả & thống kê.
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
        "labels": labels,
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
# 7. ĐỌC / GHI ẢNH PGM-PPM VÀ BẢN ĐỒ SAI KHÁC
# ==============================================================================
def read_pnm(path):
    """Đọc ảnh PGM (P2/P5) hoặc PPM (P3/P6) và đổi sang ảnh xám. Tự cài đặt, không dùng thư viện."""
    with open(path, "rb") as f:
        data = f.read()

    pos = 0
    tokens = []
    while len(tokens) < 4:  # magic, width, height, maxval
        while pos < len(data) and data[pos] in b" \t\r\n":
            pos += 1
        if pos < len(data) and data[pos] == 35:  # '#': bỏ qua dòng chú thích
            while pos < len(data) and data[pos] != 10:
                pos += 1
            continue
        start = pos
        while pos < len(data) and data[pos] not in b" \t\r\n":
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




# ==============================================================================
# 8. ẢNH MẪU (3 loại) + NHIỄU MUỐI TIÊU
# ==============================================================================
def fill_ellipse(img, cx, cy, rx, ry, value):
    """Tô hình elip đặc (không xoay) tâm (cx, cy), bán trục rx, ry."""
    h, w = image_size(img)
    for y in range(max(0, cy - ry), min(h - 1, cy + ry) + 1):
        for x in range(max(0, cx - rx), min(w - 1, cx + rx) + 1):
            dx = (x - cx) / rx
            dy = (y - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                img[y][x] = value


SAMPLE_OPTIONS = [
    ("industrial", "Chi tiết cơ khí & khuyết tật"),
    ("cells", "Tế bào & không bào rỗng"),
    ("pcb", "Mạch in PCB đứt gãy"),
]


def make_sample(kind, with_defects=True):
    """Trả về (ảnh sạch chuẩn, ảnh có lỗ khuyết/vết nứt – chưa có nhiễu)."""
    h, w = 240, 360
    clean = new_image(h, w, 12)
    if kind == "cells":
        fill_ellipse(clean, 78, 72, 34, 24, 226)
        fill_ellipse(clean, 138, 92, 26, 22, 203)
        fill_ellipse(clean, 245, 72, 38, 28, 248)
        fill_ellipse(clean, 98, 174, 42, 28, 241)
        fill_ellipse(clean, 208, 166, 32, 30, 226)
        fill_ellipse(clean, 294, 170, 26, 20, 203)
    elif kind == "pcb":
        for (x0, y0) in [(36, 46), (36, 162), (296, 46), (296, 162)]:
            fill_rect(clean, x0, y0, x0 + 27, y0 + 27, 248)
        fill_rect(clean, 64, 56, 295, 63, 248)
        fill_rect(clean, 64, 172, 295, 179, 248)
        fill_rect(clean, 142, 64, 149, 171, 248)
        fill_rect(clean, 212, 64, 219, 171, 248)
        fill_circle(clean, 146, 118, 14, 248)
        fill_circle(clean, 216, 118, 14, 248)
    else:
        fill_circle(clean, 92, 120, 46, 240)
        fill_rect(clean, 168, 48, 253, 113, 240)
        fill_rect(clean, 168, 142, 313, 185, 240)
        fill_circle(clean, 298, 82, 30, 240)

    defect = copy_image(clean)
    if with_defects:
        if kind == "cells":
            for (x, y, r) in [(74, 70, 2), (86, 78, 2), (136, 90, 2), (242, 70, 3),
                              (258, 76, 2), (94, 170, 2), (110, 180, 2), (208, 164, 2), (292, 168, 2)]:
                fill_circle(defect, x, y, r, 12)
        elif kind == "pcb":
            fill_rect(defect, 108, 55, 110, 64, 12)
            fill_rect(defect, 178, 171, 180, 180, 12)
            fill_rect(defect, 141, 90, 150, 92, 12)
            fill_rect(defect, 211, 145, 220, 147, 12)
            fill_circle(defect, 49, 60, 2, 12)
        else:
            for (x, y, r) in [(82, 112, 2), (104, 128, 3), (94, 102, 2), (192, 74, 2), (226, 92, 2),
                              (208, 62, 2), (198, 164, 2), (262, 162, 2), (296, 80, 2)]:
                fill_circle(defect, x, y, r, 12)
            fill_rect(defect, 232, 142, 234, 185, 12)
    return clean, defect


def resize_nearest(img, new_w, new_h):
    """Đổi kích thước ảnh bằng nội suy láng giềng gần nhất (tự cài đặt)."""
    h, w = image_size(img)
    out = []
    for y in range(new_h):
        sy = y * h // new_h
        row = img[sy]
        out.append([row[x * w // new_w] for x in range(new_w)])
    return out


# ==============================================================================
# 9. GIAO DIỆN TƯƠNG TÁC (tkinter – thư viện đồ họa đi kèm Python)
# ==============================================================================
import os
import tempfile
import time
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

RANK_OPTIONS = [("none", "Không dùng"), ("min", "Bộ lọc Min"), ("max", "Bộ lọc Max"),
                ("min-max", "Min → Max"), ("max-min", "Max → Min")]
MORPH_OPTIONS = [("none", "Không áp dụng"), ("erosion", "Co (Erosion)"), ("dilation", "Giãn (Dilation)"),
                 ("opening", "Mở (Opening)"), ("closing", "Đóng (Closing)"),
                 ("open-close", "Mở → Đóng"), ("close-open", "Đóng → Mở")]
SHAPE_OPTIONS = [("square", "Vuông"), ("cross", "Chữ thập"), ("disk", "Đĩa tròn")]
DOMAIN_OPTIONS = [("binary", "Nhị phân (ngưỡng)"), ("grayscale", "Ảnh xám trực tiếp")]
SIZE_OPTIONS = [(3, "3×3"), (5, "5×5"), (7, "7×7"), (9, "9×9")]
ITER_OPTIONS = [(1, "×1"), (2, "×2"), (3, "×3"), (4, "×4")]
TOOL_OPTIONS = [("view", "Chỉ xem"), ("white", "Vẽ trắng (255)"), ("black", "Vẽ đen (0)"),
                ("bg", "Tẩy về nền (12)")]
ZOOM_OPTIONS = [("auto", "Tự động"), (1, "1×"), (2, "2×"), (3, "3×")]
PALETTE = [(37, 99, 235), (8, 145, 178), (5, 150, 105), (217, 119, 6),
           (124, 58, 237), (225, 29, 72), (13, 148, 136), (234, 88, 12)]
NOISE_AREA = 24
MAX_W, MAX_H = 480, 360


def gray_to_pgm(img):
    h, w = image_size(img)
    return b"P5 %d %d 255\n" % (w, h) + bytes([v for row in img for v in row])


def rgb_to_ppm(rows):
    h, w = image_size(rows)
    return b"P6 %d %d 255\n" % (w, h) + b"".join([bytes(px) for row in rows for px in row])


def load_image_file(path, root):
    """Đọc ảnh từ file. PGM/PPM dùng bộ đọc tự cài đặt; PNG/GIF nhờ Tk giải mã rồi đọc lại bằng read_pnm."""
    ext = os.path.splitext(path)[1].lower()
    if ext in (".pgm", ".ppm", ".pnm"):
        return read_pnm(path)
    try:
        ph = tk.PhotoImage(master=root, file=path)
        fd, tmp = tempfile.mkstemp(suffix=".ppm")
        os.close(fd)
        try:
            ph.write(tmp, format="ppm")
            return read_pnm(tmp)
        finally:
            os.remove(tmp)
    except tk.TclError:
        pass
    try:  # JPG/BMP: chỉ để GIẢI MÃ file nếu máy có Pillow (không dùng để xử lý)
        from PIL import Image
        im = Image.open(path).convert("L")
        w, h = im.size
        data = list(im.getdata())
        return [data[y * w:(y + 1) * w] for y in range(h)]
    except Exception:
        raise ValueError("Không đọc được ảnh này. Hãy dùng PNG / GIF / PGM / PPM "
                         "(hoặc cài Pillow để mở JPG: pip install pillow).")


class OptionVar:
    """Biến lưu nhãn tiếng Việt của Combobox nhưng đọc ra 'mã' (dễ dùng trong thuật toán)."""

    def __init__(self, options, default, on_change):
        self.options = options
        self.to_label = {c: l for c, l in options}
        self.to_code = {l: c for c, l in options}
        self.var = tk.StringVar(value=self.to_label[default])
        self.var.trace_add("write", lambda *a: on_change())

    def get(self):
        return self.to_code[self.var.get()]

    def set(self, code):
        self.var.set(self.to_label[code])

    def combo(self, parent, width=16):
        return ttk.Combobox(parent, textvariable=self.var, state="readonly", width=width,
                            values=[l for _, l in self.options])


class ImageView:
    """Một khung ảnh: hiển thị, tia chữ thập khi rê chuột, khung bao vùng, vẽ tay."""

    def __init__(self, parent, app, title):
        self.app = app
        self.frame = ttk.LabelFrame(parent, text=title)
        self.canvas = tk.Canvas(self.frame, highlightthickness=0, bg="#0f172a", cursor="crosshair")
        self.canvas.pack(padx=3, pady=3)
        self.photo = None
        self.zoom = 1
        self.w = 0
        self.h = 0
        self.canvas.bind("<Motion>", self._motion)
        self.canvas.bind("<Leave>", lambda e: app.on_leave())

    def set_title(self, text):
        self.frame.configure(text=text)

    def show_data(self, data, w, h, zoom):
        ph = tk.PhotoImage(master=self.canvas, data=data)
        if zoom > 1:
            ph = ph.zoom(zoom, zoom)
        self.photo = ph
        self.w, self.h, self.zoom = w, h, zoom
        self.canvas.configure(width=w * zoom, height=h * zoom)
        self.canvas.delete("all")
        self.canvas.create_image(0, 0, image=ph, anchor="nw")

    def show_gray(self, img, zoom):
        h, w = image_size(img)
        self.show_data(gray_to_pgm(img), w, h, zoom)

    def show_rgb(self, rows, zoom):
        h, w = image_size(rows)
        self.show_data(rgb_to_ppm(rows), w, h, zoom)

    def draw_boxes(self, boxes):
        z = self.zoom
        for (rid, x0, y0, x1, y1) in boxes:
            self.canvas.create_rectangle(x0 * z, y0 * z, (x1 + 1) * z, (y1 + 1) * z,
                                         outline="white", tags="box")
            ty = y0 * z - 12 if y0 * z >= 14 else y0 * z + 2
            self.canvas.create_text(x0 * z + 2, ty, text="#%d" % rid, anchor="nw",
                                    fill="white", font=("Courier", 9, "bold"), tags="box")

    def draw_vline(self, x):
        self.canvas.delete("divider")
        self.canvas.create_line(x * self.zoom, 0, x * self.zoom, self.h * self.zoom,
                                fill="#2563eb", width=2, tags="divider")

    def draw_cross(self, x, y):
        z = self.zoom
        self.canvas.delete("cross")
        self.canvas.create_line(x * z + z // 2, 0, x * z + z // 2, self.h * z,
                                fill="#3b82f6", tags="cross")
        self.canvas.create_line(0, y * z + z // 2, self.w * z, y * z + z // 2,
                                fill="#3b82f6", tags="cross")

    def clear_cross(self):
        self.canvas.delete("cross")

    def to_pixel(self, e):
        x = max(0, min(self.w - 1, e.x // self.zoom))
        y = max(0, min(self.h - 1, e.y // self.zoom))
        return x, y

    def _motion(self, e):
        if self.w:
            self.app.on_hover(*self.to_pixel(e))


class App:
    def __init__(self, root):
        self.root = root
        root.title("Đề 8 – Lọc Max/Min & Phép toán hình thái (tự cài đặt, không dùng hàm có sẵn)")
        self._silent = True
        self._job = None
        self._rank_cache = None
        self.undo_stack = []
        self.redo_stack = []
        self.rand_map = None
        self.rand_seed = 101
        self.clean = None
        self.base = None
        self.noisy = None
        self.res = None
        self.last_paint = None
        self.custom_image = None
        self.sample_kind = "industrial"
        self.all_views = []

        ch = self.on_param_change
        self.o_sample = OptionVar(SAMPLE_OPTIONS, "industrial", self.on_sample_change)
        self.v_salt = tk.DoubleVar(value=2.5)
        self.v_pepper = tk.DoubleVar(value=2.0)
        self.v_holes = tk.BooleanVar(value=True)
        self.o_rank = OptionVar(RANK_OPTIONS, "min", ch)
        self.o_rsize = OptionVar(SIZE_OPTIONS, 3, ch)
        self.o_rshape = OptionVar(SHAPE_OPTIONS, "square", ch)
        self.o_domain = OptionVar(DOMAIN_OPTIONS, "binary", ch)
        self.v_otsu = tk.BooleanVar(value=True)
        self.v_thr = tk.IntVar(value=128)
        self.o_morph = OptionVar(MORPH_OPTIONS, "closing", ch)
        self.o_msize = OptionVar(SIZE_OPTIONS, 5, ch)
        self.o_mshape = OptionVar(SHAPE_OPTIONS, "disk", ch)
        self.o_iter = OptionVar(ITER_OPTIONS, 1, ch)
        self.o_tool = OptionVar(TOOL_OPTIONS, "view", lambda: None)
        self.v_brush = tk.IntVar(value=5)
        self.o_zoom = OptionVar(ZOOM_OPTIONS, "auto", self.on_zoom_change)
        self.v_auto = tk.BooleanVar(value=True)
        self.v_split = tk.DoubleVar(value=50)
        self.v_boxes = tk.BooleanVar(value=True)
        self.v_otsu.trace_add("write", lambda *a: ch())
        self.v_thr.trace_add("write", lambda *a: ch())
        self.v_salt.trace_add("write", lambda *a: self.on_noise_change())
        self.v_pepper.trace_add("write", lambda *a: self.on_noise_change())
        self.v_holes.trace_add("write", lambda *a: self.on_sample_change())
        self.v_boxes.trace_add("write", lambda *a: self.refresh_views())

        self.build_layout()
        root.bind("<Control-z>", lambda e: self.undo())
        root.bind("<Control-y>", lambda e: self.redo())
        self.load_sample()
        self._silent = False
        self.recompute()

    # ------------------------------------------------------------------ giao diện
    def build_layout(self):
        root = self.root
        root.columnconfigure(1, weight=1)
        root.rowconfigure(0, weight=1)

        # --- Cột trái có thanh cuộn
        left = ttk.Frame(root)
        left.grid(row=0, column=0, sticky="ns")
        cv = tk.Canvas(left, width=372, highlightthickness=0)
        sb = ttk.Scrollbar(left, orient="vertical", command=cv.yview)
        cv.configure(yscrollcommand=sb.set)
        sb.pack(side="right", fill="y")
        cv.pack(side="left", fill="both", expand=True)
        panel = ttk.Frame(cv)
        cv.create_window((0, 0), window=panel, anchor="nw")
        panel.bind("<Configure>", lambda e: cv.configure(scrollregion=cv.bbox("all")))
        cv.bind("<Enter>", lambda e: cv.bind_all("<MouseWheel>", lambda ev: cv.yview_scroll(int(-ev.delta / 120) or (-1 if ev.delta > 0 else 1), "units")))
        cv.bind("<Leave>", lambda e: cv.unbind_all("<MouseWheel>"))

        def box(title):
            f = ttk.LabelFrame(panel, text=title)
            f.pack(fill="x", padx=6, pady=4)
            return f

        def row(parent, text, widget_factory):
            r = ttk.Frame(parent)
            r.pack(fill="x", padx=4, pady=2)
            ttk.Label(r, text=text, width=13).pack(side="left")
            w = widget_factory(r)
            w.pack(side="left", fill="x", expand=True)
            return w

        f = box("0. Cấu hình nhanh")
        grid = ttk.Frame(f)
        grid.pack(fill="x", padx=4, pady=3)
        names = (("Khử muối: Min + Mở", "salt"), ("Lấp khuyết: Max + Đóng", "pepper"),
                 ("Làm sạch kép: Mở → Đóng", "dual"), ("Đặt lại tham số", "reset"))
        for i, (text, name) in enumerate(names):
            ttk.Button(grid, text=text, command=lambda n=name: self.preset(n)).grid(
                row=i // 2, column=i % 2, sticky="ew", padx=1, pady=1)
        grid.columnconfigure(0, weight=1)
        grid.columnconfigure(1, weight=1)

        f = box("1. Ảnh đầu vào & nhiễu")
        ttk.Button(f, text="📂 Mở ảnh của bạn… (PNG/GIF/PGM/PPM)", command=self.open_image).pack(
            fill="x", padx=4, pady=3)
        row(f, "Ảnh mẫu", lambda p: self.o_sample.combo(p, 24))
        self.chk_holes = ttk.Checkbutton(f, text="Chèn lỗ khuyết & vết nứt (ảnh mẫu)", variable=self.v_holes)
        self.chk_holes.pack(anchor="w", padx=4)
        row(f, "Nhiễu muối %", lambda p: tk.Scale(p, from_=0, to=10, resolution=0.5, orient="horizontal",
                                                  variable=self.v_salt, length=150))
        row(f, "Nhiễu tiêu %", lambda p: tk.Scale(p, from_=0, to=10, resolution=0.5, orient="horizontal",
                                                  variable=self.v_pepper, length=150))
        ttk.Button(f, text="🎲 Tạo lại nhiễu (hạt giống mới)", command=self.new_noise).pack(
            fill="x", padx=4, pady=3)

        f = box("2. Bộ lọc Max / Min (giai đoạn 1)")
        row(f, "Loại lọc", lambda p: self.o_rank.combo(p))
        row(f, "Cửa sổ", lambda p: self.o_rsize.combo(p))
        row(f, "Hình dạng", lambda p: self.o_rshape.combo(p))

        f = box("3. Phép toán hình thái (giai đoạn 2)")
        row(f, "Miền xử lý", lambda p: self.o_domain.combo(p))
        ttk.Checkbutton(f, text="Ngưỡng tự động (Otsu)", variable=self.v_otsu).pack(anchor="w", padx=4)
        self.scale_thr = row(f, "Ngưỡng", lambda p: tk.Scale(p, from_=1, to=254, orient="horizontal",
                                                              variable=self.v_thr, length=150))
        row(f, "Phép toán", lambda p: self.o_morph.combo(p))
        row(f, "Phần tử B", lambda p: self.o_msize.combo(p))
        row(f, "Hình dạng B", lambda p: self.o_mshape.combo(p))
        row(f, "Số lần lặp", lambda p: self.o_iter.combo(p))

        f = box("4. Chỉnh sửa ảnh bằng tay")
        row(f, "Công cụ", lambda p: self.o_tool.combo(p))
        row(f, "Cỡ cọ (px)", lambda p: tk.Scale(p, from_=1, to=21, orient="horizontal",
                                                  variable=self.v_brush, length=150))
        r = ttk.Frame(f)
        r.pack(fill="x", padx=4, pady=3)
        ttk.Button(r, text="↶ Hoàn tác", command=self.undo).pack(side="left", expand=True, fill="x")
        ttk.Button(r, text="↷ Làm lại", command=self.redo).pack(side="left", expand=True, fill="x")
        ttk.Button(f, text="Khôi phục ảnh ban đầu", command=self.restore_original).pack(
            fill="x", padx=4, pady=2)
        ttk.Label(f, text="Chọn công cụ vẽ rồi kéo chuột trên khung\n“1. Ảnh gốc” (tab Tổng quan).",
                  foreground="#64748b").pack(anchor="w", padx=4, pady=2)

        f = box("5. Hiển thị & xuất kết quả")
        row(f, "Phóng to", lambda p: self.o_zoom.combo(p))
        ttk.Checkbutton(f, text="Hiện khung bao & mã vùng", variable=self.v_boxes).pack(anchor="w", padx=4)
        ttk.Checkbutton(f, text="Tự động cập nhật khi đổi tham số", variable=self.v_auto).pack(
            anchor="w", padx=4)
        ttk.Button(f, text="▶ Áp dụng ngay", command=self.recompute).pack(fill="x", padx=4, pady=2)
        ttk.Button(f, text="💾 Lưu ảnh kết quả…", command=self.save_result).pack(fill="x", padx=4, pady=2)
        ttk.Button(f, text="📝 Lưu bảng thống kê (.txt)", command=self.save_stats).pack(
            fill="x", padx=4, pady=2)

        # --- Cột phải: các tab
        right = ttk.Frame(root)
        right.grid(row=0, column=1, sticky="nsew")
        right.rowconfigure(0, weight=1)
        right.columnconfigure(0, weight=1)
        self.nb = ttk.Notebook(right)
        self.nb.grid(row=0, column=0, sticky="nsew")

        t1 = ttk.Frame(self.nb)
        self.nb.add(t1, text="Tổng quan 4 bước")
        self.v_orig = ImageView(t1, self, "1. Ảnh gốc (có nhiễu)")
        self.v_mid = ImageView(t1, self, "2. Sau lọc Max/Min")
        self.v_fin = ImageView(t1, self, "3. Kết quả hình thái")
        self.v_diff = ImageView(t1, self, "4. Sai khác (Đỏ: xóa | Xanh: lấp)")
        for i, v in enumerate((self.v_orig, self.v_mid, self.v_fin, self.v_diff)):
            v.frame.grid(row=i // 2, column=i % 2, padx=4, pady=4, sticky="n")
        self.v_orig.canvas.bind("<ButtonPress-1>", self.paint_press)
        self.v_orig.canvas.bind("<B1-Motion>", self.paint_drag)
        self.v_orig.canvas.bind("<ButtonRelease-1>", self.paint_release)

        t2 = ttk.Frame(self.nb)
        self.nb.add(t2, text="Đối chiếu kéo thanh")
        self.v_split = ImageView(t2, self, "Trái: ảnh gốc | Phải: kết quả")
        self.v_split.frame.pack(padx=4, pady=4)
        ttk.Scale(t2, from_=2, to=98, variable=self.v_split_ratio(), command=lambda v: self.refresh_split(),
                  length=500).pack(pady=4)

        t3 = ttk.Frame(self.nb)
        self.nb.add(t3, text="Vùng đối tượng")
        self.v_reg_b = ImageView(t3, self, "Trước xử lý")
        self.v_reg_a = ImageView(t3, self, "Sau xử lý")
        self.v_reg_b.frame.grid(row=0, column=0, padx=4, pady=4, sticky="n")
        self.v_reg_a.frame.grid(row=0, column=1, padx=4, pady=4, sticky="n")

        t4 = ttk.Frame(self.nb)
        self.nb.add(t4, text="Thống kê")
        self.txt = tk.Text(t4, font=("Courier", 10), wrap="none", height=30)
        ys = ttk.Scrollbar(t4, orient="vertical", command=self.txt.yview)
        self.txt.configure(yscrollcommand=ys.set)
        ys.pack(side="right", fill="y")
        self.txt.pack(fill="both", expand=True)

        self.all_views = [self.v_orig, self.v_mid, self.v_fin, self.v_diff, self.v_split,
                          self.v_reg_b, self.v_reg_a]

        # --- Thanh trạng thái
        bar = ttk.Frame(root)
        bar.grid(row=1, column=0, columnspan=2, sticky="ew")
        self.lbl_hover = ttk.Label(bar, text="Rê chuột lên ảnh để xem giá trị điểm ảnh & lân cận 3×3",
                                   font=("Courier", 10))
        self.lbl_hover.pack(side="left", padx=6, pady=2)
        self.lbl_status = ttk.Label(bar, text="")
        self.lbl_status.pack(side="right", padx=6)

    def v_split_ratio(self):
        self._split_var = tk.DoubleVar(value=50)
        return self._split_var

    # ------------------------------------------------------------------ dữ liệu ảnh
    def load_sample(self):
        self.custom_image = None
        self.clean, self.base = make_sample(self.o_sample.get(), self.v_holes.get())
        self.sample_kind = self.o_sample.get()
        self.rand_map = None
        self.undo_stack, self.redo_stack = [], []
        self.rebuild_noisy()

    def on_sample_change(self):
        if self._silent:
            return
        self.load_sample()
        self.chk_holes.state(["!disabled"])
        self.schedule()

    def rebuild_noisy(self):
        h, w = image_size(self.base)
        if self.rand_map is None or len(self.rand_map) != h or len(self.rand_map[0]) != w:
            rng = SimpleRandom(self.rand_seed)
            self.rand_map = [[rng.random() for _ in range(w)] for _ in range(h)]
        s = self.v_salt.get() / 100.0
        p = self.v_pepper.get() / 100.0
        self.noisy = [[255 if r < s else (0 if r < s + p else v) for r, v in zip(rr, row)]
                      for rr, row in zip(self.rand_map, self.base)]
        self._rank_cache = None

    def on_noise_change(self):
        if self._silent:
            return
        self.rebuild_noisy()
        self.schedule()

    def new_noise(self):
        self.rand_seed = (self.rand_seed * 1103515245 + 12345) & 0x7FFFFFFF
        self.rand_map = None
        self.rebuild_noisy()
        self.schedule(50)

    def open_image(self):
        path = filedialog.askopenfilename(
            title="Chọn ảnh", filetypes=[("Ảnh", "*.png *.gif *.pgm *.ppm *.pnm *.jpg *.jpeg *.bmp"),
                                         ("Tất cả", "*.*")])
        if not path:
            return
        try:
            img = load_image_file(path, self.root)
            if len(img[0]) == 0:
                raise ValueError("Ảnh rỗng.")
        except Exception as ex:
            messagebox.showerror("Không mở được ảnh", str(ex))
            return
        h, w = image_size(img)
        scale = min(1.0, MAX_W / w, MAX_H / h)
        if scale < 1.0:
            img = resize_nearest(img, max(16, int(w * scale)), max(16, int(h * scale)))
        self._silent = True
        self.custom_image = img
        self.clean = None
        self.base = copy_image(img)
        self.rand_map = None
        self.undo_stack, self.redo_stack = [], []
        self.v_salt.set(0.0)
        self.v_pepper.set(0.0)
        self._silent = False
        self.chk_holes.state(["disabled"])
        self.rebuild_noisy()
        self.lbl_status.configure(text="Đã mở: %s (%dx%d). Dùng thanh nhiễu để thêm muối/tiêu."
                                       % (os.path.basename(path), len(img[0]), len(img)))
        self.recompute()

    def restore_original(self):
        self.push_undo()
        if self.custom_image is not None:
            self.base = copy_image(self.custom_image)
        else:
            _, self.base = make_sample(self.sample_kind, self.v_holes.get())
        self.rebuild_noisy()
        self.schedule(50)

    # ------------------------------------------------------------------ hoàn tác / vẽ tay
    def push_undo(self):
        self.undo_stack.append(copy_image(self.base))
        if len(self.undo_stack) > 30:
            self.undo_stack.pop(0)
        self.redo_stack = []

    def undo(self):
        if not self.undo_stack:
            return
        self.redo_stack.append(copy_image(self.base))
        self.base = self.undo_stack.pop()
        self.rebuild_noisy()
        self.schedule(50)

    def redo(self):
        if not self.redo_stack:
            return
        self.undo_stack.append(copy_image(self.base))
        self.base = self.redo_stack.pop()
        self.rebuild_noisy()
        self.schedule(50)

    def stamp(self, x, y):
        tool = self.o_tool.get()
        value = {"white": 255, "black": 0, "bg": 12}[tool]
        r = self.v_brush.get() / 2.0
        h, w = image_size(self.base)
        ri = int(r)
        for yy in range(max(0, y - ri), min(h - 1, y + ri) + 1):
            for xx in range(max(0, x - ri), min(w - 1, x + ri) + 1):
                if (xx - x) * (xx - x) + (yy - y) * (yy - y) <= r * r + 0.25:
                    self.base[yy][xx] = value
                    self.noisy[yy][xx] = value

    def paint_press(self, e):
        if self.o_tool.get() == "view" or not self.v_orig.w:
            return
        self.push_undo()
        x, y = self.v_orig.to_pixel(e)
        self.last_paint = (x, y)
        self.stamp(x, y)
        self.show_original()

    def paint_drag(self, e):
        if self.o_tool.get() == "view" or self.last_paint is None:
            return
        x, y = self.v_orig.to_pixel(e)
        x0, y0 = self.last_paint
        steps = max(abs(x - x0), abs(y - y0), 1)
        for i in range(1, steps + 1):
            self.stamp(x0 + (x - x0) * i // steps, y0 + (y - y0) * i // steps)
        self.last_paint = (x, y)
        now = time.time()
        if now - getattr(self, "_last_draw", 0) > 0.04:
            self._last_draw = now
            self.show_original()

    def paint_release(self, e):
        if self.last_paint is None:
            return
        self.last_paint = None
        self._rank_cache = None
        self.show_original()
        self.schedule(120)

    # ------------------------------------------------------------------ xử lý chính
    def on_param_change(self):
        if self._silent:
            return
        self.scale_thr.configure(state="disabled" if self.v_otsu.get() else "normal")
        self.schedule()

    def on_zoom_change(self):
        if self.res is not None and not self._silent:
            self.refresh_views()

    def schedule(self, delay=250):
        if not self.v_auto.get() and delay == 250:
            return
        if self._job is not None:
            self.root.after_cancel(self._job)
        self._job = self.root.after(delay, self.recompute)

    def recompute(self):
        if self._job is not None:
            self.root.after_cancel(self._job)
            self._job = None
        self.lbl_status.configure(text="Đang xử lý…")
        self.root.update_idletasks()
        t0 = time.time()
        noisy = self.noisy
        rank_mode = self.o_rank.get()
        rank_key = (rank_mode, self.o_rsize.get(), self.o_rshape.get())
        if self._rank_cache is not None and self._rank_cache[0] is noisy and self._rank_cache[1] == rank_key:
            after_rank = self._rank_cache[2]
        else:
            kernel = create_kernel(self.o_rsize.get(), self.o_rshape.get())
            after_rank = apply_rank_pipeline(noisy, rank_mode, kernel)
            self._rank_cache = (noisy, rank_key, after_rank)

        otsu_t = otsu_threshold(noisy)
        if self.v_otsu.get():
            thr = otsu_t
            self._silent = True
            self.v_thr.set(thr)
            self._silent = False
        else:
            thr = self.v_thr.get()
        self.scale_thr.configure(state="disabled" if self.v_otsu.get() else "normal")

        domain = self.o_domain.get()
        stage2 = threshold_image(after_rank, thr) if domain == "binary" else after_rank
        mkernel = create_kernel(self.o_msize.get(), self.o_mshape.get())
        final = apply_morphology(stage2, self.o_morph.get(), mkernel, self.o_iter.get())
        before_mask = threshold_image(noisy, thr)
        after_mask = final if domain == "binary" else threshold_image(final, thr)

        st_b = analyze_regions(before_mask, NOISE_AREA)
        st_a = analyze_regions(after_mask, NOISE_AREA)
        removed = added = kept = 0
        for rb, ra in zip(before_mask, after_mask):
            for b, a in zip(rb, ra):
                if b and a:
                    kept += 1
                elif b:
                    removed += 1
                elif a:
                    added += 1
        iou_before = iou_after = None
        if self.clean is not None and image_size(self.clean) == image_size(noisy):
            cm = threshold_image(self.clean, 128)
            iou_before = compute_iou(cm, before_mask)
            iou_after = compute_iou(cm, after_mask)

        self.res = {"mid": after_rank, "final": final, "bmask": before_mask, "amask": after_mask,
                    "st_b": st_b, "st_a": st_a, "removed": removed, "added": added, "kept": kept,
                    "thr": thr, "otsu": otsu_t, "iou_b": iou_before, "iou_a": iou_after}
        self.refresh_views()
        self.lbl_status.configure(text="Xong trong %.2f giây" % (time.time() - t0))

    # ------------------------------------------------------------------ hiển thị
    def zooms(self):
        h, w = image_size(self.noisy)
        zo = max(1, min(2, 400 // w))
        sel = self.o_zoom.get()
        zs = max(1, min(3, 760 // w)) if sel == "auto" else sel
        zr = max(1, min(3, 560 // w)) if sel == "auto" else min(sel, max(1, 560 // w))
        return zo, zs, zr

    def show_original(self):
        zo = self.zooms()[0]
        self.v_orig.show_gray(self.noisy, zo)

    def refresh_views(self):
        if self.res is None or self.noisy is None:
            return
        r = self.res
        zo, zs, zr = self.zooms()
        self.v_orig.show_gray(self.noisy, zo)
        self.v_mid.show_gray(r["mid"], zo)
        self.v_fin.show_gray(r["final"], zo)
        self.v_diff.show_rgb(build_diff_map(r["bmask"], r["amask"]), zo)
        self.v_orig.set_title("1. Ảnh gốc (%d vùng)" % r["st_b"]["total_regions"])
        self.v_mid.set_title("2. Sau lọc %s %dx%d" % (self.o_rank.get().upper(), self.o_rsize.get(), self.o_rsize.get())
                             if self.o_rank.get() != "none" else "2. Bỏ qua lọc Max/Min")
        self.v_fin.set_title("3. Kết quả hình thái (%d vùng)" % r["st_a"]["total_regions"])
        self.refresh_split()
        self.show_regions(self.v_reg_b, r["st_b"], zr, "Trước xử lý")
        self.show_regions(self.v_reg_a, r["st_a"], zr, "Sau xử lý")
        self.fill_stats()

    def refresh_split(self):
        if self.res is None:
            return
        zs = self.zooms()[1]
        h, w = image_size(self.noisy)
        sx = int(w * self._split_var.get() / 100.0)
        comp = [a[:sx] + b[sx:] for a, b in zip(self.noisy, self.res["final"])]
        self.v_split.show_gray(comp, zs)
        self.v_split.draw_vline(sx)

    def show_regions(self, view, stat, zoom, title):
        labels = stat["labels"]
        regions = stat["regions"]
        colors = [b"\x0f\x17\x2a"]
        for reg in regions:
            if reg["area"] <= NOISE_AREA:
                colors.append(bytes((244, 63, 94)))
            else:
                colors.append(bytes(PALETTE[(reg["id"] - 1) % len(PALETTE)]))
        h, w = image_size(labels)
        data = b"P6 %d %d 255\n" % (w, h) + b"".join([colors[l] for row in labels for l in row])
        view.show_data(data, w, h, zoom)
        view.set_title("%s: %d vùng (%d hạt nhiễu ≤ %dpx)" % (
            title, stat["total_regions"], stat["noise_specks"], NOISE_AREA))
        if self.v_boxes.get():
            boxes = {}
            for y, row in enumerate(labels):
                for x, l in enumerate(row):
                    if l:
                        b = boxes.get(l)
                        if b is None:
                            boxes[l] = [x, y, x, y]
                        else:
                            if x < b[0]:
                                b[0] = x
                            if x > b[2]:
                                b[2] = x
                            b[3] = y
            big = [(l, b[0], b[1], b[2], b[3]) for l, b in boxes.items()
                   if regions[l - 1]["area"] > NOISE_AREA]
            view.draw_boxes(big)

    def fill_stats(self):
        r = self.res
        sb, sa = r["st_b"], r["st_a"]
        L = []
        L.append("=== THỐNG KÊ VÙNG ĐỐI TƯỢNG (trước -> sau xử lý) ===")
        L.append("Ngưỡng nhị phân áp dụng : %d   (Otsu = %d)" % (r["thr"], r["otsu"]))
        L.append("Số vùng liên thông      : %d -> %d" % (sb["total_regions"], sa["total_regions"]))
        L.append("Đối tượng chính (>%dpx) : %d -> %d" % (NOISE_AREA, sb["main_objects"], sa["main_objects"]))
        L.append("Hạt nhiễu nhỏ (<=%dpx)  : %d -> %d" % (NOISE_AREA, sb["noise_specks"], sa["noise_specks"]))
        L.append("Tổng diện tích (px)     : %d -> %d  (%+d)" % (
            sb["total_fg_area"], sa["total_fg_area"], sa["total_fg_area"] - sb["total_fg_area"]))
        L.append("Số lỗ khuyết bên trong  : %d -> %d" % (sb["holes"], sa["holes"]))
        L.append("Điểm ảnh bị xóa / được lấp / giữ nguyên : %d / %d / %d" % (r["removed"], r["added"], r["kept"]))
        if r["iou_a"] is not None:
            L.append("Độ khớp IoU với ảnh sạch : %.2f%% -> %.2f%%" % (r["iou_b"], r["iou_a"]))
        L.append("")
        for title, st in (("VÙNG ĐỐI TƯỢNG CHÍNH TRƯỚC XỬ LÝ", sb), ("VÙNG ĐỐI TƯỢNG CHÍNH SAU XỬ LÝ", sa)):
            L.append("--- %s ---" % title)
            L.append("%5s %10s %6s %14s" % ("Mã", "Diện tích", "Lỗ", "Tâm (cx, cy)"))
            big = [g for g in st["regions"] if g["area"] > NOISE_AREA]
            big.sort(key=lambda g: -g["area"])
            for g in big[:25]:
                L.append("%5s %10d %6d %14s" % ("#%d" % g["id"], g["area"], g["holes"],
                                                 "(%.0f, %.0f)" % (g["cx"], g["cy"])))
            if not big:
                L.append("(không có)")
            L.append("")
        self.txt.configure(state="normal")
        self.txt.delete("1.0", "end")
        self.txt.insert("1.0", "\n".join(L))
        self.txt.configure(state="disabled")
        self._stats_text = "\n".join(L)

    # ------------------------------------------------------------------ rê chuột
    def on_hover(self, x, y):
        if self.res is None:
            return
        for v in self.all_views:
            if v.w:
                v.draw_cross(x, y)
        h, w = image_size(self.noisy)
        lines = []
        for dy in (-1, 0, 1):
            cells = []
            for dx in (-1, 0, 1):
                cx = max(0, min(w - 1, x + dx))
                cy = max(0, min(h - 1, y + dy))
                cells.append("%3d" % self.noisy[cy][cx])
            lines.append(" ".join(cells))
        self.lbl_hover.configure(
            text="(x=%3d, y=%3d) Gốc=%3d  Sau lọc=%3d  Kết quả=%3d | 3x3 gốc: %s" % (
                x, y, self.noisy[y][x], self.res["mid"][y][x], self.res["final"][y][x], " / ".join(lines)))

    def on_leave(self):
        for v in self.all_views:
            v.clear_cross()

    # ------------------------------------------------------------------ preset / lưu
    def preset(self, name):
        self._silent = True
        if name == "salt":
            self.o_rank.set("min"); self.o_rsize.set(3); self.o_rshape.set("square")
            self.o_domain.set("binary"); self.v_otsu.set(True)
            self.o_morph.set("opening"); self.o_msize.set(3); self.o_mshape.set("disk"); self.o_iter.set(1)
        elif name == "pepper":
            self.o_rank.set("max"); self.o_rsize.set(3); self.o_rshape.set("square")
            self.o_domain.set("binary"); self.v_otsu.set(True)
            self.o_morph.set("closing"); self.o_msize.set(5); self.o_mshape.set("disk"); self.o_iter.set(1)
        elif name == "dual":
            self.o_rank.set("min"); self.o_rsize.set(3); self.o_rshape.set("cross")
            self.o_domain.set("binary"); self.v_otsu.set(True)
            self.o_morph.set("open-close"); self.o_msize.set(5); self.o_mshape.set("disk"); self.o_iter.set(1)
        else:
            self.o_rank.set("none"); self.o_morph.set("none"); self.o_domain.set("grayscale")
        self._silent = False
        self.recompute()

    def save_result(self):
        if self.res is None:
            return
        path = filedialog.asksaveasfilename(
            title="Lưu ảnh kết quả", defaultextension=".png",
            filetypes=[("PNG", "*.png"), ("PGM", "*.pgm")])
        if not path:
            return
        try:
            if path.lower().endswith(".pgm"):
                write_pgm(path, self.res["final"])
            else:
                ph = tk.PhotoImage(master=self.root, data=gray_to_pgm(self.res["final"]))
                ph.write(path, format="png")
            self.lbl_status.configure(text="Đã lưu: " + path)
        except Exception as ex:
            messagebox.showerror("Không lưu được", str(ex))

    def save_stats(self):
        path = filedialog.asksaveasfilename(title="Lưu thống kê", defaultextension=".txt",
                                            filetypes=[("Văn bản", "*.txt")])
        if path:
            with open(path, "w", encoding="utf-8") as f:
                f.write(getattr(self, "_stats_text", ""))
            self.lbl_status.configure(text="Đã lưu: " + path)


def main():
    root = tk.Tk()
    root.geometry("1400x860")
    root.minsize(1000, 640)
    try:
        ttk.Style().theme_use("clam")
    except tk.TclError:
        pass
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()