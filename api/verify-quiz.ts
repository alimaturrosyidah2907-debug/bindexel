import {GoogleGenAI} from '@google/genai';

/**
 * Serverless API handler to verify quiz answer keys against Google Search references.
 *
 * Security & Cost Guardrails:
 * - Reads GEMINI_API_KEY strictly from server-side environment variables.
 * - Requires a valid Firebase Auth ID token in Authorization: Bearer <token>.
 * - Processes up to 10 questions per request with a 45-second timeout and daily per-user quota.
 * - Never persists user question content (`store: false`).
 * - Strictly validates every returned `correctOptionId` against the actual option IDs sent.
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

interface QuestionInput {
  id: string;
  prompt: string;
  topic?: string;
  options: Array<{id: string; text: string}>;
  currentCorrectOptionId?: string;
}

interface VerifyQuizBody {
  subjectName?: string;
  questions?: QuestionInput[];
}

const MAX_BATCH = 10;
const REQUEST_TIMEOUT_MS = 45_000;
const DAILY_VERIFY_QUOTA = 40;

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
  if (entry.count >= DAILY_VERIFY_QUOTA) {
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
    throw new Error('Respons verifikasi tidak berformat JSON valid.');
  }
}

export async function handleVerifyQuiz(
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
        'Layanan verifikasi Google belum dikonfigurasi di server. Pastikan secret GEMINI_API_KEY sudah aktif.',
    });
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const user = await verifyFirebaseIdToken(authHeader, fallbackFirebaseApiKey);
  if (!user) {
    return res.status(401).json({
      error: 'Masuk dengan akun Google terlebih dahulu untuk memverifikasi kunci jawaban otomatis.',
    });
  }

  if (!checkAndIncrementQuota(user.uid)) {
    return res.status(429).json({
      error: `Batas harian verifikasi (${DAILY_VERIFY_QUOTA} permintaan/hari) tercapai. Silakan coba lagi besok.`,
    });
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as VerifyQuizBody;
  const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
  const validQuestions: QuestionInput[] = rawQuestions
    .slice(0, MAX_BATCH)
    .filter(
      (q): q is QuestionInput =>
        Boolean(q && typeof q.id === 'string' && typeof q.prompt === 'string' && Array.isArray(q.options) && q.options.length >= 2),
    )
    .map((q) => ({
      id: q.id.trim().slice(0, 80),
      prompt: q.prompt.trim().slice(0, 1200),
      topic: typeof q.topic === 'string' ? q.topic.trim().slice(0, 80) : undefined,
      currentCorrectOptionId:
        typeof q.currentCorrectOptionId === 'string' ? q.currentCorrectOptionId.trim().slice(0, 80) : undefined,
      options: q.options
        .slice(0, 6)
        .filter((o) => o && typeof o.id === 'string' && typeof o.text === 'string' && o.text.trim())
        .map((o) => ({id: o.id.trim().slice(0, 80), text: o.text.trim().slice(0, 300)})),
    }))
    .filter((q) => q.options.length >= 2 && q.prompt.length >= 5);

  if (validQuestions.length === 0) {
    return res.status(400).json({error: 'Tidak ada soal pilihan ganda valid untuk diverifikasi.'});
  }

  const subjectName = String(body.subjectName || 'Umum').slice(0, 80);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const formattedQuestions = validQuestions.map((q, idx) => ({
      no: idx + 1,
      id: q.id,
      prompt: q.prompt,
      options: q.options,
      currentCorrectOptionId: q.currentCorrectOptionId || '',
    }));

    const prompt = [
      `Kamu adalah pemeriksa fakta dan verifikator kunci jawaban ujian resmi berbahasa Indonesia untuk pelajaran "${subjectName}".`,
      `Gunakan pencarian Google (google_search) untuk memverifikasi SETIAP soal berikut terhadap referensi resmi dan terpercaya (misalnya Undang-Undang, UUD 1945, peraturan pemerintah, Kemdikbud, BKN, KemenpanRB, buku ajar resmi).`,
      `ATURAN WAJIB:`,
      `1. Kunci jawaban ("correctOptionId") HARUS mengikuti kebenaran fakta berdasarkan hasil pencarian Google — bukan menebak dan bukan sekadar mengikuti currentCorrectOptionId.`,
      `2. "correctOptionId" WAJIB berisi salah satu nilai "id" persis dari array "options" soal tersebut (misalnya "opt_1_1"), BUKAN huruf A/B/C/D/E.`,
      `3. Perhatikan kata jebakan seperti "kecuali", "yang bukan", "tidak termasuk", atau pasal tertentu.`,
      `4. Jika kamu sangat yakin berdasarkan referensi Google, isi "confidence": "tinggi". Jika cukup yakin: "sedang". Jika soal ambigu/referensi tidak pasti: "rendah" dan kosongkan atau jelaskan alasannya di "conflictNote".`,
      `5. Tulis "explanation" singkat (1–3 kalimat bahasa Indonesia) yang menjelaskan MENGAPA opsi tersebut benar beserta rujukan pasal/konsep/sumbernya.`,
      `6. Jika "currentCorrectOptionId" sebelumnya ada dan berbeda dari hasil verifikasi Google, isi "conflictNote" dengan penjelasan koreksi singkat (contoh: "Dikoreksi berdasarkan UU No. 3 Tahun 2002: jawaban yang benar adalah ..."). Jika sudah sama atau sebelumnya kosong, isi "".`,
      `7. Jawab HANYA JSON murni tanpa teks pengantar:`,
      `{"results":[{"id":"...","correctOptionId":"...","confidence":"tinggi","explanation":"...","conflictNote":""}]}`,
      ``,
      `DATA SOAL:`,
      JSON.stringify(formattedQuestions),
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
      results?: Array<{
        id?: string;
        correctOptionId?: string;
        confidence?: string;
        explanation?: string;
        conflictNote?: string;
      }>;
    };
    const rawResults = Array.isArray(parsed?.results) ? parsed.results : [];
    const inputMap = new Map(validQuestions.map((q) => [q.id, q]));

    const verifiedResults = rawResults
      .map((r) => {
        const id = typeof r?.id === 'string' ? r.id.trim() : '';
        const original = inputMap.get(id);
        if (!original) return null;
        const returnedOptId = typeof r.correctOptionId === 'string' ? r.correctOptionId.trim() : '';
        const isValidOpt = original.options.some((o) => o.id === returnedOptId);
        if (!isValidOpt) return null;

        const conf =
          r.confidence === 'tinggi' || r.confidence === 'sedang' || r.confidence === 'rendah'
            ? r.confidence
            : 'sedang';

        return {
          id,
          correctOptionId: returnedOptId,
          confidence: conf,
          verifyBadge: conf === 'rendah' ? ('perlu_dicek' as const) : ('didukung_google' as const),
          explanation: typeof r.explanation === 'string' ? r.explanation.trim().slice(0, 1200) : '',
          conflictNote: typeof r.conflictNote === 'string' ? r.conflictNote.trim().slice(0, 400) : '',
          citations: citations.slice(0, 4),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (verifiedResults.length === 0) {
      return res.status(502).json({
        error: 'Verifikasi Google tidak mengembalikan hasil yang cocok dengan opsi soal. Coba ulangi beberapa saat lagi.',
      });
    }

    return res.status(200).json({
      results: verifiedResults,
      sources: citations.slice(0, 10),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Waktu verifikasi Google habis. Coba ulangi dengan jumlah soal lebih sedikit.'
        : 'Terjadi kendala saat memverifikasi kunci melalui Google Search. Silakan coba lagi.';
    return res.status(500).json({error: msg});
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  return handleVerifyQuiz(req, res);
}
