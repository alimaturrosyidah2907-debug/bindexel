import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAnswerKeysToQuestions,
  buildFallbackExtractionPrompt,
  chunkArray,
  clampPageRange,
  formatPageRangeLabel,
  getOptionLetter,
  MAX_PDF_PAGES_PER_BATCH,
  mergeVerifiedKeysIntoQuiz,
  parseAnswerKeyMapFromText,
  parseBankQuestionsFromText,
  QUIZ_COUNT_PRESETS,
  resolveQuizApiEndpoint,
} from './quizHelpers';
import {parseImportedQuizJson, shuffleQuizQuestions, gradeQuizAttempt} from './studyLogic';

test('getOptionLetter maps zero-based indices cleanly to A-E', () => {
  assert.equal(getOptionLetter(0), 'A');
  assert.equal(getOptionLetter(1), 'B');
  assert.equal(getOptionLetter(2), 'C');
  assert.equal(getOptionLetter(3), 'D');
  assert.equal(getOptionLetter(4), 'E');
  assert.equal(getOptionLetter(26), '27');
});

test('clampPageRange enforces document bounds and max batch span', () => {
  const normal = clampPageRange(2, 8, 20);
  assert.deepEqual(normal, {fromPage: 2, toPage: 8, pageCount: 7, clamped: false});

  const tooWide = clampPageRange(5, 30, 50);
  assert.equal(tooWide.fromPage, 5);
  assert.equal(tooWide.toPage, 5 + MAX_PDF_PAGES_PER_BATCH - 1);
  assert.equal(tooWide.pageCount, MAX_PDF_PAGES_PER_BATCH);
  assert.equal(tooWide.clamped, true);

  const reversed = clampPageRange(9, 3, 12);
  assert.equal(reversed.fromPage, 9);
  assert.equal(reversed.toPage, 9);
  assert.equal(reversed.pageCount, 1);
  assert.equal(reversed.clamped, true);

  const outOfBounds = clampPageRange(-2, 999, 6);
  assert.equal(outOfBounds.fromPage, 1);
  assert.equal(outOfBounds.toPage, 6);
  assert.equal(outOfBounds.clamped, true);
});

test('formatPageRangeLabel formats single and multi-page ranges', () => {
  assert.equal(formatPageRangeLabel(4, 4), 'Hal. 4');
  assert.equal(formatPageRangeLabel(2, 11), 'Hal. 2–11');
});

test('buildFallbackExtractionPrompt includes clamped question count and schema rules', () => {
  assert.deepEqual([...QUIZ_COUNT_PRESETS], [5, 10, 15, 20, 25, 30]);
  const prompt = buildFallbackExtractionPrompt({
    subjectName: 'Hukum Dasar',
    docTitle: 'Modul Konstitusi',
    pageRangeLabel: 'Hal. 1–5',
    inputType: 'pdf_bank',
    questionCount: 99,
    difficulty: 'sulit',
    outputMode: 'mixed',
    extractedText: 'Pasal 1 ayat 1 menyatakan bahwa Negara Indonesia ialah Negara Kesatuan.',
  });
  assert.ok(prompt.includes('Jumlah Soal: 30'));
  assert.ok(prompt.includes('correctOptionId'));
  assert.ok(prompt.includes('perlu_dicek'));
  assert.ok(prompt.includes('Campuran Pilihan Ganda A–E + Checklist Praktek'));
});

