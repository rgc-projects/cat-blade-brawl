import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'public', 'audio', 'bgm');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbb-bgm-bake-'));
fs.mkdirSync(outDir, { recursive: true });

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  throw new Error('Chrome/Edge executable not found on this machine.');
}

const PORT = 5179;
const VITE_URL = process.env.VITE_URL || 'http://127.0.0.1:5175/';
let totalBytes = 0;
let count = 0;

let browserProc = null;

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const u = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (req.method === 'POST' && u.pathname === '/upload') {
    const fileName = path.basename(u.searchParams.get('file') || '');
    const loopDur = u.searchParams.get('loopDur') || '?';
    if (!fileName.endsWith('.mp3')) {
      res.writeHead(400);
      res.end('invalid file');
      return;
    }

    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const wavBuf = Buffer.concat(chunks);
        const wavPath = path.join(tmpDir, fileName.replace(/\.mp3$/, '.wav'));
        const mp3Path = path.join(outDir, fileName);
        fs.writeFileSync(wavPath, wavBuf);

        execFileSync(
          'ffmpeg',
          [
            '-y',
            '-v',
            'error',
            '-i',
            wavPath,
            '-codec:a',
            'libmp3lame',
            '-b:a',
            '192k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-write_xing',
            '1',
            mp3Path,
          ],
          { stdio: 'inherit' },
        );
        fs.rmSync(wavPath, { force: true });

        const size = fs.statSync(mp3Path).size;
        totalBytes += size;
        count++;
        console.log(
          `[bake-bgm] (${String(count).padStart(2, '0')}/20) ${fileName.padEnd(24)} loop=${Number(loopDur).toFixed(3)}s -> ${(size / 1024).toFixed(1)} KB`,
        );

        res.writeHead(200);
        res.end('ok');
      } catch (err) {
        console.error('[bake-bgm] encode failed:', err);
        res.writeHead(500);
        res.end('encode error');
      }
    });
    return;
  }

  if (req.method === 'POST' && u.pathname === '/done') {
    res.writeHead(200);
    res.end('done');
    console.log(
      `\n[bake-bgm] SUCCESS: baked ${count} static MP3 tracks into ${outDir} (total ${(totalBytes / 1024).toFixed(1)} KB = ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`,
    );
    setTimeout(() => {
      try {
        browserProc?.kill();
      } catch {}
      server.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
      process.exit(0);
    }, 250);
    return;
  }

  res.writeHead(404);
  res.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  const targetUrl = `${VITE_URL}?bakeBgm=${encodeURIComponent(`http://127.0.0.1:${PORT}`)}`;
  console.log(`[bake-bgm] Receiver ready on :${PORT}. Launching headless browser: ${browserExe}`);
  browserProc = spawn(
    browserExe,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
      `--user-data-dir=${path.join(tmpDir, 'profile')}`,
      targetUrl,
    ],
    { stdio: 'ignore' },
  );
  browserProc.on('error', (err) => {
    console.error('[bake-bgm] Failed to launch browser:', err);
    process.exit(1);
  });
});

setTimeout(() => {
  console.error('[bake-bgm] Timed out after 120s');
  try {
    browserProc?.kill();
  } catch {}
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(1);
}, 120_000);
