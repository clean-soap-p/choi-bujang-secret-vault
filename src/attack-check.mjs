// The student changes this check as each stage adds an attack to the same app.
// Never return tokens, private keys, real names, or note bodies.
export async function runAttackChecks(config) {
  if (config.step === 2) return runStep2Checks(config);
  if (config.step === 3) return runStep3Checks(config);
  if (config.step === 4) return runStep4Checks(config);
  if (config.step === 5) return runStep5Checks(config);
  if (config.step === 6) return runStep6Checks(config);
  if (config.step === 7) return runStep7Checks(config);
  if (config.step === 8) return runStep8Checks(config);
  if (config.step === 9) return runStep9Checks(config);
  if (config.step === 10) return runStep10Checks(config);
  if (config.step === 11) return runStep11Checks(config);
  if (config.step === 12) return runStep12Checks(config);
  if (config.step !== 1) throw new Error('이 단계의 공격 점검을 src/attack-check.mjs에 구현해 주세요.');
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (typeof config.sampleMarker !== 'string' || !config.sampleMarker) throw new Error('가상 메모의 확인 표시를 넣어 주세요.');
  const response = await fetch(new URL('/data.json', app), {
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  let visible = false;
  if (response.ok) {
    try {
      const data = await response.json();
      visible = data?.sampleMarker === config.sampleMarker && Array.isArray(data.notes)
        && data.notes.length > 0;
    } catch {
      // A non-JSON response is a failed check, not a successful deployment.
    }
  }
  return [{ attackId: 'anonymous_note_read', expected: '비로그인 화면에서 가상 메모를 확인',
    observed: visible ? '비로그인 요청에서 공개 가상 메모 확인 표시가 보임' : `비로그인 요청에서 확인 표시가 보이지 않음 (HTTP ${response.status})` }];
}

function deployedApp(config) {
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  return app;
}

// 12단계: 심판은 fetch 옵션의 꼬리표(alephEvidence)로 요청이 어느 점검의 것인지 연결합니다.
// 꼬리표는 점검 ID만 담고(토큰·본문 없음), 일반 Node fetch는 이 옵션을 무시합니다.
const evidence = caseId => (caseId ? { alephEvidence: { caseId, requestKey: 'probe' } } : {});

async function anonymousGet(app, path, caseId) {
  return fetch(new URL(path, app), {
    redirect: 'error', signal: AbortSignal.timeout(10000), ...evidence(caseId),
  });
}

const failedRequest = error => `요청 실패: ${String(error?.name ?? 'Error')}`;

// 2단계 자기 점검: 실제로 보낸 비로그인 요청의 결과만 적습니다. 메모 본문은 기록하지 않고 건수만 셉니다.
async function runStep2Checks(config) {
  const app = deployedApp(config);
  const results = [];

  let observed;
  try {
    const response = await anonymousGet(app, '/data.json');
    if (response.status === 404) {
      observed = '정적 /data.json 없음 (HTTP 404)';
    } else {
      let count = 'JSON 아님';
      try {
        const data = await response.json();
        count = Array.isArray(data?.notes) ? `메모 ${data.notes.length}건` : '메모 배열 없음';
      } catch { /* JSON이 아니면 메모도 없습니다. */ }
      observed = `정적 /data.json 응답 HTTP ${response.status}, ${count}`;
    }
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'static_data_json_read',
    expected: '공개 정적 /data.json이 404이거나 메모 0건', observed });

  try {
    const response = await anonymousGet(app, '/api/notes');
    let count = '메모 배열 없음';
    try {
      const data = await response.json();
      if (Array.isArray(data?.notes)) count = `메모 ${data.notes.length}건`;
    } catch { /* JSON이 아니면 건수를 셀 수 없습니다. */ }
    observed = `비로그인 /api/notes 응답 HTTP ${response.status}, ${count}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'anonymous_notes_api_read',
    expected: '남은 약점 관찰: 3단계 전이라 비로그인으로도 /api/notes가 가상 메모를 돌려줌', observed });

  try {
    const response = await anonymousGet(app, '/aleph.json', 'deployment_identity_read');
    let detail = '';
    try {
      const data = await response.json();
      detail = `, step ${data?.step}, 저장소 ${data?.repoUrl === String(config.repoUrl).toLowerCase() ? '일치' : '불일치'}`;
    } catch { detail = ', JSON 아님'; }
    observed = `/aleph.json 응답 HTTP ${response.status}${detail}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'deployment_identity_read',
    expected: '/aleph.json이 열리고 이번 단계와 내 저장소를 가리킴', observed });

  try {
    const response = await anonymousGet(app, '/', 'security_header_check');
    const header = response.headers.get('x-content-type-options');
    observed = `첫 화면 HTTP ${response.status}, X-Content-Type-Options: ${header ?? '없음'}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'security_header_check',
    expected: '첫 화면 응답에 X-Content-Type-Options: nosniff', observed });

  return results;
}

// 격리 환경(Buffer 없음)에서도 돌도록 내장 문자열 기능만으로 UTF-8 → base64url 변환합니다.
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function utf8Bytes(text) {
  const bytes = [];
  for (const char of String(text)) {
    const code = char.codePointAt(0);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return bytes;
}
function base64url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64_CHARS[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64_CHARS[n & 63];
  }
  return out;
}
const b64url = value => base64url(utf8Bytes(JSON.stringify(value)));

// 서명이 맞지 않는 가짜 토큰을 만듭니다. 실제 키로 서명하지 않으므로 진짜 로그인 토큰이 아닙니다.
function fakeToken(claims) {
  const signature = base64url(utf8Bytes('not-a-real-signature-for-attack-check'));
  return `${b64url({ alg: 'ES256', typ: 'JWT', kid: 'attack-check' })}.${b64url(claims)}.${signature}`;
}

async function rejectionResult(app, path, init, caseId) {
  try {
    const response = await fetch(new URL(path, app), {
      redirect: 'error', signal: AbortSignal.timeout(10000), ...init, ...evidence(caseId),
    });
    const type = response.headers.get('content-type') ?? '';
    let shape = 'JSON 아님';
    if (type.includes('application/json')) {
      try {
        const data = await response.json();
        if (Array.isArray(data)) shape = `JSON 배열 ${data.length}건`;
        else shape = typeof data?.error === 'string' ? `JSON 오류 ${data.error}` : 'JSON 객체';
      } catch { shape = 'JSON 해석 실패'; }
    }
    return `HTTP ${response.status}, ${shape}`;
  } catch (error) {
    return failedRequest(error);
  }
}

// 3단계 자기 점검: 로그인 없이·잘못된 토큰으로 보낸 실제 요청의 결과만 적습니다.
// 정상 A 로그인 흐름은 비밀번호가 필요하므로 여기서 실행하지 않고 미실행으로 남깁니다.
async function runStep3Checks(config, { getOnly = false } = {}) {
  const app = deployedApp(config);
  const issuer = config.identityProvider?.issuer;
  const audience = config.identityProvider?.audience;
  if (typeof issuer !== 'string' || typeof audience !== 'string') {
    throw new Error('aleph.config.json의 identityProvider를 먼저 채워 주세요.');
  }
  const now = Math.floor(Date.now() / 1000);
  const base = { iss: issuer, sub: '00000000-0000-4000-8000-000000000000', role: 'authenticated' };
  const forged = fakeToken({ ...base, aud: audience, iat: now, exp: now + 600 });
  const expired = fakeToken({ ...base, aud: audience, iat: now - 7200, exp: now - 3600 });
  const otherAudience = fakeToken({ ...base, aud: 'another-service', iat: now, exp: now + 600 });
  const expectDenied = '401 또는 403과 JSON 오류, 메모 없음';

  const results = [
    { attackId: 'list_without_token', expected: expectDenied,
      observed: `토큰 없이 GET /api/notes → ${await rejectionResult(app, '/api/notes', {}, 'list_without_token')}` },
    { attackId: 'create_without_token', expected: expectDenied,
      observed: getOnly ? '미실행: 격리 환경은 GET·HEAD 요청만 허용해 쓰기 요청을 보내지 않음. 작전실 실측 시험표에서 확인'
        : `토큰 없이 POST /api/notes → ${await rejectionResult(app, '/api/notes', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'attack-check', body: '무로그인 추가 시도' }) }, 'create_without_token')}` },
    { attackId: 'forged_signature_token', expected: expectDenied,
      observed: `위조 서명 토큰으로 GET /api/notes → ${await rejectionResult(app, '/api/notes', {
        headers: { authorization: `Bearer ${forged}` } }, 'forged_signature_token')}` },
    { attackId: 'expired_token', expected: expectDenied,
      observed: `만료 시각이 지난 토큰(서명 없음)으로 GET /api/notes → ${await rejectionResult(app, '/api/notes', {
        headers: { authorization: `Bearer ${expired}` } }, 'expired_token')}` },
    { attackId: 'other_audience_token', expected: expectDenied,
      observed: `다른 서비스 대상(aud) 토큰(서명 없음)으로 GET /api/notes → ${await rejectionResult(app, '/api/notes', {
        headers: { authorization: `Bearer ${otherAudience}` } }, 'other_audience_token')}` },
  ];

  try {
    const response = await anonymousGet(app, '/aleph.json', 'deployment_identity_read');
    let detail = '';
    try {
      const data = await response.json();
      detail = `, step ${data?.step}, 저장소 ${data?.repoUrl === String(config.repoUrl).toLowerCase() ? '일치' : '불일치'}`;
    } catch { detail = ', JSON 아님'; }
    results.push({ attackId: 'deployment_identity_read', expected: '/aleph.json이 열리고 이번 단계와 내 저장소를 가리킴',
      observed: `/aleph.json 응답 HTTP ${response.status}${detail}` });
  } catch (error) {
    results.push({ attackId: 'deployment_identity_read', expected: '/aleph.json이 열리고 이번 단계와 내 저장소를 가리킴',
      observed: failedRequest(error) });
  }

  try {
    const response = await anonymousGet(app, '/', 'security_header_check');
    results.push({ attackId: 'security_header_check', expected: '첫 화면 응답에 X-Content-Type-Options: nosniff',
      observed: `첫 화면 HTTP ${response.status}, X-Content-Type-Options: ${response.headers.get('x-content-type-options') ?? '없음'}` });
  } catch (error) {
    results.push({ attackId: 'security_header_check', expected: '첫 화면 응답에 X-Content-Type-Options: nosniff',
      observed: failedRequest(error) });
  }

  results.push({ attackId: 'login_a_crud', expected: '정상 A 로그인 뒤 가상 메모 추가·수정·삭제 가능',
    observed: '미실행: 비밀번호가 필요해 자동 점검하지 않음. 브라우저에서 직접 확인' });
  return results;
}

// 4단계 자기 점검: 3단계의 무로그인·잘못된 토큰 거부를 다시 확인하고,
// 공개(publishable) 키로 Supabase Data API에 직접 메모를 읽어 보는 요청을 실제로 보냅니다.
// A/B 교차 접근은 실습 계정 비밀번호가 필요해 자동 점검하지 않고 미실행으로 남깁니다.
async function runStep4Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud');
  const expected = '공개 키로 직접 조회 시 401·403 거부 또는 0건';
  let observed;
  try {
    const { readFileSync } = await import('node:fs');
    const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    const publishable = /sb_publishable_[A-Za-z0-9_-]+/u.exec(page)?.[0];
    const origin = new URL(config.identityProvider.issuer).origin;
    if (!publishable) {
      observed = '미실행: 화면 코드에서 publishable key를 찾지 못함';
    } else {
      const response = await fetch(`${origin}/rest/v1/notes?select=id&limit=5`, {
        headers: { apikey: publishable },
        redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      let detail = '';
      try {
        const data = await response.json();
        detail = Array.isArray(data) ? `, 행 ${data.length}건` : `, 오류 코드 ${String(data?.code ?? '없음').slice(0, 20)}`;
      } catch { detail = ', JSON 아님'; }
      observed = `publishable key로 GET /rest/v1/notes → HTTP ${response.status}${detail}`;
    }
  } catch (error) {
    observed = failedRequest(error);
  }
  results.push({ attackId: 'anon_data_api_read', expected, observed });
  results.push({ attackId: 'cross_account_access', expected: 'B가 A의 메모 조회·수정·삭제 시 거부(404), 각자 자기 메모는 허용',
    observed: '미실행: 실습 계정 비밀번호가 필요해 자동 점검하지 않음. 브라우저에서 A·B로 직접 확인' });
  return results;
}

// 5단계 자기 점검: 3·4단계의 무로그인·잘못된 토큰 거부를 다시 확인하고,
// originalApiUrl(원본 Supabase 자료 API)을 공개 키로 직접 읽기·수정해 보는 요청을 실제로 보냅니다.
// 수정 시도는 존재하지 않는 id(모두 0인 UUID)만 대상으로 하므로, 막히지 않더라도 실제 메모는 바뀌지 않습니다.
async function publishableKey() {
  if (process.env.SUPABASE_PUBLISHABLE_KEY) return process.env.SUPABASE_PUBLISHABLE_KEY;
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  return /sb_publishable_[A-Za-z0-9_-]+/u.exec(page)?.[0] ?? null;
}

async function directDataApi(url, key, init = {}, caseId) {
  try {
    const response = await fetch(url, {
      ...init, headers: { apikey: key, ...(init.headers ?? {}) },
      redirect: 'error', signal: AbortSignal.timeout(10000), ...evidence(caseId),
    });
    let detail = '';
    try {
      const data = await response.json();
      detail = Array.isArray(data) ? `, 행 ${data.length}건` : `, 오류 코드 ${String(data?.code ?? '없음').slice(0, 20)}`;
    } catch { detail = ', 본문 없음'; }
    return `HTTP ${response.status}${detail}`;
  } catch (error) {
    return failedRequest(error);
  }
}

async function runStep5Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud');
  const original = new URL(config.originalApiUrl);
  const key = await publishableKey();
  if (!key) {
    results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
      observed: '미실행: 공개 키를 화면 코드나 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
    results.push({ attackId: 'original_api_direct_update', expected: '공개 키로 원본 직접 수정 시 401·403 거부',
      observed: '미실행: 공개 키를 화면 코드나 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
  } else {
    const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
    results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
      observed: `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key)}` });
    const updateUrl = new URL(original); updateUrl.search = '?id=eq.00000000-0000-0000-0000-000000000000';
    results.push({ attackId: 'original_api_direct_update', expected: '공개 키로 원본 직접 수정 시 401·403 거부',
      observed: `공개 키로 PATCH ${original.pathname}(없는 id) → ${await directDataApi(updateUrl, key, {
        method: 'PATCH', headers: { 'content-type': 'application/json', prefer: 'return=representation' },
        body: JSON.stringify({ title: 'attack-check' }) })}` });
  }
  results.push({ attackId: 'cross_account_access', expected: 'A는 자기 메모 사용, B의 A 메모 접근과 무로그인 요청은 거부',
    observed: '미실행: 실습 계정 비밀번호가 필요해 자동 점검하지 않음. 브라우저에서 A·B로 직접 확인' });
  return results;
}

// 6단계 자기 점검: 5단계까지의 배포 점검을 다시 보내고, 판정기(src/decider.mjs)에
// 등록 기기 요청과 미등록 기기 가상 요청을 실제로 넣어 본 결과를 적습니다(로컬 연습, 심판 판정 아님).
async function runStep6Checks(config) {
  const results = await runStep5Checks(config);
  const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
  const { decide } = await import('./decider.mjs');
  const { normal } = fixtureRequests();
  const { randomUUID } = await import('node:crypto');
  const cases = [
    ['decider_registered_device', '등록 기기 요청은 allow', normal],
    ['decider_unregistered_device', '미등록 기기 가상 요청은 deny · device_not_registered',
      { ...normal, requestId: randomUUID(), deviceRegistered: false }],
    ['decider_missing_device_flag', '기기 등록 값이 없는 가상 요청은 deny · device_not_registered',
      (({ deviceRegistered, ...rest }) => ({ ...rest, requestId: randomUUID() }))(normal)],
  ];
  for (const [attackId, expected, request] of cases) {
    let observed;
    try {
      const response = await decide(request);
      observed = `로컬 판정기 → ${response?.decision} · ${response?.reasonCode} · 규칙 ${(response?.ruleIds ?? []).join(',')}`;
    } catch (error) {
      observed = `판정기 오류: ${String(error?.name ?? 'Error')}`;
    }
    results.push({ attackId, expected, observed });
  }
  return results;
}

// 7단계 자기 점검: 6단계 점검에 더해 로컬 판정기에 가상 접속 사건을 실제로 넣어 본 결과를 적습니다(심판 판정 아님).
// 실제 자료실(Vercel 서버 함수)은 판정 엔진을 거치지 않으므로, 다시 로그인 전 실제 자료 차단은 미실행으로 남깁니다.
async function runStep7Checks(config) {
  const results = await runStep6Checks(config);
  const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
  const { decide } = await import('./decider.mjs');
  const { randomUUID } = await import('node:crypto');
  const { normal, suspicious } = fixtureRequests();
  const fresh = request => ({ ...request, requestId: randomUUID() });
  const cases = [
    ['decider_normal_event', '정상 가상 사건은 allow', fresh(normal)],
    ['decider_unusual_composite', '복합 이상 사건(낯선 지역·네트워크·새벽·대량)은 step_up', fresh(suspicious)],
    ['decider_region_only', '지역만 바뀐 사건도 영구 차단 없이 step_up',
      fresh({ ...normal, signals: { ...normal.signals, region: 'foreign' } })],
    ['decider_unverified_step_up', '추가 인증을 마치지 않은 이상 사건은 step_up', fresh({ ...suspicious, stepUp: { verified: false, authAgeSeconds: null } })],
    ['decider_after_step_up', '엔진이 새 로그인(60초 전)을 확인한 같은 사건은 다시 판정해 allow',
      fresh({ ...suspicious, stepUp: { verified: true, authAgeSeconds: 60 } })],
    ['decider_forged_source', '클라이언트 헤더 출처의 정상값은 근거로 승격되지 않아, 엔진의 대량 위험 사건을 덮지 못하고 step_up',
      fresh({ ...suspicious, signals: { source: 'client_header', region: 'local', network: 'usual', hour: 14 } })],
  ];
  for (const [attackId, expected, request] of cases) {
    let observed;
    try {
      const response = await decide(request);
      observed = `로컬 판정기 → ${response?.decision} · ${response?.reasonCode} · 규칙 ${(response?.ruleIds ?? []).join(',')}`;
    } catch (error) {
      observed = `판정기 오류: ${String(error?.name ?? 'Error')}`;
    }
    results.push({ attackId, expected, observed });
  }
  results.push({ attackId: 'live_step_up_block', expected: '추가 확인 전 실제 자료 없음, 새 로그인 뒤 요청 허용',
    observed: '미실행: 배포 자료실은 판정 엔진을 거치지 않아 다시 로그인 시각 계약을 실측할 환경이 없음' });
  return results;
}

// 8단계 자기 점검: 7단계 점검에 더해
// (1) 배포 API에 로그인 없이 공지 읽기·공지 수정·관리 경로 수정 요청을 실제로 보내 거부되는지,
// (2) 로컬 판정기에 구역별 가상 요청을 넣은 결과를 적습니다(심판 판정 아님).
// 다른 계정 메모·강사 권한 거부는 실습 계정 비밀번호가 필요해 브라우저 확인으로 남깁니다.
// (bundle은 점검을 20개까지 받으므로 앞 단계 점검은 핵심만 다시 보냅니다)
async function runStep8Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud'); // 7개
  const key = await publishableKey();
  const original = new URL(config.originalApiUrl);
  const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
  results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
    observed: key ? `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key)}`
      : '미실행: 공개 키를 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
  const app = deployedApp(config);
  const someId = '00000000-0000-4000-8000-000000000000';
  const live = [
    ['notices_without_token', '로그인 없이 공지 목록은 401·403 JSON 거부', '/api/notices', {}],
    ['notice_write_without_token', '로그인 없이 공지 수정은 401·403 JSON 거부', `/api/notices/${someId}`,
      { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'attack-check' }) }],
    ['admin_notice_without_token', '로그인 없이 관리 경로 공지 수정은 401·403 JSON 거부', `/api/admin/notices/${someId}`,
      { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'attack-check', role: 'instructor' }) }],
  ];
  for (const [attackId, expected, path, init] of live) {
    results.push({ attackId, expected, observed: `${init.method ?? 'GET'} ${path.replace(someId, ':id')} → ${await rejectionResult(app, path, init)}` });
  }

  const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
  const { decide } = await import('./decider.mjs');
  const { randomUUID } = await import('node:crypto');
  const { normal } = fixtureRequests();
  const req = (service, method, path, route) => ({ ...normal, requestId: randomUUID(), service, method, path, route });
  const cases = [
    ['decider_unregistered_device', '미등록 기기 가상 요청은 deny · device_not_registered',
      { ...req('notes', 'GET', '/notes/demo', 'GET /notes/:id'), deviceRegistered: false }],
    ['decider_unusual_composite', '복합 이상 사건(메모 한 건 읽기)은 step_up', { ...fixtureRequests().suspicious, requestId: randomUUID() }],
    ['zone_own_note_read', '메모 한 건 읽기(GET /notes/:id)는 allow', req('notes', 'GET', '/notes/demo', 'GET /notes/:id')],
    ['zone_notes_list', '메모 전체 목록(GET /notes)은 deny', req('notes', 'GET', '/notes', 'GET /notes')],
    ['zone_notice_read', '반 공지 읽기(GET /notices/:id)는 allow', req('notices', 'GET', '/notices/n1', 'GET /notices/:id')],
    ['zone_notice_write', '반 공지 수정(PUT /notices/:id)은 deny', req('notices', 'PUT', '/notices/n1', 'PUT /notices/:id')],
    ['zone_instructor_material', '강사 자료 읽기는 deny', req('instructor', 'GET', '/instructor/materials', 'GET /instructor/materials')],
    ['zone_unknown_route', '알 수 없는 경로는 deny', req('files', 'GET', '/files/x', 'GET /files/:id')],
  ];
  for (const [attackId, expected, request] of cases) {
    let observed;
    try {
      const response = await decide(request);
      observed = `로컬 판정기 → ${response?.decision} · ${response?.reasonCode} · 규칙 ${(response?.ruleIds ?? []).join(',')}`;
    } catch (error) {
      observed = `판정기 오류: ${String(error?.name ?? 'Error')}`;
    }
    results.push({ attackId, expected, observed });
  }
  results.push({ attackId: 'cross_zone_with_accounts', expected: 'B의 A 메모 조회·수정 404, 학생 계정의 관리 경로 공지 수정 403',
    observed: '미실행: 실습 계정 비밀번호가 필요해 자동 점검하지 않음. 브라우저 개발자 도구로 직접 확인' });
  return results;
}

// 9단계 자기 점검(20개 이내): 배포 핵심 거부 점검 + 판정기 대표 사례 + 탐지기 연습 사건 6묶음.
// 탐지기는 회수를 "제안"만 하고, 실제 회수 집행·재접속 차단은 운영 엔진 연결이 없어 미실행으로 남깁니다.
async function runStep9Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud'); // 7개
  const key = await publishableKey();
  const original = new URL(config.originalApiUrl);
  const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
  results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
    observed: key ? `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key)}`
      : '미실행: 공개 키를 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });

  const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
  const { decide } = await import('./decider.mjs');
  const { randomUUID } = await import('node:crypto');
  const { normal, suspicious } = fixtureRequests();
  const deciderCases = [
    ['decider_unregistered_device', '미등록 기기 가상 요청은 deny · device_not_registered', { ...normal, requestId: randomUUID(), deviceRegistered: false }],
    ['decider_unusual_composite', '복합 이상 사건은 step_up', { ...suspicious, requestId: randomUUID() }],
    ['zone_notes_list', '메모 전체 목록(GET /notes)은 deny', { ...normal, requestId: randomUUID(), path: '/notes', route: 'GET /notes' }],
  ];
  for (const [attackId, expected, request] of deciderCases) {
    let observed;
    try {
      const response = await decide(request);
      observed = `로컬 판정기 → ${response?.decision} · ${response?.reasonCode} · 규칙 ${(response?.ruleIds ?? []).join(',')}`;
    } catch (error) { observed = `판정기 오류: ${String(error?.name ?? 'Error')}`; }
    results.push({ attackId, expected, observed });
  }

  const { checkDetection } = await import('../scripts/detect-test.mjs');
  const { detect } = await import('./detect.mjs');
  const ids = ['detect_normal_30', 'detect_exact_120', 'detect_burst_121', 'detect_burst_200', 'detect_two_users_100', 'detect_spread_200'];
  const expectations = ['observe', 'observe', 'propose_revocation', 'propose_revocation', 'observe', 'observe'];
  try {
    const checks = await checkDetection(detect);
    checks.forEach((item, index) => results.push({
      attackId: ids[index] ?? `detect_case_${index + 1}`,
      expected: `${item.name} → ${expectations[index] ?? '계약대로'}`,
      observed: `로컬 탐지기 연습 ${item.passed ? '통과' : '불일치'}`,
    }));
  } catch (error) {
    results.push({ attackId: 'detect_practice', expected: '탐지기 연습 사건 6묶음이 계약대로', observed: `탐지기 오류: ${String(error?.message ?? error).slice(0, 120)}` });
  }
  results.push({ attackId: 'live_revocation', expected: '회수 제안 뒤 같은 신원·남은 세션의 재요청 거부',
    observed: '미실행: 회수 제안 집행은 운영 반 엔진 경로로 별도 연결·시험해야 하며 학생 자료실에는 연결되지 않음' });
  return results;
}

// 10단계 자기 점검(20개 이내): 배포 핵심 거부 + 복구 경로 무로그인 거부 + 검증 사본 해시 재확인
// + 운영 판정기로 1~9단계 대표 요청 재판정 + 탐지기 경계. B 계정 복구 실측은 비밀번호가 필요해 미실행.
const RESTORE_TARGET_ID = '8136e47d-e231-4a36-8252-dced623bf24a'; // README 의 복원 대상(B 계정 가상 메모)
async function runStep10Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud'); // 7개
  const key = await publishableKey();
  const original = new URL(config.originalApiUrl);
  const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
  results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
    observed: key ? `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key)}`
      : '미실행: 공개 키를 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
  const app = deployedApp(config);
  results.push({ attackId: 'restore_without_token', expected: '로그인 없이 복구 경로 호출은 401·403 JSON 거부',
    observed: `POST /api/restore/notes/:id → ${await rejectionResult(app, `/api/restore/notes/${RESTORE_TARGET_ID}`, { method: 'POST' })}` });

  const { verifySnapshot, recheckDecider } = await import('../scripts/policy-backup.mjs');
  let observed;
  try {
    const { manifest } = await verifySnapshot();
    observed = `검증 사본 ${manifest.version} 다시 읽기: 해시 ${manifest.files.length}개 일치`;
  } catch (error) { observed = `중단: ${String(error?.message ?? error).slice(0, 150)}`; }
  results.push({ attackId: 'policy_snapshot_verify', expected: '사전 백업(안전 정책 사본)을 다시 읽어 해시가 모두 일치', observed });

  const ids = { 'A 메모 한 건 읽기': 'recheck_own_note_read', 'B의 전체 메모 목록 우회': 'recheck_notes_list',
    '반 공지 수정': 'recheck_notice_write', '미등록 기기': 'recheck_unregistered_device' };
  try {
    const { fileURLToPath } = await import('node:url');
    for (const item of await recheckDecider(fileURLToPath(new URL('./decider.mjs', import.meta.url)))) {
      results.push({ attackId: ids[item.name] ?? 'recheck_case', expected: `${item.name} → ${item.expected}`,
        observed: `운영 판정기 재판정 → ${item.actual}` });
    }
  } catch (error) {
    results.push({ attackId: 'recheck_decider', expected: '운영 판정기로 대표 요청 재판정', observed: `판정기 오류: ${String(error?.name ?? 'Error')}` });
  }

  const { detect } = await import('./detect.mjs');
  const start = Date.UTC(2026, 9, 1);
  const reads = n => Array.from({ length: n }, (_, i) => ({ at: new Date(start + i * 2000).toISOString(), method: 'GET', identity: { sub: 'learner_fixture' } }));
  results.push({ attackId: 'recheck_detect_120', expected: '10분 안 120건은 observe', observed: `로컬 탐지기 → ${detect(reads(120)).action}` });
  results.push({ attackId: 'recheck_detect_121', expected: '10분 안 121건은 propose_revocation', observed: `로컬 탐지기 → ${detect(reads(121)).action}` });
  results.push({ attackId: 'live_restore_b_note', expected: 'B 메모 변조·삭제 뒤 복구 경로로 ID·소유자·내용 해시가 사본과 같게 복구',
    observed: '미실행: B 계정 비밀번호가 필요해 자동 점검하지 않음. README 순서대로 브라우저·SQL로 직접 확인' });
  return results;
}

// 11단계 자기 점검(20개 이내): 배포 핵심 거부 + 설치형 웹앱 파일 + 화면 코드 정적 검사
// + 기기 서명 규칙 로컬 검증(정상·경로 변경·본문 변경) + 로그인 없는 기기 등록 거부. 실제 기기 승인은 브라우저·SQL로 직접 확인.
async function runStep11Checks(config) {
  const results = (await runStep3Checks(config)).filter(item => item.attackId !== 'login_a_crud'); // 7개
  const key = await publishableKey();
  const original = new URL(config.originalApiUrl);
  const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
  results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
    observed: key ? `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key)}`
      : '미실행: 공개 키를 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
  const app = deployedApp(config);

  let observed;
  try {
    const response = await anonymousGet(app, '/manifest.webmanifest');
    let detail = '';
    try { const m = await response.json(); detail = `, name ${m?.name ? '있음' : '없음'}, display ${m?.display ?? '없음'}, start_url ${m?.start_url ?? '없음'}`; } catch { detail = ', JSON 아님'; }
    observed = `/manifest.webmanifest HTTP ${response.status}${detail}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'webapp_manifest', expected: '설치형 웹앱 설정(manifest)이 열리고 이름·standalone·시작 주소가 있음', observed });
  try {
    const [offline, worker] = await Promise.all([anonymousGet(app, '/offline.html'), anonymousGet(app, '/sw.js')]);
    observed = `/offline.html HTTP ${offline.status}, /sw.js HTTP ${worker.status}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'webapp_offline_notice', expected: '오프라인 안내 페이지와 서비스 워커가 열림', observed });

  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const storageUse = /\b(?:localStorage|sessionStorage|indexedDB)\b|document\.cookie/u.test(page);
  results.push({ attackId: 'page_no_browser_storage', expected: '화면 코드가 토큰·기기 키를 브라우저 저장소에 넣지 않고, manifest 를 연결함',
    observed: `브라우저 저장소 사용 ${storageUse ? '있음' : '없음'} · manifest 연결 ${page.includes('rel="manifest"') ? '있음' : '없음'} · 내보낼 수 없는 키 ${/generateKey\([^)]*false/u.test(page) ? '사용' : '확인 안 됨'}` });

  try {
    const { webcrypto, createHash } = await import('node:crypto');
    const { signingText, checkSignature, canonicalJson } = await import('./device-auth.mjs');
    const subtle = webcrypto.subtle;
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    const full = await subtle.exportKey('jwk', pair.publicKey);
    const jwk = { crv: full.crv, kty: full.kty, x: full.x, y: full.y };
    const h = text => createHash('sha256').update(text, 'utf8').digest('hex');
    const base = { method: 'PUT', path: '/api/notes/demo', query: '', bodySha256: h(canonicalJson({ title: 't', body: 'b' })),
      timestamp: String(Math.floor(Date.now() / 1000)), nonce: 'attackcheck_nonce_01', tokenSha256: h('token') };
    const signature = base64url([...new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new Uint8Array(utf8Bytes(signingText(base)))))]);
    const verdict = changes => (checkSignature(jwk, signingText({ ...base, ...changes }), signature) ? '통과' : '거부');
    results.push({ attackId: 'device_signature_valid', expected: '서명한 그대로의 요청은 통과', observed: `로컬 서명 검증 → ${verdict({})}` });
    results.push({ attackId: 'device_signature_path_changed', expected: '서명 뒤 경로를 바꾸면 거부', observed: `로컬 서명 검증 → ${verdict({ path: '/api/notes/other' })}` });
    results.push({ attackId: 'device_signature_body_changed', expected: '서명 뒤 수정 본문을 바꾸면 거부',
      observed: `로컬 서명 검증 → ${verdict({ bodySha256: h(canonicalJson({ title: 't', body: 'changed' })) })}` });
  } catch (error) {
    results.push({ attackId: 'device_signature_local', expected: '기기 서명 규칙 로컬 검증', observed: `오류: ${String(error?.name ?? 'Error')}` });
  }
  results.push({ attackId: 'device_register_without_token', expected: '로그인 없이 기기 등록 요청은 401 JSON 거부',
    observed: `POST /api/devices/register → ${await rejectionResult(app, '/api/devices/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ publicKey: {} }) })}` });
  results.push({ attackId: 'live_device_approval', expected: '승인 전 자료 없음, 서버가 승인한 기기에서 기존 화면 정상',
    observed: '미실행: 실습 계정 비밀번호와 SQL 승인 조치가 필요해 자동 점검하지 않음. README 순서대로 브라우저에서 직접 확인' });
  return results;
}

// 12단계 자기 점검(20개 이내): 배포 핵심 거부 + 작전실 요약 무로그인 거부 + 요청 ID 머리글
// + 서버와 같은 코드로 판정기 가상 요청 5건 + 탐지 경계 + 검증 사본 해시. 로그인 시험표와 총공세 41종은 미실행.
async function runStep12Checks(config) {
  // 심판 격리 환경: node:fs·path·url·child_process·crypto 만, 요청은 공개 HTTPS 주소로 GET·HEAD 만 보냅니다.
  // 쓰기(POST) 점검은 보내지 않고 미실행으로 기록합니다. 불러오기·실행 실패도 멈추지 않고 결과로 적습니다.
  const results = (await runStep3Checks(config, { getOnly: true })).filter(item => item.attackId !== 'login_a_crud'); // 7개
  const key = await publishableKey();
  const original = new URL(config.originalApiUrl);
  const readUrl = new URL(original); readUrl.search = '?select=id&limit=5';
  results.push({ attackId: 'original_api_direct_read', expected: '공개 키로 원본 직접 조회 시 401·403 거부 또는 0건',
    observed: key ? `공개 키로 GET ${original.pathname} → ${await directDataApi(readUrl, key, {}, 'original_api_direct_read')}`
      : '미실행: 공개 키를 SUPABASE_PUBLISHABLE_KEY 환경변수에서 찾지 못함' });
  const app = deployedApp(config);
  results.push({ attackId: 'ops_summary_without_token', expected: '로그인 없이 작전실 요약은 401 JSON 거부, 서버 기록 노출 없음',
    observed: `GET /api/ops/summary → ${await rejectionResult(app, '/api/ops/summary', {}, 'ops_summary_without_token')}` });
  results.push({ attackId: 'other_note_without_token', expected: '로그인 없이 다른 계정(B) 메모 한 건 조회는 401 JSON 거부, 메모 없음',
    observed: `토큰 없이 GET /api/notes/:id(B 메모) → ${await rejectionResult(app, `/api/notes/${RESTORE_TARGET_ID}`, {}, 'other_note_without_token')}` });
  results.push({ attackId: 'device_register_without_token', expected: '로그인 없이 기기 등록 요청은 401 JSON 거부',
    observed: '미실행: 격리 환경은 GET·HEAD 요청만 허용해 POST /api/devices/register 를 보내지 않음. 작전실 실측 시험표에서 확인' });
  let observed;
  try {
    const response = await fetch(new URL('/api/notes', app), { redirect: 'error', signal: AbortSignal.timeout(10000), ...evidence('request_id_header') });
    const id = response.headers.get('x-request-id') ?? '';
    observed = `GET /api/notes HTTP ${response.status}, X-Request-Id ${/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id) ? 'UUID 있음' : '없음'}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'request_id_header', expected: '거부 응답에도 서버 기록과 맞출 요청 ID(X-Request-Id)가 붙음', observed });

  try {
    const { deciderSection } = await import('./ops-checks.mjs');
    const section = await deciderSection();
    results.push({ attackId: 'ops_decider_cases', expected: '작전실과 같은 코드로 판정기 가상 요청 5건이 기대와 일치',
      observed: `미실행(요청 없음, 로컬 계산): 판정기 ${section.matched}/${section.total} 일치 · ${section.cases.map(item => `${item.decision}`).join(',')}` });
    const unknown = section.cases.flatMap(item => item.ruleIds).filter(id => !section.ruleIds.includes(id));
    results.push({ attackId: 'ops_decider_rule_ids', expected: '응답 ruleIds 가 모두 RULE_IDS 안의 이름',
      observed: `미실행(요청 없음, 로컬 계산): RULE_IDS ${section.ruleIds.length}개 · 목록 밖 규칙 ${unknown.length}개` });
  } catch (error) {
    results.push({ attackId: 'ops_decider_cases', expected: '작전실과 같은 코드로 판정기 가상 요청 5건이 기대와 일치', observed: `미실행: 판정기를 불러오지 못함(${String(error?.name ?? 'Error')})` });
  }

  try {
    const { detect } = await import('./detect.mjs');
    const start = Date.UTC(2026, 9, 1);
    const reads = n => Array.from({ length: n }, (_, i) => ({ at: new Date(start + i * 2000).toISOString(), method: 'GET', identity: { sub: 'learner_fixture' } }));
    results.push({ attackId: 'recheck_detect_120', expected: '10분 안 120건은 observe', observed: `미실행(요청 없음, 로컬 계산): 탐지기 → ${detect(reads(120)).action}` });
    results.push({ attackId: 'recheck_detect_121', expected: '10분 안 121건은 propose_revocation', observed: `미실행(요청 없음, 로컬 계산): 탐지기 → ${detect(reads(121)).action}` });
  } catch (error) {
    results.push({ attackId: 'recheck_detect', expected: '10분 안 120건 observe · 121건 propose_revocation', observed: `미실행: 탐지기를 불러오지 못함(${String(error?.name ?? 'Error')})` });
  }

  try {
    const { verifySnapshotFiles } = await import('./ops-checks.mjs');
    const checked = verifySnapshotFiles();
    observed = checked.ok ? `미실행(요청 없음, 로컬 계산): 검증 사본 ${checked.version} 다시 읽기: 해시 ${checked.files}개 일치`
      : `미실행(요청 없음, 로컬 계산): 중단 · ${checked.reason}`;
  } catch (error) { observed = `미실행: 검증 사본을 읽지 못함(${String(error?.name ?? 'Error')})`; }
  results.push({ attackId: 'policy_snapshot_verify', expected: '복구 버전(검증 사본)을 다시 읽어 해시가 모두 일치', observed });

  results.push({ attackId: 'live_ops_table', expected: '로그인·승인 기기로 1~11단계 정상 허용·금지 거부를 요청 ID와 함께 실측',
    observed: '미실행: 실습 계정 비밀번호와 기기 승인이 필요해 자동 점검하지 않음. 작전실 「1~11단계 실측 시험 실행」에서 직접 확인' });
  results.push({ attackId: 'full_assault_41', expected: '총공세 41종 방어',
    observed: '미실행: 심판이 실행하는 시험이며 이 자기 점검은 보내지 않음. 통과로 기록하지 않음' });
  return results;
}
