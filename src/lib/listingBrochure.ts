import type { PDFiumPage } from '@hyzyla/pdfium';
import type { PDFDocument } from 'pdf-lib';

// Original upload limits. The browser prepares a smaller analysis copy of large PDFs.
export const LISTING_PDF_MB = 50;
export const LISTING_ATTACHMENTS_MB = 64;
export const MIB = 1024 * 1024;
// Leave room for text and multipart headers on hosts with a 4.5 MB request limit.
export const BROCHURE_UPLOAD_BUDGET = 3.75 * MIB;
export const BROCHURE_TEXT_LIMIT = 60_000;
const MAX_PDF_PAGES = 100;
const MAX_REQUEST_BYTES = 4_500_000;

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

async function fitJpeg(source: HTMLCanvasElement, budget: number) {
  let canvas = source;
  for (;;) {
    let jpeg: Blob;
    for (const quality of [0.8, 0.55, 0.4]) {
      jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Could not encode the image.')), 'image/jpeg', quality,
      ));
      if (jpeg.size <= budget) return jpeg;
    }
    const scale = Math.min(0.8, Math.sqrt(budget / jpeg!.size) * 0.9);
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.floor(canvas.width * scale));
    smaller.height = Math.max(1, Math.floor(canvas.height * scale));
    if (smaller.width === canvas.width && smaller.height === canvas.height) throw new Error('The image could not fit in the upload.');
    smaller.getContext('2d')!.drawImage(source, 0, 0, smaller.width, smaller.height);
    canvas = smaller;
  }
}

async function copyPage(page: PDFiumPage, copy: PDFDocument, canvas: HTMLCanvasElement, budget: number) {
  const { originalWidth, originalHeight } = page.getOriginalSize();
  const image = await page.render({ scale: 1800 / Math.max(originalWidth, originalHeight) });
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare brochure pages.');
  context.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  const jpeg = await fitJpeg(canvas, budget);
  const embedded = await copy.embedJpg(await jpeg.arrayBuffer());
  copy.addPage([originalWidth, originalHeight]).drawImage(embedded, { width: originalWidth, height: originalHeight });
  return jpeg.size;
}

type Attachment = { file: File; text: string; pages: number };

/** Keep native text alongside the visual PDF so small table labels retain their original precision. */
async function prepareBrochure(file: File, signal: AbortSignal): Promise<Attachment[]> {
  const { PDFiumLibrary } = await import('@hyzyla/pdfium/inline');
  signal.throwIfAborted();
  const library = await PDFiumLibrary.init({ disableBase64Warning: true });
  try {
    const pdf = await library.loadDocument(new Uint8Array(await file.arrayBuffer()));
    try {
      const count = pdf.getPageCount();
      if (!count) throw new Error('The PDF has no pages.');
      const render = file.size > BROCHURE_UPLOAD_BUDGET || count > MAX_PDF_PAGES;
      const canvas = render ? document.createElement('canvas') : null;
      const parts: Attachment[] = [];
      for (let start = 0; start < count; start += MAX_PDF_PAGES) {
        const end = Math.min(count, start + MAX_PDF_PAGES);
        const copy = render ? await (await import('pdf-lib')).PDFDocument.create() : null;
        // Reserve space for the PDF wrapper and distribute spare image bytes over the remaining pages.
        let remaining = BROCHURE_UPLOAD_BUDGET - (end - start + 1) * 1024;
        const pages: string[] = [];
        for (let index = start; index < end; index++) {
          signal.throwIfAborted();
          const page = pdf.getPage(index);
          try {
            if (copy && canvas) remaining -= await copyPage(page, copy, canvas, remaining / (end - index));
            pages.push(page.getText().replace(/\r\n?/g, '\n').slice(0, BROCHURE_TEXT_LIMIT));
          } finally {
            page.close();
          }
        }
        signal.throwIfAborted();
        const name = count > MAX_PDF_PAGES ? `${file.name} (pages ${start + 1}–${end}).pdf` : file.name;
        const visual = copy ? new File([new Uint8Array(await copy.save())], name, { type: 'application/pdf' }) : file;
        parts.push({ file: visual, text: brochureText(pages), pages: end - start });
      }
      return parts;
    } finally {
      pdf.destroy();
    }
  } finally {
    library.destroy();
  }
}

async function prepareFile(file: File, signal: AbortSignal): Promise<Attachment[]> {
  let upload = file;
  try {
    if (isListingPdf(file)) return await prepareBrochure(file, signal);
    if (file.size > BROCHURE_UPLOAD_BUDGET) {
      if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
        // Both routes use at most this much text from a TXT source.
        upload = new File([(await file.text()).trim().slice(0, BROCHURE_TEXT_LIMIT)], file.name, { type: 'text/plain' });
      } else {
        const image = await createImageBitmap(file);
        try {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          upload = new File([await fitJpeg(canvas, BROCHURE_UPLOAD_BUDGET)], file.name, { type: 'image/jpeg' });
        } finally {
          image.close();
        }
      }
    }
  } catch {
    signal.throwIfAborted();
    if (file.size > MAX_REQUEST_BYTES) throw new Error(`Could not prepare ${file.name} for upload. Check that the file opens and try again.`);
  }
  // Give an uninspected PDF the whole page allowance. Its original bytes still pass the multipart size check.
  return [{ file: upload, text: '', pages: isListingPdf(file) ? MAX_PDF_PAGES : 0 }];
}

/** Measure the serialized multipart body, including native text, UTF-8 metadata and boundaries. */
export async function autofillUploads(files: File[], fields: FormData, signal: AbortSignal) {
  const batches: FormData[] = [];
  const measure = async (attachments: Attachment[]) => {
    const form = new FormData();
    for (const [key, value] of fields) {
      if (!batches.length || key === 'profile' || key === 'kind') form.append(key, value);
    }
    if (batches.length && fields.has('website')) form.set('includesWebsites', 'true');
    attachments.forEach(({ file, text }, index) => {
      form.append('files', file);
      if (text) form.set(`pdfText:${index}`, text);
    });
    // Submit the FormData itself so the browser supplies the matching case-sensitive boundary.
    return { form, size: (await new Response(form).blob()).size };
  };
  let group: Attachment[] = [];
  let pages = 0;
  let body = await measure(group);
  if (body.size > MAX_REQUEST_BYTES) throw new Error('The autofill details exceed the upload limit.');
  for (const file of files) {
    signal.throwIfAborted();
    for (const attachment of await prepareFile(file, signal)) {
      const next = [...group, attachment];
      const candidate = await measure(next);
      const hasSource = group.length > 0 || (!batches.length && (fields.has('text') || fields.has('website')));
      if (hasSource && (pages + attachment.pages > MAX_PDF_PAGES || candidate.size > MAX_REQUEST_BYTES)) {
        batches.push(body.form);
        group = [attachment];
        pages = attachment.pages;
        body = await measure(group);
      } else {
        group = next;
        pages += attachment.pages;
        body = candidate;
      }
      if (body.size > MAX_REQUEST_BYTES) throw new Error(`Could not fit ${attachment.file.name} in an autofill upload.`);
    }
  }
  signal.throwIfAborted();
  return [...batches, body.form];
}
