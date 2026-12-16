import React from 'react';

export const TheorySection: React.FC = () => {
  return (
    <section id="theory" className="space-y-6 pt-4">
      <div className="border-b border-slate-200 pb-3">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Cơ sở toán học &amp; Nguyên lý kết hợp
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Tóm tắt công thức bộ lọc thứ tự cực trị (Max/Min) và bốn phép toán hình thái học cơ bản.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <article className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            01. Bộ lọc Min &amp; Bộ lọc Max
          </h3>
          <p className="text-xs leading-relaxed text-slate-600">
            Với cửa sổ lân cận <span className="font-mono">S(x,y)</span>, bộ lọc{' '}
            <strong>Min</strong> gán pixel tâm bằng giá trị nhỏ nhất trong vùng lân cận, giúp loại
            bỏ các điểm sáng đơn lẻ (nhiễu muối). Ngược lại, bộ lọc <strong>Max</strong> chọn giá
            trị lớn nhất để xóa nhiễu tối (nhiễu tiêu) và làm đầy vết rỗ nhỏ.
          </p>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800 space-y-1">
            <div>f_min(x,y) = min &#123; g(s,t) | (s,t) ∈ S_xy &#125;</div>
            <div>f_max(x,y) = max &#123; g(s,t) | (s,t) ∈ S_xy &#125;</div>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            02. Phép Co (Erosion) &amp; Giãn (Dilation)
          </h3>
          <p className="text-xs leading-relaxed text-slate-600">
            Dùng phần tử cấu trúc <span className="font-mono">B</span> quét qua ảnh{' '}
            <span className="font-mono">A</span>. Phép <strong>Co</strong> thu hẹp biên đối tượng
            và xóa chi tiết nhỏ hơn <span className="font-mono">B</span>. Phép <strong>Giãn</strong>{' '}
            mở rộng biên đối tượng, nối liền các đoạn đứt gãy hẹp.
          </p>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800 space-y-1">
            <div>Co (A ⊖ B): min trong tập B (trên ảnh xám/nhị phân)</div>
            <div>Giãn (A ⊕ B): max trong tập B (trên ảnh xám/nhị phân)</div>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            03. Phép Mở (Opening) &amp; Đóng (Closing)
          </h3>
          <p className="text-xs leading-relaxed text-slate-600">
            <strong>Phép Mở</strong> thực hiện Co trước rồi Giãn sau để làm mượt biên ngoài, tách
            hai đối tượng dính nhẹ và xóa nhiễu sáng mà vẫn bảo toàn diện tích vùng chính.{' '}
            <strong>Phép Đóng</strong> làm ngược lại để lấp lỗ khuyết bên trong đối tượng.
          </p>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800 space-y-1">
            <div>Mở: A ∘ B = (A ⊖ B) ⊕ B</div>
            <div>Đóng: A • B = (A ⊕ B) ⊖ B</div>
          </div>
        </article>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <article className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            04. Hướng dẫn thực hành trực tiếp trên MorphoLab
          </h3>
          <ol className="text-xs leading-relaxed text-slate-600 space-y-1.5 list-decimal list-inside">
            <li>
              <strong className="text-slate-800">Chọn mẫu ảnh &amp; tạo nhiễu:</strong> Chọn 1 trong 3 mẫu thử hoặc nhấn <span className="font-medium text-slate-800">Tải ảnh lên</span>, điều chỉnh tỷ lệ nhiễu muối, nhiễu tiêu và lỗ khuyết.
            </li>
            <li>
              <strong className="text-slate-800">Cấu hình Bộ lọc Max / Min:</strong> Chọn <span className="font-mono text-slate-800">Min</span> để xóa nhiễu muối trắng hoặc <span className="font-mono text-slate-800">Max</span> để xóa nhiễu tiêu đen cùng kích thước cửa sổ.
            </li>
            <li>
              <strong className="text-slate-800">Kết hợp Hình thái học:</strong> Chọn <span className="font-medium text-slate-800">Mở (Opening)</span>, <span className="font-medium text-slate-800">Đóng (Closing)</span> hoặc <span className="font-medium text-slate-800">Mở → Đóng</span> để làm sạch vùng biên và lấp lỗ rỗ.
            </li>
            <li>
              <strong className="text-slate-800">Đối chiếu &amp; Xuất kết quả:</strong> Chuyển giữa 4 tab quan sát, di chuột soi ma trận lân cận 3×3, đọc bảng biến đổi vùng đối tượng và tải ảnh PNG hoặc file code.
            </li>
          </ol>
        </article>

        <article className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            05. Cách chạy file code bài trên máy cá nhân
          </h3>
          <div className="space-y-2.5 text-xs text-slate-600">
            <div>
              <div className="font-medium text-slate-800 mb-1">
                A. Chạy file Script Python (.py) — Python 3.9+
              </div>
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded font-mono text-[11px] overflow-x-auto">
                <code>{`pip install matplotlib   # tùy chọn, chỉ để hiển thị\npython xu_ly_anh_max_min_hinh_thai.py`}</code>
              </pre>
            </div>
            <div>
              <div className="font-medium text-slate-800 mb-1">
                B. Chạy toàn bộ Web App (.zip) — Node.js 18+
              </div>
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded font-mono text-[11px] overflow-x-auto">
                <code>{`npm install\nnpm run dev`}</code>
              </pre>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};
