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

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export async function hashSaltedCredential(
  secret: string,
  existingSalt?: string
): Promise<{hash: string; salt: string}> {
  const saltBytes = existingSalt ? hexToBytes(existingSalt) : crypto.getRandomValues(new Uint8Array(16));
  const salt = existingSalt || bytesToHex(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hash: bytesToHex(new Uint8Array(derived)),
    salt,
  };
}

export async function verifySaltedCredential(
  secret: string,
  expectedHash: string,
  salt: string
): Promise<boolean> {
  if (!secret || !expectedHash || !salt) return false;
  const {hash} = await hashSaltedCredential(secret, salt);
  if (hash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

/**
 * Menghapus latar belakang foto di sisi klien menggunakan flood-fill dari tepi kanvas
 * berdasarkan warna sudut dominan + toleransi warna & feathering halus.
 */
export async function removeImageBackground(
  dataUrl: string,
  tolerance: number = 38,
  maxDimension: number = 760
): Promise<string> {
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

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  // Sample average color from the 4 corners
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  let validCorners = 0;
  for (const idx of corners) {
    if (d[idx + 3] > 20) {
      refR += d[idx];
      refG += d[idx + 1];
      refB += d[idx + 2];
      validCorners++;
    }
  }
  if (validCorners === 0) return dataUrl;
  refR /= validCorners;
  refG /= validCorners;
  refB /= validCorners;

  const total = width * height;
  const visited = new Uint8Array(total);
  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const colorDist = (pxIdx: number) => {
    const i = pxIdx * 4;
    const dr = d[i] - refR;
    const dg = d[i + 1] - refG;
    const db = d[i + 2] - refB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const hardThresh = Math.max(8, tolerance * 1.45);
  const featherThresh = hardThresh + 24;

  // Seed flood-fill from all 4 edges
  for (let x = 0; x < width; x++) {
    const top = x;
    const bot = (height - 1) * width + x;
    if (!visited[top] && colorDist(top) <= hardThresh) {
      visited[top] = 1;
      queue[tail++] = top;
    }
    if (!visited[bot] && colorDist(bot) <= hardThresh) {
      visited[bot] = 1;
      queue[tail++] = bot;
    }
  }
  for (let y = 0; y < height; y++) {
    const left = y * width;
    const right = y * width + (width - 1);
    if (!visited[left] && colorDist(left) <= hardThresh) {
      visited[left] = 1;
      queue[tail++] = left;
    }
    if (!visited[right] && colorDist(right) <= hardThresh) {
      visited[right] = 1;
      queue[tail++] = right;
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    removed[curr] = 1;
    const cx = curr % width;
    const cy = Math.floor(curr / width);

    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < width - 1 ? curr + 1 : -1,
      cy > 0 ? curr - width : -1,
      cy < height - 1 ? curr + width : -1,
    ];
    for (const nb of neighbors) {
      if (nb >= 0 && !visited[nb]) {
        visited[nb] = 1;
        if (colorDist(nb) <= hardThresh) {
          queue[tail++] = nb;
        }
      }
    }
  }

  // Apply transparency & soft edge feathering
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (removed[p]) {
      d[i + 3] = 0;
    } else if (visited[p]) {
      const dist = colorDist(p);
      if (dist < featherThresh) {
        const factor = Math.max(0, Math.min(1, (dist - hardThresh) / 24));
        d[i + 3] = Math.round(d[i + 3] * factor);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Export transparent WebP under 145KB
  let quality = 0.86;
  let output = canvas.toDataURL('image/webp', quality);
  while (output.length * 0.75 > 145 * 1024 && quality > 0.3) {
    quality -= 0.12;
    output = canvas.toDataURL('image/webp', quality);
  }
  return output;
}
