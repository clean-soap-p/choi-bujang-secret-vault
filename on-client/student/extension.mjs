// 이 파일은 학생이 같은 프로젝트에서 이어서 구현합니다.
// 제공 UI를 받은 것만으로 단계 완료를 인정하지 않습니다.
//
// 13단계(학생 구현): renderIdentity — 지금 로그인한 사용자·기기·세션을 상태에 맞게 표시합니다.
// - 입력: renderIdentity({ me, devices, sessions }), 셋 다 { status, mode, data?, error? }
// - 호출될 때마다 새 DOM 요소 하나를 만들어 돌려줍니다. 이전 호출의 값은 보관하지 않으므로
//   다시 불러오기로 새 입력이 오면 새 값으로 통째로 바뀌고, 오류일 때 이전 사용자 이름이 남지 않습니다.
// - 화면은 document.createElement 와 textContent 로만 만듭니다(innerHTML 사용 안 함).
// - 상태는 색이 아니라 글자로 구분합니다. 보안 기준 미충족·만료·철회됨·확인 불가는 정상처럼 보이지 않게 [주의]/[확인 불가]를 붙입니다.

const DEVICE_STATUS = {
  compliant: { text: '보안 기준 충족', tone: 'ok' },
  noncompliant: { text: '보안 기준 미충족', tone: 'attention' },
  unknown: { text: '확인 불가', tone: 'unknown' },
};

const SESSION_STATUS = {
  active: { text: '활성', tone: 'ok' },
  expired: { text: '만료', tone: 'attention' },
  revoked: { text: '철회됨', tone: 'attention' },
  unknown: { text: '확인 불가', tone: 'unknown' },
};

const MODE_NOTES = {
  connected: '실제 서버 연결',
  demo: '예제 자료',
  disconnected: '연결 없음',
  unknown: '확인 불가',
};

const TONE_PREFIX = { ok: '', attention: '[주의] ', unknown: '' };

function node(tag, text, attrs = {}) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = String(text);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) element.setAttribute(name, String(value));
  }
  return element;
}

const textOf = (value, fallback = '이름 없음') => (typeof value === 'string' && value.trim() ? value : fallback);

// 알 수 없는 상태값은 정상으로 바꾸지 않고 확인 불가로 표시합니다.
function statusView(table, value) {
  const known = typeof value === 'string' && Object.hasOwn(table, value) ? table[value] : null;
  const view = known ?? { text: '확인 불가', tone: 'unknown' };
  return { label: `${TONE_PREFIX[view.tone]}${view.text}`, tone: view.tone, raw: typeof value === 'string' ? value : 'unknown' };
}

// loading·error 를 포함한 모든 상태에서 전달받은 mode 안내를 함께 보여 줍니다.
function modeNote(resource) {
  const mode = resource?.mode;
  if (typeof mode !== 'string' || !mode) return null;
  const text = Object.hasOwn(MODE_NOTES, mode) ? MODE_NOTES[mode] : '확인 불가';
  return node('p', `자료 출처: ${text}`, { 'data-mode': Object.hasOwn(MODE_NOTES, mode) ? mode : 'unknown' });
}

// 각 자료(me·devices·sessions)의 loading / error / ok 이외 상태를 공통으로 처리합니다.
// ok 가 아니면 null 이 아닌 안내 요소를 돌려주고, ok 면 null 을 돌려줘 호출한 쪽이 값을 그립니다.
function nonOkState(resource, what) {
  const status = resource?.status;
  if (status === 'ok') return null;
  if (status === 'loading') return node('p', `${what}: 불러오는 중…`, { 'data-state': 'loading', role: 'status' });
  if (status === 'error') {
    const message = textOf(resource?.error?.message, '서버가 이유를 알려 주지 않았습니다.');
    // 오류일 때는 이전 사용자·기기·세션 값을 그리지 않고 실패 안내만 보여 줍니다.
    return node('p', `${what}: 연결 실패: ${message}`, { 'data-state': 'error', role: 'alert' });
  }
  return node('p', `${what}: 확인 불가 (응답 상태를 알 수 없습니다)`, { 'data-state': 'unknown' });
}

