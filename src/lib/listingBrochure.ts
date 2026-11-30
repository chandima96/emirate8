import type { PDFiumPage } from '@hyzyla/pdfium';
import type { PDFDocument } from 'pdf-lib';

// Original upload limits. The browser prepares a smaller analysis copy of large PDFs.
export const LISTING_PDF_MB = 50;
export const LISTING_ATTACHMENTS_MB = 64;
export const MIB = 1024 * 1024;
// Leave room for text and multipart headers on hosts with a 4.5 MB request limit.
export const BROCHURE_UPLOAD_BUDGET = 3.75 * MIB;
export const BROCHURE_TEXT_LIMIT = 60_000;

export function isListingPdf(file: Pick<File, 'name' | 'type'>) {
  return file.type === 'application/pdf' ||
    ((!file.type || file.type === 'application/octet-stream') && /\.pdf$/i.test(file.name));
}

// Read the printed columns of dual-unit floor-plan tables. CAD drawings often repeat rounded
// room and suite dimensions elsewhere on the same page. Only the labelled summary rows count.
const columnUnit = String.raw`(m2|ft2|sq\.?\s*m|sq\.?\s*ft)`;
const number = String.raw`((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)`;
const pair = `${number}\\s+${number}`;
const areaTable = new RegExp(
  String.raw`Area\s*\(\s*${columnUnit}\s*\)\s*Area\s*\(\s*${columnUnit}\s*\)\s*(?:Suite|Internal)\s+Area\s+${pair}\s+Balcony(?:\s+Area)?\s+${pair}\s+Total(?:\s+Area)?\s+${pair}`, 'gi',
);

function areaTables(text: string, page: number) {
  const rows = [];
  for (const match of text.normalize('NFKC').matchAll(areaTable)) {
    const metric = (u: string) => !u.toLowerCase().includes('ft');
    if (metric(match[1]) === metric(match[2])) continue;
    const col = metric(match[1]) ? 0 : 1;
    const read = (n: number) => Number(match[n + col].replaceAll(',', ''));
    const suite = read(3), balcony = read(5), total = read(7);
    if (![suite, balcony, total].every(Number.isFinite) || suite <= 0 || total <= 0 || Math.abs(suite + balcony - total) > 0.1) continue;
    rows.push({ page, total, balcony, quote: match[0].replace(/\s+/g, ' ') });
  }
  return rows;
}

/** Use only the tables the model identified as belonging to the advertised units. */
type PrintedArea = { raw: string; unit: string; rawMax?: string };
export function printedBrochureAreas(text: string, scope: unknown): { unitArea?: PrintedArea; balconyArea?: PrintedArea } {
  if (typeof scope !== 'string' || !scope.trim()) return {};
  const pages = scope.trim().split(/\s*,\s*/);
  if (scope !== 'all' && !pages.every((p) => /^\d+$/.test(p))) return {};
  const rows = Array.from(text.matchAll(/^Page (\d+): (Area[^\r\n]+)/gm))
    .flatMap((m) => scope === 'all' || pages.includes(m[1]) ? areaTables(m[2], Number(m[1])) : []);
  if (!rows.length || (scope !== 'all' && pages.some((p) => !rows.some((row) => row.page === Number(p))))) return {};
  const range = (values: number[]) => {
    const min = Math.min(...values), max = Math.max(...values);
    return { raw: String(min), unit: 'sqm', ...(max > min ? { rawMax: String(max) } : {}) };
  };
  return {
    unitArea: range(rows.map((row) => row.total)),
    ...(rows.every((row) => row.balcony > 0) ? { balconyArea: range(rows.map((row) => row.balcony)) } : {}),
  };
}

export function brochureText(pages: string[]) {
  const rows = pages.flatMap((page, i) => areaTables(page, i + 1));
  const tableText = rows.length ? 'Labelled floor-plan tables\n' + rows.map((r) => `Page ${r.page}: ${r.quote}\n`).join('') : '';
  const sections = pages.map((page, i) => page.trim() ? `Page ${i + 1}\n${page.trim()}\n` : '');
  const remaining = Math.max(0, BROCHURE_TEXT_LIMIT - tableText.length);
  const all = sections.join('');
  // Reserve room for later pages when a long floor-plan drawing has a dense text layer.
  const perPage = Math.floor(remaining / Math.max(1, sections.filter(Boolean).length));
  const body = all.length <= remaining ? all : sections.map((s) => s.slice(0, perPage)).join('\n');
  return (tableText + body).slice(0, BROCHURE_TEXT_LIMIT);
}

async function copyPage(page: PDFiumPage, copy: PDFDocument, canvas: HTMLCanvasElement, budget: number) {
  const { originalWidth, originalHeight } = page.getOriginalSize();
  const image = await page.render({ scale: 1800 / Math.max(originalWidth, originalHeight) });
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare brochure pages.');
  context.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  let jpeg: Blob;
  for (const quality of [0.8, 0.6, 0.42]) {
    jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Could not encode brochure page.')), 'image/jpeg', quality,
    ));
    if (jpeg.size <= budget) break;
  }
  const embedded = await copy.embedJpg(await jpeg.arrayBuffer());
  copy.addPage([originalWidth, originalHeight]).drawImage(embedded, { width: originalWidth, height: originalHeight });
}

/** Keep native text alongside the visual PDF so small table labels retain their original precision. */
async function prepareListingBrochure(file: File, budget: number, signal: AbortSignal) {
  const { PDFiumLibrary } = await import('@hyzyla/pdfium/inline');
  signal.throwIfAborted();
  const library = await PDFiumLibrary.init({ disableBase64Warning: true });
  try {
    const pdf = await library.loadDocument(new Uint8Array(await file.arrayBuffer()));
    try {
      const count = pdf.getPageCount();
      if (!count || count > 100) return { file, text: '' };
      const copy = file.size > budget ? await (await import('pdf-lib')).PDFDocument.create() : null;
      const canvas = copy ? document.createElement('canvas') : null;
      const pages: string[] = [];
      const pageBudget = budget / count;
      for (const page of pdf.pages()) {
        try {
          signal.throwIfAborted();
          if (copy) await copyPage(page, copy, canvas, pageBudget);
          pages.push(page.getText().replace(/\r\n?/g, '\n').slice(0, BROCHURE_TEXT_LIMIT));
        } finally {
          page.close();
        }
      }
      signal.throwIfAborted();
      const text = brochureText(pages);
      if (!copy) return { file, text };
      const bytes = await copy.save();
      const compact = new File([new Uint8Array(bytes)], file.name, { type: 'application/pdf' });
      return { file: compact.size < file.size ? compact : file, text };
    } finally {
      pdf.destroy();
    }
  } finally {
    library.destroy();
  }
}

/** Prepare attachments sequentially to keep only one brochure renderer in memory. */
export async function appendListingFiles(form: FormData, files: File[], signal: AbortSignal) {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const pdfBytes = files.reduce((sum, file) => sum + (isListingPdf(file) ? file.size : 0), 0);
  const budget = Math.max(0, BROCHURE_UPLOAD_BUDGET - (total - pdfBytes));
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    if (!isListingPdf(file)) {
      form.append('files', file);
      continue;
    }
    // A browser that cannot render a particular PDF can still submit the original.
    let prepared = { file, text: '' };
    try {
      prepared = await prepareListingBrochure(file, budget * file.size / pdfBytes, signal);
    } catch {
      signal.throwIfAborted();
    }
    form.append('files', prepared.file);
    if (prepared.text) form.append(`pdfText:${index}`, prepared.text);
  }
}
