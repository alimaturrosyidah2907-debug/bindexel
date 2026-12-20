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

export interface ParsedLocalQuestion {
  id: string;
  prompt: string;
  topic: string;
  options: Array<{id: string; text: string}>;
  correctOptionId: string;
  hasEmbeddedKey: boolean;
  explanation: string;
  pdfPageRef?: string;
  verifyBadge: 'cocok_pdf' | 'perlu_dicek';
  conflictNote?: string;
}

/**
 * Deterministic client-side parser for PDF Bank Soal text containing A..D/E options.
 * Extracts only literal questions & options from the user's PDF (no fabricated content).
 */
export function parseBankQuestionsFromText(
  rawText: string,
  opts: {defaultTopic?: string; maxQuestions?: number} = {},
): ParsedLocalQuestion[] {
  const defaultTopic = (opts.defaultTopic || 'Umum').trim() || 'Umum';
  const maxQuestions = Math.min(MAX_QUIZ_QUESTIONS, Math.max(1, Math.round(opts.maxQuestions || MAX_QUIZ_QUESTIONS)));

  // Normalize line breaks while tracking [Halaman X] markers cleanly
  const pageRegex = /\[Halaman\s+(\d+)\]/gi;
  const pageSegments: Array<{page: string; text: string}> = [];
  let lastIndex = 0;
  let currentPage = '';
  let match: RegExpExecArray | null;

  while ((match = pageRegex.exec(rawText)) !== null) {
    const chunk = rawText.slice(lastIndex, match.index);
    if (chunk.trim()) {
      pageSegments.push({page: currentPage, text: chunk});
    }
    currentPage = `Hal. ${match[1]}`;
    lastIndex = pageRegex.lastIndex;
  }
  const tail = rawText.slice(lastIndex);
  if (tail.trim()) {
    pageSegments.push({page: currentPage, text: tail});
  }

  // Repair split PDF line-break hyphens like "nasio - nalisme" while keeping "prinsip-prinsip"
  const cleanPiece = (s: string): string =>
    s
      .replace(/([a-zA-Z])\s+-\s+([a-zA-Z])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();

  // Flatten into a searchable stream with page positions
  let fullText = '';
  const pageMarks: Array<{pos: number; label: string}> = [];
  for (const seg of pageSegments) {
    if (seg.page) {
      pageMarks.push({pos: fullText.length, label: seg.page});
    }
    fullText += `${cleanPiece(seg.text)} `;
  }
  fullText = fullText.trim();
  if (!fullText) return [];

  const getPageAt = (pos: number): string | undefined => {
    let label: string | undefined;
    for (const pm of pageMarks) {
      if (pm.pos <= pos) label = pm.label;
      else break;
    }
    return label;
  };

  // Detect every "A. ... B. ... C. ... D. ... (E. ...)?" option block
  const blockRegex =
    /\bA\.\s+([\s\S]*?)\s+\bB\.\s+([\s\S]*?)\s+\bC\.\s+([\s\S]*?)\s+\bD\.\s+([\s\S]*?)(?:\s+\bE\.\s+([\s\S]*?))?(?=(?:\s+(?:Kunci(?:\s+Jawaban)?|Jawaban)\s*[:=])|(?:\s+\d{1,3}[.)]?\s+[A-Z"“])|$)/g;

  const results: ParsedLocalQuestion[] = [];
  let prevBlockEnd = 0;
  let bMatch: RegExpExecArray | null;

  while ((bMatch = blockRegex.exec(fullText)) !== null && results.length < maxQuestions) {
    const optStart = bMatch.index;
    const rawBetween = fullText.slice(prevBlockEnd, optStart).trim();

    // Check if there is an embedded key right at the start of rawBetween (belonging to previous Q)
    if (results.length > 0) {
      const prevKeyMatch = /^(?:Kunci(?:\s+Jawaban)?|Jawaban)\s*[:=]\s*([A-E])\b/i.exec(rawBetween);
      if (prevKeyMatch) {
        const keyLetter = prevKeyMatch[1].toUpperCase();
        const keyIdx = keyLetter.charCodeAt(0) - 65;
        const prevQ = results[results.length - 1];
        if (prevQ.options[keyIdx]) {
          prevQ.correctOptionId = prevQ.options[keyIdx].id;
          prevQ.hasEmbeddedKey = true;
          prevQ.verifyBadge = 'cocok_pdf';
          prevQ.conflictNote = undefined;
          prevQ.explanation = `Kunci terbaca langsung dari teks PDF (${keyLetter}).`;
        }
      }
    }

    // Extract prompt: prefer substring after the last question number marker (e.g. "5 Berikut ini..." or "12. Apa...")
    let promptCandidate = rawBetween
      .replace(/^(?:Kunci(?:\s+Jawaban)?|Jawaban)\s*[:=]\s*[A-E]\b[.;,\s]*/i, '')
      .trim();

    // Strip leading option remnant (e.g. "D. Sosial E. Budaya 5 ") if first match started mid-file
    const trailingNumRegex = /(?:^|\s)(\d{1,3})[.)]?\s+(?=[A-Z"“])/g;
    let lastNumStart = -1;
    let lastNumEnd = -1;
    let nMatch: RegExpExecArray | null;
    while ((nMatch = trailingNumRegex.exec(promptCandidate)) !== null) {
      lastNumStart = nMatch.index;
      lastNumEnd = nMatch.index + nMatch[0].length;
    }
    if (lastNumStart >= 0 && lastNumEnd < promptCandidate.length) {
      promptCandidate = promptCandidate.slice(lastNumEnd).trim();
    }

    const optTexts = [bMatch[1], bMatch[2], bMatch[3], bMatch[4], bMatch[5]]
      .map((t) => (t ? cleanPiece(t).replace(/\s+(?:TRY\s*OUT|TES\s+WAWASAN|LATIHAN\s+SOAL|BAB\s+\d+)\b[\s\S]*$/i, '').trim() : ''))
      .filter(Boolean);

    // Strip trailing embedded question number from last option if regex overshot
    if (optTexts.length >= 4) {
      const lastIdx = optTexts.length - 1;
      optTexts[lastIdx] = optTexts[lastIdx]
        .replace(/\s+\d{1,3}[.)]?\s*$/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }

    if (promptCandidate.length >= 10 && optTexts.length >= 4) {
      const qIdx = results.length + 1;
      const options = optTexts.slice(0, 5).map((text, oIdx) => ({
        id: `opt_${qIdx}_${oIdx + 1}`,
        text: text.slice(0, 300),
      }));

      // Look ahead slightly for "Kunci: X" right after this block
      const afterSlice = fullText.slice(blockRegex.lastIndex, blockRegex.lastIndex + 40);
      const keyMatch = /^\s*(?:Kunci(?:\s+Jawaban)?|Jawaban)\s*[:=]\s*([A-E])\b/i.exec(afterSlice);
      let correctOptionId = options[0].id;
      let hasEmbeddedKey = false;
      if (keyMatch) {
        const kIdx = keyMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (options[kIdx]) {
          correctOptionId = options[kIdx].id;
          hasEmbeddedKey = true;
        }
      }

      results.push({
        id: `q_local_${qIdx}`,
        prompt: promptCandidate.slice(0, 1200),
        topic: defaultTopic,
        options,
        correctOptionId,
        hasEmbeddedKey,
        explanation: hasEmbeddedKey
          ? `Kunci terbaca langsung dari teks PDF (${keyMatch![1].toUpperCase()}).`
          : 'Diekstrak langsung dari file PDF (kunci jawaban belum terdeteksi otomatis di teks). Gunakan tombol "Cek di Google" atau "Edit" untuk memastikan kunci & pembahasan.',
        pdfPageRef: getPageAt(optStart),
        verifyBadge: hasEmbeddedKey ? 'cocok_pdf' : 'perlu_dicek',
        conflictNote: hasEmbeddedKey
          ? undefined
          : 'Belum ada kunci terverifikasi otomatis dari PDF ini. Klik "Edit" untuk menetapkan kunci benar atau "Cek di Google".',
      });
    }

    prevBlockEnd = blockRegex.lastIndex;
  }

  return results;
}

