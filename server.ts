import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {createServer as createViteServer} from 'vite';
import {handleGenerateQuiz} from './api/generate-quiz';
import {handleVerifyQuiz} from './api/verify-quiz';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function loadPublicFirebaseApiKey(): string | undefined {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return undefined;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {apiKey?: string};
    return typeof raw.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim() : undefined;
  } catch {
    return undefined;
  }
}

const fallbackFirebaseApiKey = loadPublicFirebaseApiKey();

async function startServer() {
  const app = express();
  app.use(express.json({limit: '2mb'}));

  app.all('/api/generate-quiz', async (req, res) => {
    await handleGenerateQuiz(
      {
        method: req.method,
        headers: req.headers,
        body: req.body,
      },
      {
        status: (code: number) => {
          res.status(code);
          return {
            status: (c: number) => {
              res.status(c);
              return res as unknown as {
                status: (x: number) => never;
                json: (p: unknown) => unknown;
              };
            },
            json: (payload: unknown) => res.json(payload),
            setHeader: (n: string, v: string) => res.setHeader(n, v),
            end: () => res.end(),
          };
        },
        json: (payload: unknown) => res.json(payload),
        setHeader: (name: string, value: string) => res.setHeader(name, value),
        end: () => res.end(),
      },
      fallbackFirebaseApiKey,
    );
  });

  app.all('/api/verify-quiz', async (req, res) => {
    await handleVerifyQuiz(
      {
        method: req.method,
        headers: req.headers,
        body: req.body,
      },
      {
        status: (code: number) => {
          res.status(code);
          return {
            status: (c: number) => {
              res.status(c);
              return res as unknown as {
                status: (x: number) => never;
                json: (p: unknown) => unknown;
              };
            },
            json: (payload: unknown) => res.json(payload),
            setHeader: (n: string, v: string) => res.setHeader(n, v),
            end: () => res.end(),
          };
        },
        json: (payload: unknown) => res.json(payload),
        setHeader: (name: string, value: string) => res.setHeader(name, value),
        end: () => res.end(),
      },
      fallbackFirebaseApiKey,
    );
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
    res.json({ok: true, quizGeneratorConfigured: Boolean(process.env.GEMINI_API_KEY)});
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bindexel server ready on http://localhost:${PORT}`);
  });
}

void startServer();
