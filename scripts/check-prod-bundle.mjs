import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST_DIR = join(process.cwd(), 'dist');
const FORBIDDEN_PATTERNS = [
  'DevVfxLab',
  'DevBalanceLab',
  'DevAudioProfiles',
  'BalanceSimulator',
  'dev-vfx-lab',
  'dev-lab-fab',
  'dev-bal-telemetry-dock',
  '实机特效图书馆',
  '无尽多波压测报告',
  '视觉版本混搭器',
  'registerDevPixelfxPack',
  'sword_slash',
  'scythe_reap',
  'plasma_explosion',
  'katana_slash',
  'arc_crackle_a',
  'cc0_slash',
  'cc0_arc_a',
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push({ full, rel: full.slice(DIST_DIR.length + 1), size: st.size });
  }
  return out;
}

const files = walk(DIST_DIR);
let totalBytes = 0;
const violations = [];

for (const f of files) {
  totalBytes += f.size;
  if (/pixelfx|sword_slash|scythe_reap|plasma_explosion|DevVfxLab|DevAudioProfiles|katana_slash|arc_crackle_a|cc0_slash|cc0_arc_a/i.test(f.rel)) {
    violations.push(`Forbidden file emitted in dist/: ${f.rel}`);
  }
  if (/\.(js|css|html)$/i.test(f.rel)) {
    const text = readFileSync(f.full, 'utf8');
    for (const pat of FORBIDDEN_PATTERNS) {
      if (text.includes(pat)) {
        violations.push(`Forbidden DEV token "${pat}" found in dist/${f.rel}`);
      }
    }
  }
}

console.log(`dist/ files: ${files.length}, total size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
if (violations.length > 0) {
  console.error('❌ PROD BUNDLE GATE FAILED:');
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}
console.log('✅ PROD BUNDLE GATE PASSED: 0 bytes of DevVfxLab / pixelfx DEV assets in dist/!');
