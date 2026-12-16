# Đề 8: Xử lý ảnh bằng bộ lọc Max, Min và các phép toán hình thái
(Tự cài đặt thuật toán, không dùng hàm xử lý ảnh có sẵn)

Có 2 phần, chạy độc lập: **file Python** (nộp bài) và **Web app MorphoLab** (trực quan hóa).

---

## A. Chạy file Python `xu_ly_anh_max_min_hinh_thai.py`

**Yêu cầu:** Python 3.9 trở lên.

1. *(Tùy chọn)* Cài matplotlib để hiển thị 4 khung ảnh:
   ```bash
   pip install matplotlib
   ```
   Không cài cũng chạy được: chương trình tự ghi 4 file `1_anh_goc.pgm`, `2_sau_loc.pgm`, `3_sau_hinh_thai.pgm`, `4_sai_khac.ppm` vào thư mục hiện tại.
2. Mở Terminal / Command Prompt tại thư mục chứa file `.py`, chạy:
   ```bash
   python xu_ly_anh_max_min_hinh_thai.py
   ```
   (Trên Mac/Linux nếu lỗi thì dùng `python3`.)
3. Kết quả:
   - Terminal in bảng thống kê: số vùng liên thông, đối tượng chính, hạt nhiễu, tổng diện tích, số lỗ khuyết (trước → sau) và IoU.
   - Cửa sổ matplotlib hiện 4 khung: Ảnh gốc, Sau lọc Max/Min, Sau Hình thái, Bản đồ sai khác.
4. **Dùng ảnh riêng:** mở file, trong hàm `main()` gán đường dẫn ảnh `.pgm` hoặc `.ppm` cho biến `IMAGE_PATH`, ví dụ `IMAGE_PATH = "anh.pgm"`.
5. **Đổi tham số** (loại lọc, kích thước, hình dạng, phép hình thái, số lần lặp): sửa các biến `rank_mode`, `rank_kernel`, `morph_op`, `morph_kernel`, `morph_iterations` trong `main()`. Hoặc cấu hình trên web rồi bấm **Xuất file code bài** để tải file `.py` khớp tham số.

Giá trị hợp lệ:
- `rank_mode`: `none`, `min`, `max`, `min-max`, `max-min`
- `morph_op`: `none`, `erosion`, `dilation`, `opening`, `closing`, `open-close`, `close-open`
- hình dạng kernel: `square`, `cross`, `disk`

**Lỗi thường gặp**
- `python` không nhận lệnh: thử `python3`, hoặc cài Python từ python.org và tích "Add to PATH".
- Không hiện cửa sổ ảnh: kiểm tra đã `pip install matplotlib`, hoặc xem 4 file ảnh được ghi ra.

---

## B. Chạy Web app MorphoLab

**Yêu cầu:** Node.js 18 trở lên (kèm `npm`).

1. Giải nén dự án, mở Terminal tại thư mục `XLA&TGMT`.
2. Cài thư viện và chạy:
   ```bash
   npm install
   npm run dev
   ```
3. Mở trình duyệt tại `http://localhost:3000` (hoặc địa chỉ Terminal in ra).
4. Đóng gói bản tĩnh (tùy chọn): `npm run build`, kết quả nằm trong thư mục `dist`.

**Cách dùng nhanh:** chọn mẫu ảnh hoặc **Tải ảnh lên** → chỉnh nhiễu muối/tiêu → chọn bộ lọc Max/Min và phép hình thái → xem 4 tab so sánh → **Xuất ảnh PNG** hoặc **Xuất file code bài**.

**Lỗi thường gặp**
- `ERESOLVE` khi `npm install`: dùng đúng bản `package.json` đã sửa (esbuild `^0.28.0`).
- Cổng 3000 bị chiếm: tắt chương trình đang dùng cổng đó hoặc đổi cổng trong `package.json`.
