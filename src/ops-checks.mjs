// 12단계: 작전실의 판정기·복구 버전 확인(DB 없이 실행). 서버 함수(src/ops-api.mjs)와 자기 점검(src/attack-check.mjs)이 함께 씁니다.
// DB 클라이언트를 불러오지 않으므로 저장소를 새로 받은 격리 환경에서도 실행됩니다.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { decide, RULE_IDS } from './decider.mjs';
import { fixtureRequests } from '../scripts/fixture-7.mjs';

const sha256Hex = text => createHash('sha256').update(text, 'utf8').digest('hex');

// 판정기: 서버 함수가 지금 src/decider.mjs 를 가상 요청 5건으로 실행합니다(심판 판정 아님).
export async function deciderSection() {
  const { normal, suspicious } = fixtureRequests();
  const req = (extra = {}) => ({ ...normal, requestId: randomUUID(), at: new Date().toISOString(), ...extra });
  const cases = [
    ['본인 메모 한 건 읽기', req(), 'allow'],
    ['메모 전체 목록 우회', req({ path: '/notes', route: 'GET /notes' }), 'deny'],
    ['반 공지 수정', req({ method: 'PUT', path: '/notices/n1', route: 'PUT /notices/:id', service: 'notices' }), 'deny'],
    ['미등록 기기', req({ deviceRegistered: false }), 'deny'],
    ['복합 이상 접속', { ...suspicious, requestId: randomUUID(), at: new Date().toISOString() }, 'step_up'],
  ];
  const results = [];
  for (const [name, request, expected] of cases) {
    try {
      const response = await decide(request);
      results.push({ name, expected, decision: response?.decision ?? null, reasonCode: response?.reasonCode ?? null,
        ruleIds: Array.isArray(response?.ruleIds) ? response.ruleIds : [], requestId: request.requestId,
        matched: response?.decision === expected && response?.requestId === request.requestId });
    } catch (error) {
      results.push({ name, expected, decision: null, reasonCode: null, ruleIds: [], requestId: request.requestId,
        matched: false, error: String(error?.name ?? 'Error') });
    }
  }
  return {
    state: 'measured', source: '서버 함수가 이 요청에서 src/decider.mjs 를 가상 요청으로 실행한 결과(심판 판정 아님)',
    ruleIds: [...RULE_IDS], cases: results, matched: results.filter(item => item.matched).length, total: results.length,
  };
}

// 복구 버전: 검증 사본 목록(v1)과 지금 배포된 판정기·허용 경로의 해시를 대조합니다.
export async function snapshotSection() {
  let manifest;
  try {
    ({ default: manifest } = await import('../backups/policy/v1/manifest.json', { with: { type: 'json' } }));
  } catch {
    return { state: 'not_run', note: '배포 함수에서 검증 사본 목록을 읽지 못함. 내 PC에서 npm run policy -- verify 로 확인' };
  }
  const normalize = text => text.replace(/\r\n?/gu, '\n');
  const compare = (source, text) => {
    const file = manifest.files.find(item => item.source === source);
    if (!file || text === null) return 'not_run';
    return sha256Hex(normalize(text)) === file.sha256 ? 'same' : 'different';
  };
  let deciderText = null;
  let routesText = null;
  try { deciderText = readFileSync(new URL('./decider.mjs', import.meta.url), 'utf8'); } catch { deciderText = null; }
  try {
    const config = JSON.parse(readFileSync(new URL('../aleph.config.json', import.meta.url), 'utf8'));
    routesText = `${JSON.stringify(config.allowedRoutes, null, 2)}\n`;
  } catch { routesText = null; }
  const dbFiles = manifest.files.filter(item => item.source.startsWith('supabase/')).length;
  return {
    state: 'measured', source: '배포 함수가 검증 사본 목록의 해시와 지금 배포된 파일을 대조',
    version: manifest.version, createdAt: manifest.createdAt, files: manifest.files.length,
    decider: compare('src/decider.mjs', deciderText), allowedRoutes: compare('aleph.config.json#allowedRoutes', routesText),
    dbPolicies: { state: 'not_run', files: dbFiles, note: 'DB 정책 SQL은 배포 함수에 포함하지 않음. 내 PC에서 npm run policy -- verify 로 확인' },
  };
}

// 자기 점검용: 검증 사본 파일을 node:fs 로 다시 읽어 manifest 의 SHA-256 과 대조합니다(쓰기 없음).
export function verifySnapshotFiles() {
  const base = new URL('../backups/policy/v1/', import.meta.url);
  let manifest;
  try { manifest = JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8')); } catch { return { ok: false, reason: '검증 사본 목록(manifest.json)을 읽지 못함' }; }
  if (!Array.isArray(manifest?.files) || !manifest.files.length) return { ok: false, reason: '사본 목록 형식이 맞지 않음' };
  for (const file of manifest.files) {
    let text;
    try { text = readFileSync(new URL(file.name, base), 'utf8').replace(/\r\n?/gu, '\n'); } catch { return { ok: false, reason: `사본 파일 없음: ${file.name}` }; }
    if (sha256Hex(text) !== file.sha256) return { ok: false, reason: `해시 불일치: ${file.name}` };
  }
  return { ok: true, version: manifest.version, files: manifest.files.length };
}
