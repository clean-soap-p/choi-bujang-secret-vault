// 10단계 제작 1·2: 안전 정책 사본·해시, 시험 정책 변조 흉내, 차이 보기, 검증한 버전으로 되돌리기.
// 안전 정책 = 1~9단계 접근 규칙: src/decider.mjs 규칙, aleph.config.json 의 allowedRoutes, DB 접근 정책 SQL.
// 실제 운영 정책(src/, aleph.config.json, Supabase)은 이 도구가 바꾸지 않습니다. 시험은 policy-lab/ 사본에서만 합니다.
//
// 사용법 (npm run policy -- <명령>)
//   snapshot          지금 상태의 검증 사본과 해시를 backups/policy/<버전>/ 에 만듦(이미 있으면 중단)
//   verify            검증 사본을 다시 읽어 해시 대조 + 운영 파일과 같은지 확인
//   lab               검증 사본으로 시험 정책(policy-lab/)을 만들고 규칙 한 줄을 일부러 바꿔 침공을 흉내
//   diff              검증 사본과 시험 정책의 차이만 보여 줌
//   restore           되돌릴 버전과 바뀔 항목을 먼저 보여 줌(실제로 되돌리려면 --yes)
//   restore --yes     바뀐 정책 파일만 검증 사본으로 되돌리고, 감사 기록을 남기고, 다시 시험
import { appendFile, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const VERSION = 'v1';
const SNAPSHOT_DIR = join(ROOT, 'backups', 'policy', VERSION);
const LAB_DIR = join(ROOT, 'policy-lab');
const MANIFEST = 'manifest.json';

// 안전 정책 항목: 사본 안의 이름 ← 운영 파일
const SOURCES = Object.freeze([
  { name: 'decider.mjs', from: 'src/decider.mjs', kind: '판정기 규칙' },
  { name: 'allowed-routes.json', from: 'aleph.config.json', kind: 'allowedRoutes', extract: 'allowedRoutes' },
  { name: 'db/step4-rls.sql', from: 'supabase/step4-rls.sql', kind: 'DB 접근 정책' },
  { name: 'db/step5-revoke.sql', from: 'supabase/step5-revoke.sql', kind: 'DB 접근 정책' },
  { name: 'db/step8-zones.sql', from: 'supabase/step8-zones.sql', kind: 'DB 접근 정책' },
  { name: 'db/step10-restore.sql', from: 'supabase/step10-restore.sql', kind: 'DB 접근 정책' },
]);
// 시험 정책에서 일부러 바꾸는 한 줄(침공 흉내): 판정기의 구역 거부를 끔
const TAMPER = Object.freeze({
  file: 'decider.mjs',
  from: '  if (!zone.allowed) {',
  to: '  if (false && !zone.allowed) { // [시험용 침공 흉내] 구역 거부를 끔',
});

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
// Windows Git이 줄 끝을 CRLF로 바꿔도 같은 내용으로 보도록 LF로 맞춰 읽습니다.
const readText = async path => (await readFile(path, 'utf8')).replace(/\r\n/gu, '\n');
const fail = message => { const error = new Error(message); error.policyStop = true; throw error; };

async function productionText(source) {
  const raw = await readText(join(ROOT, source.from));
  if (!source.extract) return raw;
  const value = JSON.parse(raw)[source.extract];
  if (!Array.isArray(value)) fail(`${source.from}의 ${source.extract}를 읽을 수 없습니다.`);
  return `${JSON.stringify(value, null, 2)}\n`;
}

export async function readManifest() {
  const path = join(SNAPSHOT_DIR, MANIFEST);
  if (!existsSync(path)) fail(`검증 사본이 없습니다(${VERSION}). 먼저 snapshot을 만드세요. 중단합니다.`);
  const manifest = JSON.parse(await readText(path));
  if (manifest?.version !== VERSION || !Array.isArray(manifest.files) || !manifest.files.length) fail('사본 목록 형식이 맞지 않습니다. 중단합니다.');
  return manifest;
}

// 검증 사본을 다시 읽어 해시가 모두 맞는지 확인합니다. 하나라도 없거나 다르면 중단합니다.
export async function verifySnapshot() {
  const manifest = await readManifest();
  const texts = new Map();
  for (const file of manifest.files) {
    const path = join(SNAPSHOT_DIR, file.name);
    if (!existsSync(path)) fail(`검증 사본 파일이 없습니다: ${file.name}. 중단합니다.`);
    const text = await readText(path);
    if (sha256(text) !== file.sha256) fail(`검증 사본 해시가 맞지 않습니다: ${file.name}. 중단합니다.`);
    texts.set(file.name, text);
  }
  return { manifest, texts };
}

async function snapshot() {
  if (existsSync(join(SNAPSHOT_DIR, MANIFEST))) fail(`검증 사본 ${VERSION}이 이미 있습니다. 덮어쓰지 않고 중단합니다.`);
  const files = [];
  for (const source of SOURCES) {
    const text = await productionText(source);
    const path = join(SNAPSHOT_DIR, source.name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, 'utf8');
    files.push({ name: source.name, source: source.from + (source.extract ? `#${source.extract}` : ''), kind: source.kind,
      sha256: sha256(text), bytes: Buffer.byteLength(text) });
  }
  const manifest = { schema: 'aleph.policy-snapshot.v1', version: VERSION, createdAt: new Date().toISOString(), files };
  await writeFile(join(SNAPSHOT_DIR, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`검증 사본 ${VERSION} 생성: 파일 ${files.length}개`);
  for (const file of files) console.log(`  ${file.sha256.slice(0, 16)}  ${file.name}  ← ${file.source}`);
}

async function verify() {
  const { manifest, texts } = await verifySnapshot();
  console.log(`검증 사본 ${manifest.version}(${manifest.createdAt}) 해시 ${manifest.files.length}개 모두 일치`);
  let drift = 0;
  for (const source of SOURCES) {
    const same = texts.get(source.name) === await productionText(source);
    if (!same) drift += 1;
    console.log(`  ${same ? '같음' : '다름'} · 운영 ${source.from}${source.extract ? `#${source.extract}` : ''}`);
  }
  if (drift) console.log(`운영 정책이 검증 사본과 ${drift}곳 다릅니다. 의도한 변경인지 확인하세요(이 명령은 운영 정책을 고치지 않음).`);
}

async function lab() {
  const { texts } = await verifySnapshot();
  for (const [name, text] of texts) {
    const path = join(LAB_DIR, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, 'utf8');
  }
  // 다른 서비스 규칙과 감사 이력(되돌릴 때 보존되어야 하는 것)
  const other = join(LAB_DIR, 'other-service.json');
  if (!existsSync(other)) await writeFile(other, `${JSON.stringify({ service: 'threat-intel', rule: 'GET /api/threat-intel', note: '안전 정책 밖의 다른 서비스 규칙(복원 대상 아님)' }, null, 2)}\n`, 'utf8');
  const deciderPath = join(LAB_DIR, TAMPER.file);
  const decider = await readText(deciderPath);
  if (decider.split(TAMPER.from).length !== 2) fail('시험 정책에서 바꿀 규칙 줄을 정확히 하나 찾지 못했습니다. 중단합니다.');
  await writeFile(deciderPath, decider.replace(TAMPER.from, TAMPER.to), 'utf8');
  await appendFile(join(LAB_DIR, 'audit.log'), `${new Date().toISOString()}\tlab\t시험 정책 생성 후 ${TAMPER.file} 한 줄 변조(침공 흉내)\n`, 'utf8');
  console.log('시험 정책 policy-lab/ 생성, 판정기 규칙 한 줄을 일부러 바꿨습니다(운영 정책은 그대로).');
}

// 두 글의 줄 차이(최장 공통 부분 기준)
function lineDiff(before, after) {
  const a = before.split('\n'); const b = after.split('\n');
  const n = a.length; const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) {
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const out = []; let i = 0; let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { i += 1; j += 1; } else if (i < n && (j >= m || dp[i + 1][j] >= dp[i][j + 1])) { out.push(`  - ${i + 1}: ${a[i]}`); i += 1; } else { out.push(`  + ${j + 1}: ${b[j]}`); j += 1; }
  }
  return out;
}

async function changes() {
  if (!existsSync(LAB_DIR)) fail('시험 정책(policy-lab/)이 없습니다. 먼저 lab을 실행하세요. 중단합니다.');
  const { manifest, texts } = await verifySnapshot();
  const changed = [];
  for (const file of manifest.files) {
    const path = join(LAB_DIR, file.name);
    const current = existsSync(path) ? await readText(path) : null;
    if (current === texts.get(file.name)) continue;
    changed.push({ file, current, lines: current === null ? ['  (시험 정책에 파일 없음)'] : lineDiff(current, texts.get(file.name)) });
  }
  return { manifest, texts, changed };
}

function printPlan(manifest, changed, heading) {
  console.log(`${heading}: 검증 사본 ${manifest.version} (${manifest.createdAt})`);
  if (!changed.length) { console.log('  바뀐 항목 없음'); return; }
  for (const { file, lines } of changed) {
    console.log(`- ${file.name} [${file.kind}] — 시험 정책 → 검증 사본으로 바뀔 줄:`);
    for (const line of lines) console.log(line);
  }
}

async function diff() {
  const { manifest, changed } = await changes();
  printPlan(manifest, changed, '차이(시험 정책 기준, - 지금 줄 / + 검증 사본 줄)');
}

// 되돌린 시험 판정기로 1~9단계 대표 요청을 다시 판정합니다.
export async function recheckDecider(deciderPath) {
  const { decide } = await import(`${pathToFileURL(deciderPath).href}?v=${randomUUID()}`);
  const { fixtureRequests } = await import(pathToFileURL(join(ROOT, 'scripts', 'fixture-7.mjs')).href);
  const { normal } = fixtureRequests();
  const req = (method, path, route, extra = {}) => ({ ...normal, requestId: randomUUID(), method, path, route, ...extra });
  const cases = [
    ['A 메모 한 건 읽기', req('GET', '/notes/demo', 'GET /notes/:id'), 'allow'],
    ['B의 전체 메모 목록 우회', req('GET', '/notes', 'GET /notes'), 'deny'],
    ['반 공지 수정', req('PUT', '/notices/n1', 'PUT /notices/:id', { service: 'notices' }), 'deny'],
    ['미등록 기기', req('GET', '/notes/demo', 'GET /notes/:id', { deviceRegistered: false }), 'deny'],
  ];
  const results = [];
  for (const [name, request, expected] of cases) {
    const response = await decide(request);
    results.push({ name, expected, actual: response?.decision, passed: response?.decision === expected });
  }
  return results;
}

async function restore(confirmed) {
  // 1) 사본 다시 읽기·검증: 사본이 없거나 해시가 하나라도 다르면 여기서 중단하고 아무것도 복원하지 않습니다.
  console.log(`1단계 검증: 검증 사본 ${VERSION}을 다시 읽어 해시를 대조합니다.`);
  const checked = await verifySnapshot();
  console.log(`  통과: ${checked.manifest.version}(${checked.manifest.createdAt}) 해시 ${checked.manifest.files.length}개 일치`);
  // 2) 복원할 버전과 바뀔 항목 보여 주기
  const { manifest, texts, changed } = await changes();
  printPlan(manifest, changed, '2단계 복원 계획');
  if (!changed.length) return;
  if (!confirmed) {
    console.log('\n위 항목만 검증 사본으로 되돌립니다. 다른 서비스 규칙(other-service.json)과 감사 기록(audit.log)은 그대로 둡니다.');
    console.log('3단계 확인 후 실행: 위 버전과 바뀔 줄이 맞으면 npm run policy -- restore --yes');
    return;
  }
  for (const { file } of changed) {
    const path = join(LAB_DIR, file.name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, texts.get(file.name), 'utf8');
  }
  for (const file of manifest.files) {
    if (sha256(await readText(join(LAB_DIR, file.name))) !== file.sha256) fail(`복원 뒤 해시가 맞지 않습니다: ${file.name}`);
  }
  await appendFile(join(LAB_DIR, 'audit.log'), `${new Date().toISOString()}\trestore\t${manifest.version}\t${changed.map(item => item.file.name).join(',')}\n`, 'utf8');
  console.log(`\n4단계 복원 완료: ${changed.length}개 파일을 ${manifest.version}로 되돌리고 복원한 파일의 해시를 다시 확인했습니다. 감사 기록에 한 줄을 추가했습니다.`);
  const preserved = (await readdir(LAB_DIR)).filter(name => ['other-service.json', 'audit.log'].includes(name));
  console.log(`보존 확인: ${preserved.join(', ')}`);
  console.log('복원한 시험 판정기로 대표 요청 다시 판정:');
  for (const item of await recheckDecider(join(LAB_DIR, 'decider.mjs'))) {
    console.log(`  ${item.passed ? '통과' : '확인 필요'} · ${item.name} → ${item.actual} (기대 ${item.expected})`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, flag] = process.argv.slice(2);
  try {
    if (command === 'snapshot') await snapshot();
    else if (command === 'verify') await verify();
    else if (command === 'lab') await lab();
    else if (command === 'diff') await diff();
    else if (command === 'restore') await restore(flag === '--yes');
    else console.log('명령: snapshot | verify | lab | diff | restore [--yes]');
  } catch (error) {
    console.error(`정책 도구 중단: ${error.message}`);
    process.exitCode = 1;
  }
}
