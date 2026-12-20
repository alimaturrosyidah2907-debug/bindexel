import {GoogleGenAI} from '@google/genai';

/**
 * Serverless API handler for PDF / Material Text -> Auto Quiz Generator (A-E + Google Search grounding).
 *
 * Security & Cost Guardrails:
 * - Reads GEMINI_API_KEY strictly from server-side environment variables.
 * - Requires a valid Firebase Auth ID token in Authorization: Bearer <token>.
 * - Enforces payload size, extracted text length (<= 45,000 chars), page range (<= 15),
 *   question count (5..30), daily per-user quota, and 45-second timeout.
 * - Rejects image-only / scanned PDFs clearly without hallucinating questions.
 * - Never persists uploaded document text (`store: false`).
 *
 * Required Env Vars on Serverless Host (Vercel / Cloud Run / Node):
 *   GEMINI_API_KEY       — Google AI API key (server-side only)
 *   FIREBASE_WEB_API_KEY — Public Firebase Web API key (for Identity Toolkit token lookup)
 *   ALLOWED_ORIGIN       — Optional CORS origin (e.g., https://username.github.io)
 */

interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (payload: unknown) => unknown;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

interface GenerateQuizBody {
  subjectName?: string;
  inputType?: 'pdf_material' | 'pdf_bank';
  pageRangeLabel?: string;
  pageCount?: number;
  questionCount?: number;
  difficulty?: 'mudah' | 'sedang' | 'sulit';
  outputMode?: 'multiple_choice' | 'checklist' | 'mixed';
  sourceDocTitle?: string;
  extractedText?: string;
}

const MAX_TEXT_CHARS = 45_000;
const MIN_TEXT_CHARS = 120;
const MAX_PAGES = 15;
const MIN_QUESTIONS = 5;
const MAX_QUESTIONS = 30;
const REQUEST_TIMEOUT_MS = 45_000;
const DAILY_USER_QUOTA = 15;

// Simple in-memory per-instance quota tracker
const quotaMap = new Map<string, {day: string; count: number}>();

function getUtcDayKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

function checkAndIncrementQuota(uid: string): boolean {
  const day = getUtcDayKey();
  const entry = quotaMap.get(uid);
  if (!entry || entry.day !== day) {
    quotaMap.set(uid, {day, count: 1});
    return true;
  }
  if (entry.count >= DAILY_USER_QUOTA) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function verifyFirebaseIdToken(
  authHeader: string | undefined,
  fallbackFirebaseApiKey?: string,
): Promise<{uid: string; email?: string} | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const firebaseApiKey = process.env.FIREBASE_WEB_API_KEY || fallbackFirebaseApiKey;
  if (!firebaseApiKey) return null;

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({idToken}),
    },
  );
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    users?: Array<{localId?: string; email?: string; emailVerified?: boolean}>;
  };
  const user = json.users?.[0];
  if (!user?.localId || user.emailVerified === false) return null;
  return {uid: user.localId, email: user.email};
}

function extractJsonObject(rawText: string): unknown {
  const fenced = rawText.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawText.trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Respons tidak berformat JSON valid.');
  }
}

