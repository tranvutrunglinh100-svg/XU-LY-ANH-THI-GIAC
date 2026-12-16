// Vite không cho một module tự import chính nó dạng ?raw trong import.meta.glob,
// nên file này lấy hộ nội dung của projectSources.ts để gói .zip đầy đủ mã nguồn.
export const selfSourceModules = import.meta.glob('./projectSources.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
