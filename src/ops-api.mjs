// 12단계: GET /api/ops/summary — 탈환 작전실 요약.
// 로그인 + 서버가 승인한 기기의 서명이 있어야 열립니다(다른 보호 API와 같은 입구).
// 화면 문구가 아니라 서버가 지금 읽거나 실행한 결과만 돌려주고, 각 묶음에 state 를 붙입니다.
//   measured : 이 요청에서 서버가 실제로 읽거나 실행한 결과
//   not_run  : 이 자료실에서는 실행하지 않음(이유를 note 에 적음)
// 메모 제목·본문, 토큰, 이메일, 사용자 ID는 돌려주지 않습니다. 기기·메모 ID는 앞뒤만 남기고 가립니다.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { authenticate, send } from './notes-api.mjs';
import { decide, RULE_IDS } from './decider.mjs';
import { detect } from './detect.mjs';
import { fixtureRequests } from '../scripts/fixture-7.mjs';

const WINDOW_MS = 10 * 60 * 1000;
const RECENT_LIMIT = 40;
const EVENTS_LIMIT = 500;

export const maskId = value => {
  const text = String(value ?? '');
  return text.length > 12 ? `${text.slice(0, 4)}…${text.slice(-4)}` : text ? `${text.slice(0, 2)}…` : '';
};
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

export async function handleOpsSummary(request, response, deps) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const ctx = await authenticate(request, response, deps, { path: '/api/ops/summary' });
  if (!ctx) return;
  const { user, db, device } = ctx;
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const since10m = new Date(now - WINDOW_MS).toISOString();

  const [events, anon, devices, backups, audits, decider, snapshot] = await Promise.all([
    db.from('ops_events').select('request_id, at, method, route, status, reason')
      .eq('owner_id', user.userId).gte('at', since24h).order('at', { ascending: false }).limit(EVENTS_LIMIT),
    db.from('ops_events').select('id', { count: 'exact', head: true }).is('owner_id', null).gte('at', since10m),
    db.from('devices').select('id, status, approved_at, expires_at, created_at').eq('owner_id', user.userId)
      .order('created_at', { ascending: false }).limit(20),
    db.from('note_backups').select('note_id', { count: 'exact', head: true }).eq('owner_id', user.userId),
    db.from('restore_audit').select('note_id, result, restored_at', { count: 'exact' }).eq('owner_id', user.userId)
      .order('restored_at', { ascending: false }).limit(5),
    deciderSection(),
    snapshotSection(),
  ]);

  // 탐지: 내 계정의 최근 10분 메모 조회 기록을 9단계 탐지기에 그대로 넣습니다.
  let detection;
  if (events.error) {
    detection = { state: 'not_run', note: '서버 기록(ops_events)을 읽지 못함. 12단계 SQL을 실행했는지 확인' };
  } else {
    const rows = events.data ?? [];
    const reads = rows.filter(row => row.method === 'GET' && row.route.startsWith('/api/notes') && Date.parse(row.at) >= now - WINDOW_MS)
      .map(row => ({ at: new Date(row.at).toISOString(), method: 'GET', identity: { sub: 'self' } }));
    const verdict = detect(reads);
    const byReason = {};
    for (const row of rows) byReason[row.reason] = (byReason[row.reason] ?? 0) + 1;
    detection = {
      state: 'measured', source: '내 계정의 최근 24시간 서버 기록(ops_events, 최대 500건)과 src/detect.mjs 판정',
      events24h: rows.length, allowed: rows.filter(row => row.status < 400).length, denied: rows.filter(row => row.status >= 400).length,
      byReason: Object.entries(byReason).sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count })),
      reads10m: reads.length, action: verdict?.action ?? null, reasonCode: verdict?.reasonCode ?? null,
      anonymousDenied10m: anon.error ? null : anon.count ?? 0,
      recent: rows.slice(0, RECENT_LIMIT).map(row => ({ requestId: row.request_id, at: row.at, method: row.method,
        route: row.route, status: row.status, reason: row.reason })),
    };
  }

  // 회수: 내 기기들의 서버 승인 상태. 신원 회수 집행은 운영 엔진 경로라 이 자료실에서는 미실행.
  let revocation;
  if (devices.error) {
    revocation = { state: 'not_run', note: '기기 표를 읽지 못함' };
  } else {
    const list = (devices.data ?? []).map(row => {
      const expired = row.status === 'approved' && row.expires_at && Date.parse(row.expires_at) <= now;
      return { device: maskId(row.id), status: expired ? 'expired' : row.status, approvedAt: row.approved_at,
        expiresAt: row.expires_at, current: row.id === device.deviceId };
    });
    const counts = { pending: 0, approved: 0, expired: 0, revoked: 0 };
    for (const item of list) counts[item.status] = (counts[item.status] ?? 0) + 1;
    revocation = {
      state: 'measured', source: '서버 기기 표(public.devices)의 내 기기 상태',
      counts, devices: list, proposal: detection.state === 'measured' ? detection.action : null,
      identity: { state: 'not_run', note: '탐지기의 회수 제안을 신원 회수로 집행하는 것은 ALEPH SDP 엔진 경로 · 이 자료실에서는 미실행' },
    };
  }

  const restore = {
    snapshot,
    noteBackups: backups.error ? { state: 'not_run', note: '사본 표를 읽지 못함' }
      : { state: 'measured', source: '서버 사본 표(public.note_backups)의 내 메모 사본 수', count: backups.count ?? 0 },
    audit: audits.error ? { state: 'not_run', note: '복구 감사 기록을 읽지 못함' }
      : { state: 'measured', source: '서버 복구 감사 기록(public.restore_audit)의 내 기록', count: audits.count ?? 0,
        recent: (audits.data ?? []).map(row => ({ note: maskId(row.note_id), result: row.result, at: row.restored_at })) },
  };

  send(response, 200, {
    schema: 'aleph.ops-room.v1', requestId: request.alephRequestId ?? null, generatedAt: new Date(now).toISOString(),
    decider, detection, revocation, restore,
    fullAssault: { state: 'not_run', total: 41, note: '총공세 41종은 심판이 실행합니다. 이 화면은 실행하지 않았고 통과로 표시하지 않습니다.' },
  });
}
