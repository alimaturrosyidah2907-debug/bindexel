// Web Crypto API helpers for 4-digit PIN hashing (SHA-256), AES-GCM secret journal encryption,
// and HTML5 Canvas client-side WebP compression (< 150 KB).

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`pixelbind-pin:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: 60000, hash: 'SHA-256'},
    keyMaterial,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSecretText(plainText: string, pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(12));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(pin, salt);
  const cipher = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv},
    key,
    new TextEncoder().encode(plainText)
  );
  const payload = {
    s: btoa(String.fromCharCode(...salt)),
    i: btoa(String.fromCharCode(...iv)),
    c: btoa(String.fromCharCode(...new Uint8Array(cipher))),
  };
  return JSON.stringify(payload);
}

export async function decryptSecretText(encryptedPayload: string, pin: string): Promise<string> {
  const parsed = JSON.parse(encryptedPayload) as {s: string; i: string; c: string};
  const fromB64 = (str: string) => Uint8Array.from(atob(str), (ch) => ch.charCodeAt(0));
  const salt = fromB64(parsed.s);
  const iv = fromB64(parsed.i);
  const cipher = fromB64(parsed.c);
  const key = await deriveAesKey(pin, salt);
  const plainBuf = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, cipher);
  return new TextDecoder().decode(plainBuf);
}

export async function compressImageToWebP(
  file: File,
  maxBytes: number = 145 * 1024,
  maxDimension: number = 960
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak didukung'));
    image.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.82;
  let output = canvas.toDataURL('image/webp', quality);
  while (output.length * 0.75 > maxBytes && quality > 0.25) {
    quality -= 0.12;
    output = canvas.toDataURL('image/webp', quality);
  }
  return output;
}
