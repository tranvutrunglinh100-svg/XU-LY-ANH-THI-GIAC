import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Terminal,
  X,
} from 'lucide-react';
import {
  generatePythonExerciseCode,
  PythonExportConfig,
} from '../utils/pythonGenerator';
import { getProjectZipEntries } from '../utils/projectSources';
import { buildZipBlob } from '../utils/zipBuilder';

interface CodeExportModalProps {
  open: boolean;
  onClose: () => void;
  config: PythonExportConfig;
}

export const CodeExportModal: React.FC<CodeExportModalProps> = ({
  open,
  onClose,
  config,
}) => {
  const [activeTab, setActiveTab] = useState<'python' | 'webzip'>('python');
  const [copiedKey, setCopiedKey] = useState<'code' | 'pip' | 'npm' | null>(null);

  const pythonCode = useMemo(() => generatePythonExerciseCode(config), [config]);
  const projectFiles = useMemo(() => getProjectZipEntries(), []);

  if (!open) return null;

  const copyText = async (text: string, key: 'code' | 'pip' | 'npm') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadPython = () => {
    const blob = new Blob([pythonCode], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xu_ly_anh_max_min_hinh_thai.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    const zipBlob = buildZipBlob(projectFiles);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'morpholab-source-code.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  const pipCmd = 'pip install matplotlib   # (tùy chọn, chỉ để hiển thị)\npython xu_ly_anh_max_min_hinh_thai.py';
  const npmCmd = 'npm install\nnpm run dev';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold text-slate-900">
              Xuất file code bài tập &amp; Hướng dẫn cách chạy
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tải xuống script Python đồng bộ tham số hiện tại hoặc gói mã nguồn Web App (.zip) kèm file README.md hướng dẫn chi tiết.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ xuất code"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('python')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'python'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              Script Python (.py)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('webzip')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'webzip'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderArchive className="w-3.5 h-3.5" aria-hidden="true" />
              Toàn bộ Web App (.zip)
            </button>
          </div>

          {activeTab === 'python' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(pythonCode, 'code')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedKey === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Sao chép code
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadPython}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Tải file .py
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Tải mã nguồn (.zip)
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-auto p-5 bg-slate-50 space-y-4">
          {activeTab === 'python' ? (
            <>
              {/* Step-by-step Run Guide for Python */}
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                    Hướng dẫn cách chạy Script Python (Yêu cầu Python 3.9+)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText(pipCmd, 'pip')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'pip' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        Đã chép lệnh
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Chép lệnh chạy
                      </>
                    )}
                  </button>
                </div>

                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                  <li>
                    Nhấn <strong className="text-slate-800">Tải file .py</strong> để lưu tệp{' '}
                    <span className="font-mono text-slate-800">xu_ly_anh_max_min_hinh_thai.py</span> vào thư mục làm việc.
                  </li>
                  <li>
                    Mở Terminal / Command Prompt tại thư mục đó, (tùy chọn) cài matplotlib để hiển thị ảnh, rồi chạy. Toàn bộ thuật toán đã tự cài đặt, không cần cv2/numpy:
                  </li>
                </ol>

                <pre className="px-3 py-2 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                  <code>{pipCmd}</code>
                </pre>

                <p className="text-[11px] text-slate-500">
                  Mẹo: Nếu muốn chạy với ảnh riêng của bạn, hãy mở file <span className="font-mono">.py</span> và gán đường dẫn ảnh <span className="font-mono">.pgm</span> / <span className="font-mono">.ppm</span> cho biến <span className="font-mono">IMAGE_PATH</span> trong hàm <span className="font-mono">main()</span>.
                </p>
              </div>

              <pre className="p-4 bg-slate-950 text-slate-100 rounded-md text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                <code>{pythonCode}</code>
              </pre>
            </>
          ) : (
            <div className="space-y-4">
              {/* Step-by-step Run Guide for Web App ZIP */}
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    Hướng dẫn cài đặt &amp; chạy Web App trên máy (Node.js 18+)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText(npmCmd, 'npm')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'npm' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        Đã chép lệnh
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Chép lệnh chạy
                      </>
                    )}
                  </button>
                </div>

                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Nhấn <strong className="text-slate-800">Tải mã nguồn (.zip)</strong> và giải nén tệp{' '}
                    <span className="font-mono text-slate-800">morpholab-source-code.zip</span>.
                  </li>
                  <li>
                    Mở Terminal / PowerShell tại thư mục vừa giải nén và chạy 2 lệnh sau để cài gói phụ thuộc và khởi chạy server:
                  </li>
                </ol>

                <pre className="px-3 py-2 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                  <code>{npmCmd}</code>
                </pre>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Sau khi chạy thành công, mở trình duyệt theo đường dẫn hiển thị trong Terminal (ví dụ{' '}
                  <span className="font-mono text-slate-700">http://localhost:5173</span> hoặc{' '}
                  <span className="font-mono text-slate-700">http://localhost:3000</span>). File{' '}
                  <span className="font-mono text-slate-700">README.md</span> đính kèm trong gói nén cũng lưu sẵn toàn bộ hướng dẫn này.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
                <div className="px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-700">
                  Danh sách tệp trong gói nén ({projectFiles.length} tệp)
                </div>
                {projectFiles.map((file) => (
                  <div
                    key={file.path}
                    className="px-4 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono text-slate-800">{file.path}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {(file.content.length / 1024).toFixed(1)} KB
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
