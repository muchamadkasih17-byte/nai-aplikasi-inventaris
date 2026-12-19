import { getCustomTreeLogo, getNaiTreeLogoSvgString } from '../components/NaiTreeLogo';

export interface PdfTableColumn {
  label: string;
  align?: 'left' | 'right' | 'center';
}

export interface PdfReportOptions {
  title: string;
  subtitle?: string;
  filterInfo?: string;
  summaryCards?: Array<{ label: string; value: string | number }>;
  columns: PdfTableColumn[];
  rows: Array<Array<string | number>>;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printPdfReport(options: PdfReportOptions): void {
  const customLogo = getCustomTreeLogo();
  const logoHtml = customLogo
    ? `<img src="${customLogo}" alt="Logo NAI" style="height:48px;width:auto;object-fit:contain;background:#FFFFFF;border-radius:8px;" />`
    : getNaiTreeLogoSvgString(48);

  const nowStr = new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const summaryHtml =
    options.summaryCards && options.summaryCards.length > 0
      ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0;">
          ${options.summaryCards
            .map(
              (c) => `
            <div style="flex:1;min-width:120px;border:1px solid #D9EEBE;background:#F7F9F4;border-radius:10px;padding:8px 12px;">
              <div style="font-size:10px;color:#8A22A7;font-weight:700;">${escapeHtml(c.label)}</div>
              <div style="font-size:16px;font-weight:800;color:#2B5B0C;margin-top:2px;">${escapeHtml(c.value)}</div>
            </div>`
            )
            .join('')}
        </div>`
      : '';

  const theadHtml = `<tr>
    ${options.columns
      .map(
        (col) =>
          `<th style="text-align:${col.align || 'left'};padding:7px 8px;background:#478A16;color:#FFFFFF;border:1px solid #2B5B0C;font-size:11px;">${escapeHtml(
            col.label
          )}</th>`
      )
      .join('')}
  </tr>`;

  const tbodyHtml =
    options.rows.length === 0
      ? `<tr><td colspan="${options.columns.length}" style="text-align:center;padding:16px;color:#64748B;">Belum ada data untuk dicetak.</td></tr>`
      : options.rows
          .map(
            (r, rIdx) => `<tr style="background:${rIdx % 2 === 0 ? '#FFFFFF' : '#F7F9F4'};">
              ${r
                .map((cell, cIdx) => {
                  const align = options.columns[cIdx]?.align || 'left';
                  return `<td style="text-align:${align};padding:6px 8px;border:1px solid #CBD5E1;font-size:11px;color:#0F172A;">${escapeHtml(
                    cell
                  )}</td>`;
                })
                .join('')}
            </tr>`
          )
          .join('');

  const html = `<!doctype html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(options.title)}</title>
      <style>
        @page { size: A4 landscape; margin: 14mm; }
        body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #0F172A; margin: 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        tr { page-break-inside: avoid; }
      </style>
    </head>
    <body>
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #478A16;padding-bottom:10px;margin-bottom:12px;box-shadow:0 2px 0 #8A22A7;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${logoHtml}
          <div>
            <div style="font-size:11px;font-weight:800;color:#8A22A7;letter-spacing:0.6px;">YAYASAN NAWASENA ARSA INDONESIA</div>
            <div style="font-size:18px;font-weight:800;color:#2B5B0C;margin-top:2px;">${escapeHtml(options.title)}</div>
            ${
              options.subtitle
                ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(options.subtitle)}</div>`
                : ''
            }
          </div>
        </div>
        <div style="text-align:right;font-size:10px;color:#475569;">
          <div><strong>Dicetak:</strong> ${escapeHtml(nowStr)}</div>
          ${
            options.filterInfo
              ? `<div style="margin-top:2px;"><strong>Filter:</strong> ${escapeHtml(options.filterInfo)}</div>`
              : ''
          }
        </div>
      </div>
      ${summaryHtml}
      <table>
        <thead>${theadHtml}</thead>
        <tbody>${tbodyHtml}</tbody>
      </table>
    </body>
  </html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}