export async function handleGenerateQuiz(
  req: ReqLike,
  res: ResLike,
  fallbackFirebaseApiKey?: string,
) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
  res.setHeader?.('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader?.('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204);
    res.end?.();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({error: 'Metode tidak didukung. Gunakan POST.'});
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error:
        'Layanan verifikasi otomatis Google belum aktif di server ini.',
    });
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const user = await verifyFirebaseIdToken(authHeader, fallbackFirebaseApiKey);
  if (!user) {
    return res.status(401).json({
      error: 'Masuk dengan akun Google terlebih dahulu agar materi PDF dan referensi Google bisa diproses otomatis.',
    });
  }

  if (!checkAndIncrementQuota(user.uid)) {
    return res.status(429).json({
      error: `Batas harian pembuatan soal otomatis (${DAILY_USER_QUOTA} kali/hari) tercapai. Silakan coba lagi besok.`,
    });
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as GenerateQuizBody;
  const extractedText = String(body.extractedText || '').replace(/\s+/g, ' ').trim();
  if (extractedText.length < MIN_TEXT_CHARS) {
    return res.status(422).json({
      error:
        'Isi teks di rentang halaman PDF ini terlalu sedikit (kemungkinan hasil scan gambar). Pilih rentang halaman lain atau unggah PDF berbasis teks.',
    });
  }
  if (extractedText.length > MAX_TEXT_CHARS) {
    return res.status(413).json({
      error: `Isi halaman melebihi batas sekali proses. Kurangi rentang halaman menjadi maksimal ${MAX_PAGES} halaman.`,
    });
  }

  const pageCount = Number(body.pageCount || 1);
  if (!Number.isFinite(pageCount) || pageCount > MAX_PAGES) {
    return res.status(400).json({error: `Rentang halaman maksimal ${MAX_PAGES} halaman per proses.`});
  }

  const questionCount = Math.min(
    MAX_QUESTIONS,
    Math.max(MIN_QUESTIONS, Math.round(Number(body.questionCount || 10))),
  );
  const difficulty =
    body.difficulty === 'mudah' || body.difficulty === 'sulit' ? body.difficulty : 'sedang';
  const inputType = body.inputType === 'pdf_bank' ? 'pdf_bank' : 'pdf_material';
  const outputMode =
    body.outputMode === 'checklist' || body.outputMode === 'mixed'
      ? body.outputMode
      : 'multiple_choice';
  const subjectName = String(body.subjectName || 'Pelajaran').slice(0, 80);
  const sourceDocTitle = String(body.sourceDocTitle || 'Dokumen PDF').slice(0, 140);
  const pageRangeLabel = String(body.pageRangeLabel || `${pageCount} halaman`).slice(0, 40);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const modeInstruction =
      outputMode === 'checklist'
        ? 'Fokuskan output menjadi tugas praktek checklist step-by-step (kind: "checklist", isi checklistHint array 3-6 langkah konkret).'
        : outputMode === 'mixed'
          ? `Buat sekitar 80% soal Pilihan Ganda 5 opsi (A–E, kind: "multiple_choice") dan 20% tugas praktek step-by-step (kind: "checklist", isi checklistHint).`
          : 'Buat seluruh soal sebagai Pilihan Ganda dengan TEPAT 5 opsi jawaban (mewakili A, B, C, D, E) menggunakan id opt_1 sampai opt_5.';

    const prompt = [
      `Kamu adalah tim penyusun soal resmi, ahli materi, dan verifikator fakta untuk aplikasi belajar Bindexel.`,
      `Mata pelajaran: ${subjectName}. Sumber dokumen: ${sourceDocTitle} (${pageRangeLabel}).`,
      `Jenis dokumen: ${
        inputType === 'pdf_bank'
          ? 'PDF Bank Soal (ambil seluruh butir soal & pilihan A–E dari dokumen, perbaiki salah ketik ringan bila ada, lalu VERIFIKASI ULANG setiap kunci jawaban lewat Google Search).'
          : 'PDF Materi (kolaborasikan isi materi PDF dengan referensi resmi dari Google Search untuk menyusun soal berkualitas tinggi beserta pembahasan yang akurat).'
      }`,
      `Jumlah total butir yang diminta: ${questionCount}. Tingkat kesulitan: "${difficulty}".`,
      modeInstruction,
      `PROSES KOLABORASI WAJIB (PDF + GOOGLE SEARCH):`,
      `1. Pelajari konteks, konsep, dan fakta di dalam TEKS SUMBER PDF.`,
      `2. Gunakan pencarian Google (google_search) untuk MEMVERIFIKASI kebenaran faktual, pasal, undang-undang, definisi resmi, dan angka terbaru bagi SETIAP soal yang kamu susun atau ambil.`,
      `3. Perhatikan dengan teliti kata kunci seperti "kecuali", "yang bukan", "tidak termasuk", dan pengecualian hukum/konsep.`,
      `4. Kunci jawaban ("correctOptionId") WAJIB terikat pada id opsi (misal "opt_3"), BUKAN huruf A/B/C/D/E, dan HARUS BENAR sesuai kolaborasi materi PDF + referensi resmi Google Search.`,
      `5. Jika terdapat kunci bawaan di PDF yang bertentangan dengan fakta resmi hasil pencarian Google, GUNAKAN jawaban yang benar menurut referensi resmi Google Search, tandai verifyBadge: "didukung_google", dan jelaskan singkat koreksinya di "conflictNote".`,
      `6. Setiap soal pilihan ganda WAJIB memiliki 5 opsi yang jelas & masuk akal (A–E).`,
      `7. Gunakan label verifyBadge: "didukung_google" (terverifikasi fakta Google), "cocok_pdf" (sesuai materi PDF & tidak bertentangan), atau "perlu_dicek" (hanya bila referensi benar-benar masih ambigu).`,
      `8. Cantumkan "pdfPageRef" (misal "Hal. 3") berdasarkan penanda [Halaman X] pada teks.`,
      `9. Berikan "explanation" berbahasa Indonesia yang jelas, ringkas (2–3 kalimat), dan menyebutkan dasar hukum / alasan konsep mengapa jawaban tersebut benar.`,
      `10. Jawab HANYA dengan JSON murni tanpa teks pengantar dengan struktur:`,
      `{"title":"...","questions":[{"id":"q_1","prompt":"...","topic":"...","kind":"multiple_choice","options":[{"id":"opt_1","text":"..."},{"id":"opt_2","text":"..."},{"id":"opt_3","text":"..."},{"id":"opt_4","text":"..."},{"id":"opt_5","text":"..."}],"correctOptionId":"opt_2","explanation":"...","pdfPageRef":"Hal. 1","verifyBadge":"didukung_google","conflictNote":"","difficulty":"${difficulty}","checklistHint":[]}]}`,
      `--- TEKS SUMBER ---`,
      extractedText,
    ].join('\n');

    const interaction = await ai.interactions.create(
      {
        model: 'gemini-helium',
        input: prompt,
        tools: [{type: 'google_search'}],
        generation_config: {thinking_level: 'medium'},
        store: false,
        response_format: {type: 'text'},
      },
      {signal: controller.signal},
    );

    const citations: Array<{title: string; url: string}> = [];
    let collectedText = '';

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            if (typeof block.text === 'string') {
              collectedText += block.text;
            }
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && /^https?:\/\//i.test(ann.url)) {
                if (!citations.some((c) => c.url === ann.url)) {
                  citations.push({title: ann.title || ann.url, url: ann.url});
                }
              }
            }
          }
        }
      }
    }
    if (!collectedText && typeof interaction.output_text === 'string') {
      collectedText = interaction.output_text;
    }

    const parsed = extractJsonObject(collectedText) as {
      title?: string;
      questions?: Array<Record<string, unknown>>;
    };
    const rawQuestions = Array.isArray(parsed?.questions) ? parsed.questions : [];
    if (rawQuestions.length === 0) {
      return res.status(502).json({
        error: 'Hasil pembuatan soal kosong. Coba ulangi dengan potongan teks PDF yang lebih jelas.',
      });
    }

    const sanitizedQuestions = rawQuestions.slice(0, MAX_QUESTIONS).map((q, idx) => ({
      ...q,
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q_${idx + 1}`,
      citations: citations.slice(0, 4),
    }));

    return res.status(200).json({
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : `Kuis ${sourceDocTitle}`,
      difficulty,
      sourceType: inputType,
      sourceDocTitle,
      questions: sanitizedQuestions,
      sources: citations.slice(0, 10),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Waktu pemrosesan habis. Kurangi jumlah halaman atau jumlah soal lalu coba lagi.'
        : 'Terjadi kendala saat menghubungi layanan pembuat soal. Periksa konfigurasi server atau coba lagi.';
    return res.status(500).json({error: msg});
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  return handleGenerateQuiz(req, res);
}
