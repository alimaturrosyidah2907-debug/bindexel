export interface QuizRangeResult {
  fromPage: number;
  toPage: number;
  pageCount: number;
  clamped: boolean;
}

export const MAX_PDF_PAGES_PER_BATCH = 15;
export const MIN_QUIZ_QUESTIONS = 5;
export const MAX_QUIZ_QUESTIONS = 30;
export const QUIZ_COUNT_PRESETS = [5, 10, 15, 20, 25, 30] as const;

/** Map zero-based option index to uppercase letter (0 -> A, 1 -> B, ..., 4 -> E). */
export function getOptionLetter(index: number): string {
  if (index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String(index + 1);
}

/** Clamp requested PDF page range cleanly within [1, totalPages] and <= maxSpan pages. */
export function clampPageRange(
  rawFrom: number,
  rawTo: number,
  totalPages: number,
  maxSpan: number = MAX_PDF_PAGES_PER_BATCH,
): QuizRangeResult {
  const safeTotal = Math.max(1, Math.floor(Number(totalPages) || 1));
  const safeMax = Math.max(1, Math.floor(maxSpan));
  let fromPage = Math.max(1, Math.min(safeTotal, Math.floor(Number(rawFrom) || 1)));
  let toPage = Math.max(fromPage, Math.min(safeTotal, Math.floor(Number(rawTo) || fromPage)));
  let clamped = fromPage !== rawFrom || toPage !== rawTo;

  if (toPage - fromPage + 1 > safeMax) {
    toPage = fromPage + safeMax - 1;
    clamped = true;
  }

  return {
    fromPage,
    toPage,
    pageCount: toPage - fromPage + 1,
    clamped,
  };
}

/** Format the requested page range label for display and API metadata. */
export function formatPageRangeLabel(fromPage: number, toPage: number): string {
  return fromPage === toPage ? `Hal. ${fromPage}` : `Hal. ${fromPage}–${toPage}`;
}

/** Build a clean copyable prompt when static hosting has no backend API endpoint. */
export function buildFallbackExtractionPrompt(opts: {
  subjectName: string;
  docTitle: string;
  pageRangeLabel: string;
  inputType: 'pdf_material' | 'pdf_bank';
  questionCount: number;
  difficulty: 'mudah' | 'sedang' | 'sulit';
  outputMode: 'multiple_choice' | 'checklist' | 'mixed';
  extractedText: string;
}): string {
  const qCount = Math.min(MAX_QUIZ_QUESTIONS, Math.max(MIN_QUIZ_QUESTIONS, Math.round(opts.questionCount)));
  const modeLabel =
    opts.outputMode === 'checklist'
      ? 'Checklist Praktek step-by-step'
      : opts.outputMode === 'mixed'
        ? 'Campuran Pilihan Ganda A–E + Checklist Praktek'
        : 'Pilihan Ganda 5 Opsi (A–E)';
  const inputLabel =
    opts.inputType === 'pdf_bank'
      ? 'PDF Bank Soal (prioritaskan kunci bawaan, tandai verifyBadge="perlu_dicek" jika berbeda dengan fakta terbaru)'
      : 'PDF Materi (buat soal & pembahasan baru)';

  return [
    `Tolong buat paket soal JSON valid untuk aplikasi Bindexel.`,
    `Pelajaran: ${opts.subjectName}`,
    `Dokumen: ${opts.docTitle} (${opts.pageRangeLabel})`,
    `Jenis Input: ${inputLabel}`,
    `Jumlah Soal: ${qCount} | Kesulitan: ${opts.difficulty} | Bentuk: ${modeLabel}`,
    `Aturan wajib:`,
    `- Pilihan ganda memiliki 5 opsi (A, B, C, D, E) dengan id unik "opt_1".."opt_5".`,
    `- "correctOptionId" WAJIB berisi id opsi (misal "opt_3"), BUKAN huruf A/B/C/D/E.`,
    `- Sertakan "explanation", "pdfPageRef", "verifyBadge" ("cocok_pdf"|"didukung_google"|"perlu_dicek"), dan "conflictNote" jika ada perbedaan.`,
    `- Jawab HANYA JSON murni sesuai skema:`,
    `{"title":"...","difficulty":"${opts.difficulty}","sourceDocTitle":"${opts.docTitle}","questions":[{"id":"q_1","prompt":"...","topic":"...","kind":"multiple_choice","options":[{"id":"opt_1","text":"..."},{"id":"opt_2","text":"..."},{"id":"opt_3","text":"..."},{"id":"opt_4","text":"..."},{"id":"opt_5","text":"..."}],"correctOptionId":"opt_2","explanation":"...","pdfPageRef":"Hal. 1","verifyBadge":"cocok_pdf","conflictNote":"","citations":[]}]}`,
    ``,
    `--- TEKS MATERI ---`,
    opts.extractedText.slice(0, 45_000),
  ].join('\n');
}
