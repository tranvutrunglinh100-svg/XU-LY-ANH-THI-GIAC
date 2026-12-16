# MorphoLab — Xử lý ảnh bằng bộ lọc Max, Min và Phép toán Hình thái học

Ứng dụng trực quan hóa và thực nghiệm cài đặt bộ lọc **Max / Min** kết hợp các phép toán hình thái học (**Co, Giãn, Mở, Đóng**) để xử lý nhiễu muối tiêu, lấp vùng khuyết nhỏ và phân tích sự thay đổi của các vùng đối tượng.

## 1. Cách chạy ứng dụng Web (React + TypeScript)

### Yêu cầu môi trường
- **Node.js** phiên bản `18.0` trở lên (đi kèm `npm`)

### Các bước chạy trên máy cá nhân
1. Giải nén file `morpholab-source-code.zip` vào một thư mục bất kỳ.
2. Mở Terminal / Command Prompt tại thư mục vừa giải nén và cài đặt thư viện:
   ```bash
   npm install
   ```
3. Khởi động máy chủ phát triển:
   ```bash
   npm run dev
   ```
4. Mở trình duyệt và truy cập địa chỉ hiển thị trên màn hình (mặc định `http://localhost:5173` hoặc `http://localhost:3000`).
5. *(Tùy chọn)* Đóng gói bản build tĩnh để triển khai:
   ```bash
   npm run build
   ```

## 2. Cách chạy file code Python (`xu_ly_anh_max_min_hinh_thai.py`)

### Yêu cầu môi trường
- **Python** phiên bản `3.9` trở lên

### Các bước thực hiện
1. *(Tùy chọn)* Cài matplotlib để hiển thị ảnh. Toàn bộ thuật toán đã được tự cài đặt bằng Python thuần (không dùng `cv2`, `numpy`, `scipy`); nếu không có matplotlib, chương trình tự ghi 4 ảnh `.pgm` / `.ppm`:
   ```bash
   pip install matplotlib
   ```
2. Chạy file code bài tập:
   ```bash
   python xu_ly_anh_max_min_hinh_thai.py
   ```
3. Kết quả:
   - Cửa sổ terminal in ra bảng thống kê vùng đối tượng (số vùng liên thông, đối tượng chính, hạt nhiễu nhỏ, diện tích foreground, số lỗ khuyết trước/sau và chỉ số IoU).
   - Cửa sổ đồ họa `matplotlib` hiển thị 4 khung so sánh: Ảnh gốc, Sau lọc Max/Min, Sau Hình thái học và Bản đồ sai khác.
4. *(Tùy chọn)* Chạy với ảnh của riêng bạn:
   - Mở file `xu_ly_anh_max_min_hinh_thai.py`, gán đường dẫn ảnh `.pgm` / `.ppm` cho biến `IMAGE_PATH` trong hàm `main()`.
