// The student changes this check as each stage adds an attack to the same app.
// Never return tokens, private keys, real names, or note bodies.
export async function runAttackChecks(config) {
  if (config.step === 2) return runStep2Checks(config);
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

async function anonymousGet(app, path) {
  return fetch(new URL(path, app), {
    redirect: 'error', signal: AbortSignal.timeout(10000),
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
    const response = await anonymousGet(app, '/aleph.json');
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
    const response = await anonymousGet(app, '/');
    const header = response.headers.get('x-content-type-options');
    observed = `첫 화면 HTTP ${response.status}, X-Content-Type-Options: ${header ?? '없음'}`;
  } catch (error) { observed = failedRequest(error); }
  results.push({ attackId: 'security_header_check',
    expected: '첫 화면 응답에 X-Content-Type-Options: nosniff', observed });

  return results;
}