test('parseImportedQuizJson preserves 5-option A-E questions and checklist practice items', () => {
  const payload = JSON.stringify({
    title: 'Paket Campuran Konstitusi',
    difficulty: 'sedang',
    sourceDocTitle: 'Modul.pdf',
    questions: [
      {
        id: 'q_mc1',
        prompt: 'Pasal berapa yang mengatur bentuk negara?',
        topic: 'UUD 1945',
        kind: 'multiple_choice',
        options: [
          {id: 'opt_1', text: 'Pasal 1 ayat (1)'},
          {id: 'opt_2', text: 'Pasal 2 ayat (1)'},
          {id: 'opt_3', text: 'Pasal 3 ayat (1)'},
          {id: 'opt_4', text: 'Pasal 4 ayat (1)'},
          {id: 'opt_5', text: 'Pasal 5 ayat (1)'},
        ],
        correctOptionId: 'opt_1',
        explanation: 'Pasal 1 ayat (1) UUD 1945.',
        pdfPageRef: 'Hal. 2',
        verifyBadge: 'cocok_pdf',
        citations: [{title: 'UUD 1945', url: 'https://www.mpr.go.id'}],
      },
      {
        id: 'q_chk1',
        prompt: 'Ringkas perbedaan negara kesatuan dan federal.',
        topic: 'Praktek Analisis',
        kind: 'checklist',
        checklistHint: ['Sebutkan definisi negara kesatuan', 'Bandingkan dengan federal'],
        explanation: 'Gunakan tabel perbandingan sederhana.',
        pdfPageRef: 'Hal. 3',
        verifyBadge: 'cocok_pdf',
      },
    ],
  });

  const parsed = parseImportedQuizJson(payload, 'sub_hukum');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.quiz.questions.length, 2);
  const mc = parsed.quiz.questions[0];
  assert.equal(mc.options.length, 5);
  assert.equal(mc.correctOptionId, 'opt_1');
  assert.equal(mc.citations.length, 1);

  const chk = parsed.quiz.questions[1];
  assert.equal(chk.kind, 'checklist');
  assert.equal(chk.options.length, 0);
  assert.deepEqual(chk.checklistHint, ['Sebutkan definisi negara kesatuan', 'Bandingkan dengan federal']);

  // Ensure shuffling options keeps correctOptionId valid & grading ignores checklist items
  const shuffled = shuffleQuizQuestions([mc, chk], false, true, () => 0.15);
  const graded = gradeQuizAttempt(shuffled, {q_mc1: 'opt_1'});
  assert.equal(graded.totalCount, 1);
  assert.equal(graded.correctCount, 1);
  assert.equal(graded.scorePercent, 100);
});

test('parseBankQuestionsFromText extracts real A-E questions from collapsed Indonesian PDF text', () => {
  const sampleTwk = [
    '[Halaman 1]',
    'D. Sosial E. Budaya 5 Berikut ini merupakan pilar atau prinsip-prinsip utama nasionalisme, kecuali .... A. Personality B. Unity C. Liberty D. Cognitive E. University',
    '6 Semangat Nasionalisme dibangun berdasarkan konsep nasio - nalisme .... A. NKRI B. Bhinneka tunggal ika C. Cinta tanah air D. Persamaan nasib dan sejarah E. Pancasila Kunci: D',
    '[Halaman 2]',
    '222 TES WAWASAN KEBANGSAAN 8 Nilai utama integritas yang harus dimiliki ASN sebagai pelayan publik adalah .... A. Bertanggung jawab B. Kepedulian C. Disiplin D. Kejujuran E. Rela berkorban',
  ].join('\n');

  const extracted = parseBankQuestionsFromText(sampleTwk, {defaultTopic: 'TWK', maxQuestions: 10});
  assert.equal(extracted.length, 3);

  assert.equal(extracted[0].options.length, 5);
  assert.equal(extracted[0].questionNumber, 5);
  assert.equal(extracted[0].pdfPageRef, 'Hal. 1');
  assert.ok(extracted[0].prompt.includes('prinsip-prinsip'));
  assert.equal(extracted[0].verifyBadge, 'perlu_dicek');
  assert.equal(extracted[0].hasEmbeddedKey, false);
  assert.equal(extracted[0].correctOptionId, '');

  assert.ok(extracted[1].prompt.includes('nasionalisme'));
  assert.equal(extracted[1].questionNumber, 6);
  assert.equal(extracted[1].hasEmbeddedKey, true);
  assert.equal(extracted[1].verifyBadge, 'cocok_pdf');
  assert.equal(extracted[1].correctOptionId, extracted[1].options[3].id);

  assert.equal(extracted[2].questionNumber, 8);
  assert.equal(extracted[2].pdfPageRef, 'Hal. 2');
  assert.equal(extracted[2].options[3].text, 'Kejujuran');
  assert.equal(extracted[2].correctOptionId, '');
});

