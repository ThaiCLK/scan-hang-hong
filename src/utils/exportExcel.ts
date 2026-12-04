import type { ScanRecord } from '../types';
import type { Lang } from '../i18n';

export async function exportScansToExcel(scans: ScanRecord[], lang: Lang = 'vi') {
  const res = await fetch('/api/export-excel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scans, lang }),
  });

  if (!res.ok) {
    throw new Error('Export Excel failed');
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);

  const now = new Date();
  const fallbackStamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');
  const filename = match?.[1] || `Scan_Hang_Hong_${fallbackStamp}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