function field(list, name, value, attrs = {}) {
  const row = node('li', null, attrs);
  row.append(node('strong', `${name}: `), node('span', value));
  list.append(row);
}

function renderMe(me) {
  const box = node('section', null, { 'data-part': 'me', 'aria-label': '현재 로그인' });
  box.append(node('h3', '현재 로그인'));
  const note = modeNote(me);
  if (note) box.append(note);
  const pending = nonOkState(me, '현재 로그인 정보');
  if (pending) {
    box.append(pending);
    return box;
  }
  const data = me.data ?? {};
  const user = data.user ?? {};
  const device = data.device ?? {};
  const session = data.session ?? {};
  const deviceStatus = statusView(DEVICE_STATUS, device.status);
  const sessionStatus = statusView(SESSION_STATUS, session.status);
  const list = node('ul');
  field(list, '사용자', `${textOf(user.label)} (${textOf(user.id, 'ID 없음')})`, { 'data-field': 'user' });
  field(list, '현재 기기', `${textOf(device.label)} (${textOf(device.id, 'ID 없음')}) · ${deviceStatus.label}`,
    { 'data-field': 'device', 'data-status': deviceStatus.raw, 'data-tone': deviceStatus.tone });
  field(list, '현재 세션', `${textOf(session.id, 'ID 없음')} · ${sessionStatus.label}`,
    { 'data-field': 'session', 'data-status': sessionStatus.raw, 'data-tone': sessionStatus.tone });
  box.append(list);
  if (deviceStatus.tone !== 'ok' || sessionStatus.tone !== 'ok') {
    box.append(node('p', '이 접속은 정상 상태가 아닙니다. 기기·세션 상태를 확인하세요.', { 'data-state': 'attention', role: 'status' }));
  }
  return box;
}

function renderList(resource, { part, title, what, emptyText, describe }) {
  const box = node('section', null, { 'data-part': part, 'aria-label': title });
  box.append(node('h3', title));
  const note = modeNote(resource);
  if (note) box.append(note);
  const pending = nonOkState(resource, what);
  if (pending) {
    box.append(pending);
    return box;
  }
  const rows = Array.isArray(resource.data) ? resource.data : [];
  if (rows.length === 0) {
    box.append(node('p', emptyText, { 'data-state': 'empty' }));
    return box;
  }
  const list = node('ul');
  for (const row of rows) {
    const { text, status } = describe(row ?? {});
    list.append(node('li', text, { 'data-status': status.raw, 'data-tone': status.tone }));
  }
  box.append(list);
  return box;
}


// 14단계(학생 구현): renderDecision — 업무 앱 접속 요청의 판정(허용·거부·추가 확인·확인 불가)과 요청 실패를 구분합니다.
// - 입력: renderDecision({ status, mode, data?, error?, appId }), data = { appId, decision, reason, checkedAt }
// - 판정은 한국어 뜻과 원래 코드값을 함께 적습니다. 목록에 없는 decision 은 확인 불가(unknown)로 처리합니다.
// - 요청 실패(error)는 서버의 거부 판정이 아니므로 「요청 실패」로 따로 보여 주고, 확인 불가·요청 실패를 허용처럼 보이게 하지 않습니다.
const DECISIONS = {
  allow: { text: '허용', tone: 'allow', note: '정책상 접근이 허용되었습니다. 실제 앱 접속 성공을 보장하지는 않습니다.' },
  deny: { text: '거부', tone: 'deny', note: '정책상 접근이 거부되었습니다.' },
  challenge: { text: '추가 확인 필요', tone: 'challenge', note: '추가 인증 또는 확인이 필요합니다. 이 앱이 확인 절차를 대신 수행하지 않습니다.' },
  unknown: { text: '확인 불가', tone: 'unknown', note: '판정을 확인할 수 없습니다. 허용되지 않은 것으로 보고 접속하지 마세요.' },
};

function formatCheckedAt(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '판정 시각 확인 불가';
  const local = new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
  return `${local} (한국 시각, 원본 ${value})`;
}

