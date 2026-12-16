import type { ZipEntryInput } from './zipBuilder';
import { selfSourceModules } from './selfSources';

// Gom toàn bộ mã nguồn dự án (dạng chuỗi thô) để đóng gói thành file .zip ngay trên trình duyệt.
// Các khóa của glob là đường dẫn tương đối so với thư mục src/utils (vd './zipBuilder.ts',
// '../App.tsx', '../../index.html').
const sourceModules = import.meta.glob(
  [
    '../**/*.{ts,tsx,css}',
    '../../index.html',
    '../../package.json',
    '../../tsconfig.json',
    '../../vite.config.ts',
    '../../README.md',
  ],
  { query: '?raw', import: 'default', eager: true }
) as Record<string, string>;

const BASE_DIR = ['src', 'utils'];

function toZipPath(globKey: string): string {
  const parts = [...BASE_DIR];
  for (const seg of globKey.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

export function getProjectZipEntries(): ZipEntryInput[] {
  const all: Record<string, string> = { ...sourceModules, ...selfSourceModules };
  return Object.keys(all)
    .map((key) => ({ path: toZipPath(key), content: all[key] }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