test('parseAnswerKeyMapFromText and applyAnswerKeysToQuestions attach real PDF keys automatically', () => {
  const sampleTwk = [
    '[Halaman 2]',
    '8 Nilai utama integritas yang harus dimiliki ASN sebagai pelayan publik adalah .... A. Bertanggung jawab B. Kepedulian C. Disiplin D. Kejujuran E. Rela berkorban',
  ].join('\n');
  const extracted = parseBankQuestionsFromText(sampleTwk, {defaultTopic: 'TWK', maxQuestions: 10});
  assert.equal(extracted[0].correctOptionId, '');

  const keyPageText = 'PEMBAHASAN DAN KUNCI JAWABAN\n1. A 5. E 8. D 9. B';
  const keyMap = parseAnswerKeyMapFromText(keyPageText);
  assert.equal(keyMap.get(8), 'D');
  assert.equal(keyMap.get(5), 'E');

  const matched = applyAnswerKeysToQuestions(extracted, keyMap);
  assert.equal(matched[0].hasEmbeddedKey, true);
  assert.equal(matched[0].verifyBadge, 'cocok_pdf');
  assert.equal(matched[0].correctOptionId, matched[0].options[3].id);
  assert.equal(matched[0].conflictNote, undefined);
});

test('resolveQuizApiEndpoint derives generate-quiz and verify-quiz cleanly', () => {
  assert.equal(resolveQuizApiEndpoint('/api/verify-quiz', ''), '/api/verify-quiz');
  assert.equal(
    resolveQuizApiEndpoint('/api/verify-quiz', 'https://my-api.example.com/api/generate-quiz'),
    'https://my-api.example.com/api/verify-quiz',
  );
  assert.equal(
    resolveQuizApiEndpoint('/api/verify-quiz', 'https://my-api.example.com/'),
    'https://my-api.example.com/api/verify-quiz',
  );
  assert.equal(
    resolveQuizApiEndpoint('/api/generate-quiz', 'https://my-api.example.com'),
    'https://my-api.example.com/api/generate-quiz',
  );
});

test('chunkArray splits arrays into bounded batches', () => {
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkArray([], 10), []);
});

test('mergeVerifiedKeysIntoQuiz corrects keys, rejects invalid option IDs, and filters citations', () => {
  const qs: Array<{
    id: string;
    options: Array<{id: string; text: string}>;
    correctOptionId: string;
    explanation: string;
    verifyBadge: 'cocok_pdf' | 'didukung_google' | 'perlu_dicek' | 'manual';
    conflictNote?: string;
    citations: Array<{title: string; url: string}>;
  }> = [
    {
      id: 'q1',
      options: [
        {id: 'opt_a', text: 'Lingkungan hidup'},
        {id: 'opt_d', text: 'Ketuhanan'},
      ],
      correctOptionId: 'opt_d',
      explanation: 'Kunci lama.',
      verifyBadge: 'manual',
      citations: [],
    },
    {
      id: 'q2',
      options: [{id: 'opt_1', text: 'A'}, {id: 'opt_2', text: 'B'}],
      correctOptionId: '',
      explanation: '',
      verifyBadge: 'perlu_dicek',
      conflictNote: 'Belum ada kunci.',
      citations: [],
    },
  ];

  const merged = mergeVerifiedKeysIntoQuiz(qs, [
    {
      id: 'q1',
      correctOptionId: 'opt_a',
      verifyBadge: 'didukung_google',
      explanation: 'Sesuai UU No. 3 Tahun 2002.',
      conflictNote: 'Dikoreksi dari Ketuhanan menjadi Lingkungan hidup.',
      citations: [
        {title: 'UU Pertahanan Negara', url: 'https://peraturan.bpk.go.id'},
        {title: 'Bad', url: 'javascript:alert(1)'},
      ],
    },
    {
      id: 'q2',
      correctOptionId: 'opt_invalid',
      verifyBadge: 'didukung_google',
      explanation: 'Harus diabaikan.',
    },
  ]);

  assert.equal(merged.updatedCount, 1);
  assert.equal(merged.correctedCount, 1);
  assert.equal(merged.skippedCount, 1);
  assert.equal(merged.questions[0].correctOptionId, 'opt_a');
  assert.equal(merged.questions[0].verifyBadge, 'didukung_google');
  assert.equal(merged.questions[0].citations.length, 1);
  assert.equal(merged.questions[1].correctOptionId, '');
});