function renderDecisionView(input) {
  const { status, mode, data, error, appId } = input ?? {};
  const root = node('div', null, { 'data-student': 'decision', 'data-status': typeof status === 'string' ? status : 'unknown' });
  const note = modeNote({ mode });
  if (note) root.append(note);
  const targetApp = textOf(data?.appId ?? appId, '');

  if (status === 'idle' || status === undefined) {
    root.append(node('p', '앱을 골라 접속을 요청하세요. 아직 판정을 요청하지 않았습니다.', { 'data-state': 'idle' }));
    return root;
  }
  if (targetApp) root.append(node('p', `요청한 업무 앱: ${targetApp}`, { 'data-field': 'appId' }));
  if (status === 'loading') {
    root.append(node('p', '판정 확인 중… 아직 허용·거부가 정해지지 않았습니다.', { 'data-state': 'loading', role: 'status' }));
    return root;
  }
  if (status === 'error') {
    const message = textOf(error?.message, '서버가 이유를 알려 주지 않았습니다.');
    root.append(
      node('p', `요청 실패: ${message}`, { 'data-state': 'error', role: 'alert' }),
      node('p', '판정 요청 자체가 실패해 판정을 받지 못했습니다. 이것은 접근 거부 판정이 아니며, 허용된 것도 아닙니다. 연결 상태를 확인한 뒤 다시 요청하세요.', { 'data-state': 'error' }),
    );
    return root;
  }
  if (status !== 'ok') {
    root.append(node('p', '확인 불가(unknown): 응답 상태를 알 수 없습니다. 허용되지 않은 것으로 보세요.', { 'data-state': 'unknown' }));
    return root;
  }

  const raw = typeof data?.decision === 'string' ? data.decision : '';
  const known = Object.hasOwn(DECISIONS, raw);
  const view = known ? DECISIONS[raw] : DECISIONS.unknown;
  const code = known ? raw : 'unknown';
  const result = node('p', null, { 'data-field': 'decision', 'data-decision': code, 'data-tone': view.tone });
  result.append(node('strong', '판정: '), node('span', `${view.text}(${code})`));
  root.append(result);
  if (!known) root.append(node('p', `서버가 보낸 판정 값을 알 수 없어 확인 불가로 처리했습니다${raw ? ` (받은 값: ${raw})` : ''}.`, { 'data-state': 'unknown' }));
  root.append(node('p', view.note, { 'data-field': 'decision-note' }));
  const reason = node('p', null, { 'data-field': 'reason' });
  reason.append(node('strong', '판정 이유: '), node('span', textOf(data?.reason, '서버가 이유를 보내지 않았습니다.')));
  const time = node('p', null, { 'data-field': 'checkedAt' });
  time.append(node('strong', '판정 시각: '), node('span', formatCheckedAt(data?.checkedAt)));
  root.append(reason, time);
  return root;
}

export function createStudentView() {
  return {
    renderIdentity(input) {
      const { me, devices, sessions } = input ?? {};
      const root = node('div', null, { 'data-student': 'identity' });
      root.append(
        renderMe(me),
        renderList(devices, {
          part: 'devices', title: '내 기기 목록', what: '기기 목록', emptyText: '등록된 기기가 없습니다.',
          describe: (row) => {
            const status = statusView(DEVICE_STATUS, row.status);
            return { text: `${textOf(row.label)} (${textOf(row.id, 'ID 없음')}) · ${status.label}`, status };
          },
        }),
        renderList(sessions, {
          part: 'sessions', title: '내 로그인 세션', what: '세션 목록', emptyText: '로그인 세션이 없습니다.',
          describe: (row) => {
            const status = statusView(SESSION_STATUS, row.status);
            return { text: `${textOf(row.id, 'ID 없음')} · ${status.label}`, status };
          },
        }),
      );
      return root;
    },
    renderDecision(input) {
      return renderDecisionView(input);
    },
    renderEvents() { return '학생 구현 대기: 본인 접속·XDR 기록을 연결하세요.'; },
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
