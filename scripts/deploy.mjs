import { execSync } from 'child_process';
import { readdirSync, readFileSync } from 'fs';

// ── Deploy config ─────────────────────────────────────────────────────────────
const S3_BUCKET  = 'grihscape-frontend';
const CF_DIST_ID = 'E1N5W6BEZ9G8BY';
// ─────────────────────────────────────────────────────────────────────────────

function run(label, cmd) {
  console.log(`\n[${label}] ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

console.log('=== Grihascape FE Deploy ===\n');

// 0/3 — preflight: only committed, pushed, tested code from main may go live
const sh = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();
const fail = (msg) => { console.error(`\n[0/3 PREFLIGHT] ✖ ${msg}\nDeploy aborted.`); process.exit(1); };
if (process.argv.includes('--skip-checks')) {
  console.warn('[0/3 PREFLIGHT] ⚠️  --skip-checks: deploying without preflight checks');
} else {
  const branch = sh('git rev-parse --abbrev-ref HEAD');
  if (branch !== 'main') fail(`on branch "${branch}" — deploy from main only.`);
  const dirty = sh('git status --porcelain');
  if (dirty) fail(`uncommitted changes:\n${dirty}`);
  sh('git fetch -q origin main');
  if (sh('git rev-parse HEAD') !== sh('git rev-parse origin/main')) fail('local main differs from origin/main — pull / push first.');
  run('0/3 TESTS', 'npm test');
}

run('1/3 BUILD', 'npm run build');
// The bundle must point at the live API and must not contain secrets or dev-only switches
const bundle = readdirSync('dist/assets').filter(f => f.endsWith('.js')).map(f => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
if (!bundle.includes('https://api.grihscape.com')) fail('build does not point at https://api.grihscape.com');
if (/localhost:5001|JWT_|SMTP_|DATABASE_URL|sk-ant-/.test(bundle)) fail('build contains localhost or secret-looking values');
run('2/3 S3 SYNC', `aws s3 sync dist/ s3://${S3_BUCKET}`);
try {
  run('3/3 CF INVALIDATE', `aws cloudfront create-invalidation --distribution-id ${CF_DIST_ID} --paths "/*"`);
} catch {
  console.warn('\n[3/3 CF INVALIDATE] Warning: cache invalidation failed — files are live on S3 but CDN cache may take up to 24h to refresh. Fix CloudFront permissions to invalidate instantly.');
}

console.log('\n=== Deploy complete — live in ~1 min ===');
