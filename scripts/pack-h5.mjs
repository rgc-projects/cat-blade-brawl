import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const releasesDir = path.join(rootDir, 'releases');
const stagingRoot = path.join(releasesDir, '.staging');
const folderName = 'cat-blade-brawl';
const stagedGameDir = path.join(stagingRoot, folderName);
const outZip = path.join(releasesDir, `${folderName}-h5.zip`);

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('dist/index.html not found. Run `npm run build` first.');
}

const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
if (html.includes('src="/assets/') || html.includes('href="/assets/')) {
  throw new Error('dist/index.html contains absolute /assets/ paths! Ensure `base: "./"` is set in vite.config.ts.');
}

fs.rmSync(stagingRoot, { recursive: true, force: true });
fs.mkdirSync(stagedGameDir, { recursive: true });
fs.cpSync(distDir, stagedGameDir, { recursive: true });
// 官网落地页仅部署于 Cloudflare Web，严禁打入 TapTap 小游戏 H5 包体
fs.rmSync(path.join(stagedGameDir, 'official'), { recursive: true, force: true });
fs.rmSync(outZip, { force: true });

if (process.platform === 'win32') {
  // Use .NET ZipArchive with POSIX forward slashes so Linux unzip servers unpack directories cleanly
  const psScript = [
    'Add-Type -AssemblyName System.IO.Compression;',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
    `$src = [System.IO.Path]::GetFullPath('${stagingRoot}');`,
    `$dst = [System.IO.Path]::GetFullPath('${outZip}');`,
    '$zip = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create);',
    'try {',
    '  Get-ChildItem -Path $src -Recurse -File | ForEach-Object {',
    '    $rel = $_.FullName.Substring($src.Length + 1).Replace("\\", "/");',
    '    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null;',
    '  }',
    '} finally {',
    '  $zip.Dispose();',
    '}',
  ].join(' ');
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-q', outZip, folderName], { cwd: stagingRoot, stdio: 'inherit' });
}

fs.rmSync(stagingRoot, { recursive: true, force: true });

const stat = fs.statSync(outZip);
const kb = (stat.size / 1024).toFixed(2);
console.log(`\n[pack:h5] Packed TapTap H5 ZIP: ${outZip} (${kb} KB)`);
console.log(`[pack:h5] Structure: ${folderName}/index.html + ${folderName}/assets/*`);
