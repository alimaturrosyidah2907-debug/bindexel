import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {clampPageRange} from './quizHelpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfInspectResult {
  totalPages: number;
  title: string;
}

export interface PdfExtractResult {
  totalPages: number;
  fromPage: number;
  toPage: number;
  pageCount: number;
  text: string;
  isLikelyScanned: boolean;
}

const MAX_EXTRACTED_CHARS = 45_000;
const MIN_TEXT_CHARS = 120;

export async function inspectPdfFile(file: File): Promise<PdfInspectResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(arrayBuffer)});
  const doc = await loadingTask.promise;
  try {
    let metaTitle = file.name.replace(/\.pdf$/i, '');
    try {
      const meta = await doc.getMetadata();
      const info = meta.info as {Title?: string} | undefined;
      if (info?.Title && info.Title.trim().length > 2) {
        metaTitle = info.Title.trim();
      }
    } catch {
      // Ignore missing PDF metadata
    }
    return {
      totalPages: doc.numPages,
      title: metaTitle,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractTextFromPdfFile(
  file: File,
  rawFromPage: number,
  rawToPage: number,
): Promise<PdfExtractResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(arrayBuffer)});
  const doc = await loadingTask.promise;
  try {
    const range = clampPageRange(rawFromPage, rawToPage, doc.numPages);
    const chunks: string[] = [];
    let totalLen = 0;

    for (let pageNum = range.fromPage; pageNum <= range.toPage; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageLines: string[] = [];
      for (const item of textContent.items) {
        if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
          pageLines.push(item.str);
        }
      }
      const joined = pageLines.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) {
        const block = `[Halaman ${pageNum}]\n${joined}`;
        chunks.push(block);
        totalLen += block.length;
        if (totalLen >= MAX_EXTRACTED_CHARS) {
          break;
        }
      }
    }

    const combined = chunks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS).trim();
    const isLikelyScanned = combined.replace(/\[Halaman \d+\]/g, '').replace(/\s+/g, '').length < MIN_TEXT_CHARS;

    return {
      totalPages: doc.numPages,
      fromPage: range.fromPage,
      toPage: range.toPage,
      pageCount: range.pageCount,
      text: combined,
      isLikelyScanned,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Scan the entire uploaded PDF locally for answer-key sections ("Kunci Jawaban" / "Pembahasan").
 * Returns a map of questionNumber -> uppercase letter ('A'..'E'). Never uploads PDF binary anywhere.
 */
export async function scanPdfForAnswerKeys(file: File, maxScanPages = 60): Promise<Map<number, string>> {
  const {parseAnswerKeyMapFromText} = await import('./quizHelpers');
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(arrayBuffer)});
  const doc = await loadingTask.promise;
  try {
    const pageLimit = Math.min(doc.numPages, maxScanPages);
    const keyChunks: string[] = [];
    for (let pageNum = 1; pageNum <= pageLimit; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      for (const item of textContent.items) {
        if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
          lines.push(item.str);
        }
      }
      const joined = lines.join(' ').replace(/\s+/g, ' ').trim();
      if (/kunci\s*jawaban|pembahasan|\bkunci\b/i.test(joined)) {
        keyChunks.push(joined);
      }
    }
    if (keyChunks.length === 0) return new Map();
    return parseAnswerKeyMapFromText(keyChunks.join('\n'));
  } finally {
    await loadingTask.destroy();
  }
}

