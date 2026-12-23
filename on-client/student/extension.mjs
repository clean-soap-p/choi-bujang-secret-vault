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


// 15단계(학생 구현): renderEvents — 내 접속 기록(kind: access)과 저장된 XDR 경보(kind: xdr) 목록·필터·상세.
// - 입력: renderEvents({ status, mode, data?, error? }), data 는 본인의 최근 기록 배열(최대 40건, 서버가 이미 저장한 기록)입니다.
// - 받은 배열은 복사해서 at 기준 최신순으로 정렬합니다. 원본 배열·서버 데이터는 바꾸지 않고, 서버에 다시 묻지 않습니다.
// - 필터(기록 종류·업무 앱·접속 상태)와 상세 보기는 이 함수가 돌려준 DOM 안에서만 다시 그립니다.
// - 새 입력이 올 때마다(같은 ID의 기록이 다시 와도) 상세 선택을 먼저 초기화하고 목록을 새로 그립니다. 상세는 버튼을 다시 눌러야 열립니다.
// - supportedActions 가 비어 있으면 조치 버튼을 만들지 않습니다(실제 조치 버튼은 만들지 않음).
const EVENT_KINDS = { access: '접속', xdr: 'XDR 경보' };
const ACCESS_STATES = {
  allowed: { text: '허용됨', tone: 'ok' },
  denied: { text: '거부됨', tone: 'attention' },
  unknown: { text: '확인 불가', tone: 'unknown' },
};
const EVENT_FILTERS = [
  { key: 'kind', label: '기록 종류', read: (event) => event.kind },
  { key: 'appId', label: '업무 앱', read: (event) => event.appId },
  { key: 'access', label: '접속 상태', read: (event) => event.state?.access },
];
const UNVERIFIED_CODES = ['CONTRACT_MISMATCH', 'ENGINE_RESULT_UNVERIFIED'];

const kindText = (kind) => (Object.hasOwn(EVENT_KINDS, kind) ? `${EVENT_KINDS[kind]}(${kind})` : `확인 불가(${textOf(kind, 'unknown')})`);
const appText = (appId) => (typeof appId === 'string' && appId.trim() ? appId : '앱 확인 불가(appId 없음)');
const filterValue = (value) => (typeof value === 'string' && value ? value : '(없음)');

function stateText(table, value) {
  const raw = typeof value === 'string' && value ? value : 'unknown';
  const known = Object.hasOwn(table, raw) ? table[raw] : null;
  if (!known) return { label: `확인 불가(${raw})`, tone: 'unknown', raw };
  const prefix = known.tone === 'attention' ? '[주의] ' : '';
  return { label: `${prefix}${known.text}(${raw})`, tone: known.tone, raw };
}

function formatEventTime(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return `시각 확인 불가(${textOf(value, '없음')})`;
  const local = new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
  return `${local} (한국 시각, 원본 ${value})`;
}

function sortedEvents(data) {
  const time = (event) => { const t = Date.parse(event?.at); return Number.isFinite(t) ? t : -Infinity; };
  return [...data].sort((a, b) => time(b) - time(a));
}

function createEventsView() {
  // 필터 선택은 같은 파일 안에 둡니다. 상세 선택은 새 자료가 올 때마다 초기화합니다.
  const filters = { kind: 'all', appId: 'all', access: 'all' };
  let selectedId = null;

  function textRows(title, rows) {
    const box = node('div', null, { 'data-part': title });
    box.append(node('h5', title));
    const list = Array.isArray(rows) ? rows : [];
    if (list.length === 0) { box.append(node('p', `${title} 없음`)); return box; }
    const ul = node('ul');
    for (const row of list) ul.append(node('li', `${textOf(row?.id, 'ID 없음')}: ${textOf(row?.text, '내용 없음')}`));
    box.append(ul);
    return box;
  }

  function renderDetail(slot, event) {
    slot.replaceChildren();
    if (!event) {
      slot.append(node('p', '상세를 볼 기록의 「상세」 버튼을 누르세요.', { 'data-state': 'idle' }));
      return;
    }
    const detail = node('section', null, { 'data-student-event-detail': event.id, 'aria-label': `${event.id} 상세 내용` });
    detail.append(node('h4', `${event.id} 상세`));
    const info = node('ul');
    info.append(
      node('li', `사건 ID: ${event.id}`),
      node('li', `발생 시각: ${formatEventTime(event.at)}`),
      node('li', `종류: ${kindText(event.kind)}`),
      node('li', `앱: ${appText(event.appId)}`),
      node('li', `요약: ${textOf(event.summary, '요약 없음')}`),
    );
    detail.append(info, textRows('근거(evidence)', event.evidence), textRows('규칙(rules)', event.rules));
    const states = node('div', null, { 'data-part': 'state' });
    states.append(node('h5', '상태(state) — 세 값을 따로 표시'));
    const ul = node('ul');
    const access = stateText(ACCESS_STATES, event.state?.access);
    const session = statusView(SESSION_STATUS, event.state?.session);
    const device = statusView(DEVICE_STATUS, event.state?.device);
    ul.append(
      node('li', `접속(access): ${access.label}`, { 'data-state-field': 'access', 'data-status': access.raw, 'data-tone': access.tone }),
      node('li', `세션(session): ${session.label}(${session.raw})`, { 'data-state-field': 'session', 'data-status': session.raw, 'data-tone': session.tone }),
      node('li', `기기(device): ${device.label}(${device.raw})`, { 'data-state-field': 'device', 'data-status': device.raw, 'data-tone': device.tone }),
    );
    states.append(ul);
    detail.append(states);
    // 16단계: 조치 실행은 아직 연결되지 않았습니다. supportedActions 가 비어 있으면 버튼을 만들지 않고,
    // 조치가 넘어온 경우에만 「<action> 미지원」 비활성 버튼과 안내를 둡니다. 어떤 요청도 보내지 않습니다.
    const actions = Array.isArray(event.supportedActions) ? event.supportedActions.filter((action) => typeof action === 'string' && action) : [];
    if (actions.length === 0) {
      detail.append(node('p', '지원되는 조치가 없습니다. 조치 버튼은 만들지 않았습니다.', { 'data-field': 'supportedActions' }));
    } else {
      const box = node('div', null, { 'data-field': 'supportedActions', 'data-state': 'unsupported' });
      box.append(node('p', '아직 지원하지 않는 조치입니다. 조치 실행 연결은 준비 중이며, 아래 버튼은 눌러도 요청을 보내지 않습니다.'));
      for (const action of actions) {
        const button = node('button', `${action} 미지원`, { type: 'button', disabled: '', 'aria-disabled': 'true', 'data-unsupported-action': action });
        button.disabled = true;
        box.append(button);
      }
      detail.append(box);
    }
    slot.append(detail);
  }

  function renderRows(listSlot, countSlot, detailSlot, events) {
    const shown = events.filter((event) => EVENT_FILTERS.every(({ key, read }) => filters[key] === 'all' || filterValue(read(event)) === filters[key]));
    countSlot.textContent = `표시 ${shown.length}건 / 받은 기록 ${events.length}건`;
    listSlot.replaceChildren();
    if (shown.length === 0) {
      listSlot.append(node('p', '선택한 필터에 맞는 기록이 없습니다. 필터를 「전체」로 바꿔 보세요.', { 'data-state': 'filtered-empty' }));
    } else {
      const ol = node('ol');
      for (const event of shown) {
        const row = node('li', null, { 'data-student-event-id': event.id, 'data-kind': filterValue(event.kind) });
        row.append(node('span', `${event.id} · ${formatEventTime(event.at)} · ${kindText(event.kind)} · ${appText(event.appId)} · ${textOf(event.summary, '요약 없음')} `));
        const button = node('button', '상세', { type: 'button', 'aria-label': `${event.id} 상세`, 'aria-pressed': String(selectedId === event.id) });
        button.addEventListener('click', () => {
          selectedId = event.id;
          renderRows(listSlot, countSlot, detailSlot, events);
          renderDetail(detailSlot, event);
          const again = listSlot.querySelector(`button[aria-label="${CSS.escape(`${event.id} 상세`)}"]`);
          if (again) again.focus();
        });
        row.append(button);
        ol.append(row);
      }
      listSlot.append(ol);
    }
    // 필터로 숨겨진 기록의 상세는 닫습니다.
    if (selectedId && !shown.some((event) => event.id === selectedId)) selectedId = null;
    if (!selectedId) renderDetail(detailSlot, null);
  }

  function renderFilters(events, onChange) {
    const box = node('div', null, { 'data-part': 'filters' });
    for (const { key, label, read } of EVENT_FILTERS) {
      const id = `student-events-filter-${key}`;
      const wrap = node('p');
      const labelEl = node('label', `${label} `, { for: id });
      const select = node('select', null, { id, name: key, 'aria-label': label });
      const values = [...new Set(events.map((event) => filterValue(read(event))))].sort();
      if (filters[key] !== 'all' && !values.includes(filters[key])) filters[key] = 'all';
      const all = node('option', '전체', { value: 'all' });
      select.append(all);
      for (const value of values) {
        const text = key === 'kind' ? kindText(value) : key === 'access' ? stateText(ACCESS_STATES, value).label : (value === '(없음)' ? '앱 확인 불가(appId 없음)' : value);
        select.append(node('option', text, { value }));
      }
      select.value = filters[key];
      select.addEventListener('change', () => { filters[key] = select.value; onChange(); });
      wrap.append(labelEl, select);
      box.append(wrap);
    }
    return box;
  }

  return function renderEvents(input) {
    const { status, mode, data, error } = input ?? {};
    // 새 입력(다시 불러오기·불러오는 중·오류·같은 ID의 새 기록 포함)마다 이전 상세 선택을 먼저 초기화합니다.
    // 상세는 새 목록에서 사용자가 「<event.id> 상세」 버튼을 다시 눌러야 열립니다.
    selectedId = null;
    const root = node('div', null, { 'data-student': 'events', 'data-status': typeof status === 'string' ? status : 'unknown' });
    const note = modeNote({ mode });
    if (note) root.append(note);
    root.append(node('p', '본인의 최근 기록(최대 40건)과 서버에 이미 저장된 XDR 경보입니다. 모든 직원의 전체 이력이나 실시간 위협 탐지가 아닙니다.'));
    if (status !== 'ok') {
      // 새 자료가 오기 전(불러오는 중·실패)에는 이전 목록을 남기지 않습니다.
      if (status === 'loading') {
        root.append(node('p', '기록을 불러오는 중…', { 'data-state': 'loading', role: 'status' }));
      } else if (status === 'error') {
        const message = textOf(error?.message, '서버가 이유를 알려 주지 않았습니다.');
        const unverified = UNVERIFIED_CODES.includes(error?.code);
        root.append(node('p', unverified
          ? `기록을 불러오지 못했습니다(확인 불가): ${message}`
          : `기록을 불러오지 못했습니다: ${message}`, { 'data-state': unverified ? 'unknown' : 'error', role: 'alert' }));
        root.append(node('p', '실패한 조회이며, 기록이 없다는 뜻이 아닙니다. 이전 목록은 표시하지 않습니다.'));
      } else {
        root.append(node('p', '기록 상태를 확인할 수 없습니다(확인 불가).', { 'data-state': 'unknown' }));
      }
      return root;
    }
    const events = Array.isArray(data) ? sortedEvents(data) : [];
    if (events.length === 0) {
      root.append(node('p', '표시할 기록이 없습니다. (조회는 성공했고 받은 기록이 0건입니다)', { 'data-state': 'empty', role: 'status' }));
      return root;
    }
    const countSlot = node('p', null, { 'data-field': 'count', role: 'status' });
    const listSlot = node('div', null, { 'data-part': 'list' });
    const detailSlot = node('div', null, { 'data-part': 'detail' });
    const refreshRows = () => renderRows(listSlot, countSlot, detailSlot, events);
    root.append(renderFilters(events, refreshRows), countSlot, listSlot, detailSlot);
    refreshRows();
    return root;
  };
}


// 16단계(학생 구현): renderStatus — 기기·세션·도움정보의 불러오는 중 / 빈 목록 / 실패를 나누고, 알림과 다시 시도 안내를 보여 줍니다.
// - 입력: renderStatus({ devices, sessions, notifications, diagnostics, mode }). 진단 정보(diagnostics)는 제공 화면이 조회해 전달하며,
//   학생 코드는 /api/diagnostics 를 직접 호출하지 않습니다. 자동으로 다시 요청하지 않습니다(다시 시도는 사용자가 「다시 불러오기」를 직접 누름).
// - 다시 불러와 성공하면 새 입력으로 화면 전체를 새로 그리므로 이전 실패 안내가 남지 않습니다.
// - 도움정보는 requestId·component·version·checkedAt·engine.mode·engine.code 만 보여 주고, 「도움정보 복사」를 누를 때만 그 값만 복사합니다.
const STATUS_RESOURCE_NAMES = { me: '로그인 정보', apps: '업무 앱', events: '보안 기록', devices: '기기', sessions: '세션', diagnostics: '도움정보', access: '접속 판정' };
const RETRY_GUIDE = '다시 시도는 위쪽 「다시 불러오기」 버튼을 직접 누르세요. 자동으로 다시 요청하지 않습니다.';
const SAFE_CODE = /^[A-Za-z0-9_.:-]{1,64}$/;
const safeCode = (code) => (typeof code === 'string' && SAFE_CODE.test(code) ? code : 'UNKNOWN');
const isTimeout = (error) => /TIMEOUT/i.test(safeCode(error?.code));

function failureLines(what, error, { retry = RETRY_GUIDE } = {}) {
  const message = textOf(error?.message, '서버가 이유를 알려 주지 않았습니다.');
  const lines = [node('p', `${what}를 불러오지 못했습니다${isTimeout(error) ? '(시간 초과)' : ''}: ${message} [${safeCode(error?.code)}]`, { 'data-state': isTimeout(error) ? 'timeout' : 'error', role: 'alert' })];
  if (retry) lines.push(node('p', retry, { 'data-field': 'retry' }));
  return lines;
}

function statusSection(part, title, resource, { what, emptyText, describe, scopeNote }) {
  const box = node('section', null, { 'data-part': part, 'aria-label': title, 'data-status': typeof resource?.status === 'string' ? resource.status : 'unknown' });
  box.append(node('h3', title));
  if (scopeNote) box.append(node('p', scopeNote));
  const note = modeNote(resource);
  if (note) box.append(note);
  const status = resource?.status;
  if (status === 'loading') { box.append(node('p', `${what}를 불러오는 중…`, { 'data-state': 'loading', role: 'status' })); return box; }
  if (status === 'error') { box.append(...failureLines(what, resource.error)); return box; }
  if (status !== 'ok') { box.append(node('p', `${what} 상태를 확인할 수 없습니다(확인 불가).`, { 'data-state': 'unknown' })); return box; }
  const rows = Array.isArray(resource.data) ? resource.data : [];
  if (rows.length === 0) { box.append(node('p', emptyText, { 'data-state': 'empty', role: 'status' })); return box; }
  const ul = node('ul');
  for (const row of rows) {
    const { text, status: view } = describe(row ?? {});
    ul.append(node('li', text, { 'data-status': view.raw, 'data-tone': view.tone }));
  }
  box.append(ul);
  return box;
}

function safeDiagnostics(data) {
  const engine = data?.engine ?? {};
  const pick = (value) => (typeof value === 'string' && value.length <= 200 ? value : '확인 불가');
  return {
    requestId: pick(data?.requestId),
    component: pick(data?.component),
    version: pick(data?.version),
    checkedAt: pick(data?.checkedAt),
    'engine.mode': pick(engine.mode),
    'engine.code': typeof engine.code === 'string' ? safeCode(engine.code) : '확인 불가',
  };
}

function createStatusView() {
  let copyFocused = false;

  return function renderStatus(input) {
    const { devices, sessions, notifications, diagnostics, mode } = input ?? {};
    // 앱이 이 칸을 다시 그릴 때 「도움정보 복사」에 있던 초점을 새 버튼으로 되돌립니다.
    copyFocused = typeof document !== 'undefined' && document.activeElement?.dataset?.studentCopy === 'diagnostics';
    const root = node('div', null, { 'data-student': 'status' });
    const overall = modeNote({ mode });
    if (overall) root.append(overall);

    // 알림: 제공 코드가 모아 준 notifications 를 항목마다 resource·code·message 로 표시합니다.
    const alertBox = node('section', null, { 'data-part': 'notifications', 'aria-label': '알림' });
    alertBox.append(node('h3', '알림'));
    const list = Array.isArray(notifications) ? notifications : [];
    if (list.length === 0) {
      alertBox.append(node('p', '주의할 알림이 없습니다.', { 'data-state': 'empty', role: 'status' }));
    } else {
      const ul = node('ul');
      for (const item of list) {
        const resource = textOf(item?.resource, 'unknown');
        const name = STATUS_RESOURCE_NAMES[resource] ?? resource;
        ul.append(node('li', `[${name}(${resource})] ${safeCode(item?.code)}: ${textOf(item?.message, '내용 없음')}`, { 'data-resource': resource }));
      }
      alertBox.append(ul);
      if (list.some((item) => ['me', 'apps', 'events', 'devices', 'sessions'].includes(item?.resource) && !['noncompliant', 'unknown', 'expired', 'revoked', 'xdr', 'access'].includes(item?.code))) {
        alertBox.append(node('p', RETRY_GUIDE, { 'data-field': 'retry' }));
      }
    }

    const devicesBox = statusSection('devices', '등록 기기', devices, {
      what: '기기 정보', emptyText: '등록된 기기가 없습니다. (조회는 성공했고 기기가 0개입니다)',
      scopeNote: '내 이름으로 등록되고 회수되지 않은 기기(최대 100개)입니다.',
      describe: (row) => {
        const status = statusView(DEVICE_STATUS, row.status);
        return { text: `${textOf(row.label)} · ${status.label}(${status.raw})`, status };
      },
    });
    const sessionsBox = statusSection('sessions', '현재 연결 세션', sessions, {
      what: '세션 정보', emptyText: '현재 연결 없음. (조회는 성공했고 검증된 연결이 없습니다)',
      scopeNote: '지금 검증된 연결 한 개의 세션입니다. 지난 세션 목록이 아닙니다.',
      describe: (row) => {
        const status = statusView(SESSION_STATUS, row.status);
        return { text: `${textOf(row.id, 'ID 없음')} · ${status.label}(${status.raw})`, status };
      },
    });

    // 도움정보: 제공 화면이 조회한 결과만 받아 안전한 여섯 값만 보여 주고, 버튼을 누를 때만 복사합니다.
    const diagBox = node('section', null, { 'data-part': 'diagnostics', 'aria-label': '도움정보' });
    diagBox.append(node('h3', '도움정보'));
    diagBox.append(node('p', '도움 요청에 쓰는 정보입니다. 비밀번호·토큰·API 키는 넣지 않습니다.'));
    let safe = null;
    const dstatus = diagnostics?.status;
    if (dstatus === 'ok') {
      safe = safeDiagnostics(diagnostics.data);
      const ul = node('ul');
      ul.append(
        node('li', `requestId: ${safe.requestId}`), node('li', `component: ${safe.component}`), node('li', `version: ${safe.version}`),
        node('li', `checkedAt: ${safe.checkedAt}`), node('li', `engine.mode: ${safe['engine.mode']}`), node('li', `engine.code: ${safe['engine.code']}`),
      );
      diagBox.append(ul);
    } else if (dstatus === 'loading') {
      diagBox.append(node('p', '도움정보를 불러오는 중…', { 'data-state': 'loading', role: 'status' }));
    } else if (dstatus === 'error') {
      diagBox.append(...failureLines('도움정보', diagnostics.error, { retry: '다시 시도는 위쪽 「도움정보」 카드의 불러오기 버튼을 직접 누르세요. 자동으로 다시 요청하지 않습니다.' }));
    } else {
      diagBox.append(node('p', '아직 도움정보를 불러오지 않았습니다. 위쪽 「도움정보」 카드에서 불러오면 여기에 안전한 값만 표시됩니다.', { 'data-state': 'idle' }));
    }
    const copyResult = node('p', null, { 'data-field': 'copy-result', role: 'status' });
    const copyButton = node('button', '도움정보 복사', { type: 'button', 'data-student-copy': 'diagnostics' });
    copyButton.disabled = !safe;
    copyButton.addEventListener('click', async () => {
      if (!safe) { copyResult.textContent = '복사할 도움정보가 없습니다. 먼저 도움정보를 불러오세요.'; return; }
      const text = JSON.stringify(safe, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        copyResult.textContent = '도움정보(위 여섯 값)를 클립보드에 복사했습니다. 붙여 넣기 전에 비밀값이 없는지 확인하세요.';
      } catch {
        copyResult.textContent = '클립보드에 복사하지 못했습니다. 위 값을 직접 선택해 복사하세요.';
      }
    });
    diagBox.append(copyButton, copyResult);

    root.append(alertBox, devicesBox, sessionsBox, diagBox);
    if (copyFocused) queueMicrotask(() => { if (copyButton.isConnected && !copyButton.disabled) copyButton.focus(); });
    return root;
  };
}


// 17단계(학생 구현): renderAiConnection — 앱 서버를 거친 수업용 AI 연결 점검 결과와 실패 원인을 구분해 안내합니다.
// - 입력: renderAiConnection({ status, mode, data?, error?, checkedAt, explanationAccepted:false })
//   data = { transportChecked:true, audienceAuthorization:'test'|'verified', modelCount, help }
// - 점검(모델 목록 응답)만으로 사건 설명이 된 것이 아닙니다. 사건 설명은 보안 기록에서 따로 요청합니다.
// - 호출될 때마다 새 DOM 을 만들어 현재 입력만 보여 줍니다. 다시 점검해 성공하면 이전 오류 안내가 사라지고,
//   idle 이 다시 오면(계정 연결을 다시 하는 경우 등) 이전 점검 결과 없이 「AI 연결 점검 전」으로 돌아갑니다.
// - 자동으로 다시 점검하지 않습니다. 열쇠·토큰·원문 오류는 화면에 쓰지 않고 안전한 code·message 만 씁니다.
const AI_ERROR_GROUPS = [
  { key: 'provisioning', title: '권한 준비 중·확인 불가', codes: ['ON_AI_PROVISIONING_PENDING', 'ON_AI_AUTHORIZATION_CHANGED', 'AI_REQUEST_UNVERIFIED', 'SUBJECT_SCOPE_UNVERIFIED'],
    guide: '학생 잘못이 아닐 수 있습니다. 운영 측 계정·앱 권한 준비가 끝나야 연결됩니다. 담당자에게 계정 연결과 앱 권한 확인을 요청하세요.' },
  { key: 'auth', title: '인증 필요·실패', codes: ['ON_AI_LOGIN_REQUIRED', 'ON_AI_LOGIN_EXPIRED', 'ON_AI_LOGIN_REJECTED', 'WB_CLCO_AUTH_REQUIRED'],
    guide: '보호 현황의 계정 연결 확인을 다시 진행하세요. 그래도 같으면 담당자에게 확인하세요. Workbench 열쇠나 AI 회사 열쇠를 복사해 붙이지 마세요.' },
  { key: 'blocked', title: '접근 제한', codes: ['WB_CLCO_ACCESS_BLOCKED'],
    guide: '학생 앱 AI 이용이 제한된 상태입니다. 계정 연결을 다시 확인하고 담당자에게 이용 권한을 확인하세요.' },
  { key: 'quota', title: '반 사용량·이용 한도', codes: ['WB_CLCO_COHORT_BUDGET_EXHAUSTED', 'WB_CLCO_LIMIT_REACHED'],
    guide: '사용량이나 한도 문제입니다. 담당자에게 확인하세요.' },
  { key: 'session', title: '이용 시간 아님', codes: ['WB_CLCO_SESSION_CLOSED'],
    guide: '현재 AI 이용 시간이 아닙니다. 이용 시간을 확인한 뒤 직접 다시 점검하세요.' },
  { key: 'transient', title: '요청 제한·시간 초과·네트워크', codes: ['WB_CLCO_RATE_LIMITED', 'WB_CLCO_TIMEOUT', 'REQUEST_TIMEOUT', 'ENGINE_TIMEOUT', 'TIMEOUT', 'ON_AI_LOGIN_TIMEOUT', 'ON_AI_LOGIN_UNAVAILABLE', 'NETWORK_ERROR'],
    guide: '일시적인 문제일 수 있습니다. 잠시 뒤 「현재 API 연결 점검」을 직접 다시 누르세요. 자동으로 다시 점검하지 않습니다.' },
  { key: 'cancelled', title: '취소됨', codes: ['WB_CLCO_CANCELLED', 'CANCELLED', 'REQUEST_CANCELLED'],
    guide: '점검을 취소했습니다. 이전 결과는 현재 결과가 아닙니다. 필요하면 직접 다시 점검하세요.' },
  { key: 'no-model', title: '쓸 수 있는 모델 없음', codes: ['ON_AI_MODEL_LIST_EMPTY', 'MODEL_NOT_CONFIGURED'],
    guide: '현재 앱 권한으로 쓸 수 있는 AI 모델이 없습니다. 담당자에게 모델 허용 설정 확인을 요청하세요.' },
];
const AI_SECRETISH = /(?:Bearer\s+\S+|sk-[A-Za-z0-9_-]{6,}|-----BEGIN|api[_ -]?key|token|password|비밀번호|토큰|열쇠\s*[:=])/i;
const safeAiMessage = (message) => {
  const text = textOf(message, '');
  return text && !AI_SECRETISH.test(text) && text.length <= 300 ? text : '안전하게 표시할 수 있는 메시지가 없습니다.';
};

function aiErrorGroup(code) {
  return AI_ERROR_GROUPS.find((group) => group.codes.includes(code))
    ?? { key: 'unknown', title: '확인 불가', guide: 'AI 연결 상태를 확인할 수 없습니다. 담당자에게 계정 연결과 앱 권한 확인을 요청하세요.' };
}

function renderAiConnectionView(input) {
  const { status, mode, data, error, checkedAt } = input ?? {};
  const root = node('div', null, { 'data-student': 'ai-connection', 'data-status': typeof status === 'string' ? status : 'unknown' });
  const note = modeNote({ mode });
  if (note) root.append(note);
  root.append(node('p', '이 칸은 앱 서버를 거친 수업용 AI 연결 점검 결과입니다. 사건 설명은 보안 기록에서 따로 요청합니다.'));
  if (status === 'idle' || status === undefined) {
    root.append(node('p', 'AI 연결 점검 전: 아직 점검하지 않았습니다. 연결 후 「현재 API 연결 점검」을 직접 누르세요.', { 'data-state': 'idle' }));
    return root;
  }
  if (status === 'loading') {
    root.append(node('p', 'AI 연결 점검 중… 결과가 오기 전에는 연결됐다고 보지 않습니다.', { 'data-state': 'loading', role: 'status' }));
    return root;
  }
  if (status === 'error') {
    const code = safeCode(error?.code);
    const group = aiErrorGroup(code);
    root.append(
      node('p', `AI 연결 점검 실패 — ${group.title}: [${code}] ${safeAiMessage(error?.message)}`, { 'data-state': group.key === 'cancelled' ? 'cancelled' : 'error', 'data-ai-error': group.key, role: 'alert' }),
      node('p', group.guide, { 'data-field': 'next-step' }),
      node('p', '사건 설명은 실행되지 않았습니다. 기존 접속 기록과 보안 기록은 그대로입니다.'),
    );
    return root;
  }
  if (status !== 'ok') {
    root.append(node('p', 'AI 연결 상태를 확인할 수 없습니다(확인 불가). 연결됐다고 보지 않습니다.', { 'data-state': 'unknown' }));
    return root;
  }
  const authorization = data?.audienceAuthorization;
  const authText = authorization === 'verified' ? '앱 권한 확인 후 점검(verified)'
    : authorization === 'test' ? '시험 연결 점검(test)' : '확인 불가(unknown)';
  const modelCount = Number.isInteger(data?.modelCount) && data.modelCount >= 0 ? data.modelCount : null;
  const list = node('ul');
  list.append(
    node('li', `점검 종류: ${authText}`, { 'data-field': 'audienceAuthorization', 'data-status': typeof authorization === 'string' ? authorization : 'unknown' }),
    node('li', `전송 확인: ${data?.transportChecked === true ? '앱 서버를 거쳐 응답 받음' : '확인 불가'}`),
    node('li', `응답 모델 수: ${modelCount === null ? '확인 불가' : `${modelCount}개`}`, { 'data-field': 'modelCount' }),
    node('li', `점검 시각: ${formatCheckedAt(checkedAt)}`, { 'data-field': 'checkedAt' }),
  );
  root.append(node('p', 'AI 연결 점검 결과', { 'data-state': 'ok' }), list);
  if (authorization === 'test') root.append(node('p', '시험 연결만 확인했습니다. 앱 권한 확인(verified)은 아직 아닙니다.', { 'data-state': 'attention' }));
  if (modelCount === 0) root.append(node('p', '응답 모델이 0개입니다. 담당자에게 모델 허용 설정 확인을 요청하세요.', { 'data-state': 'attention' }));
  root.append(node('p', '연결만 점검했습니다. 사건 설명은 아직 실행하지 않았습니다. 모델 목록 응답은 사건 설명 결과가 아닙니다.', { 'data-field': 'explanation-not-run' }));
  root.append(node('p', '다시 점검하려면 「현재 API 연결 점검」을 직접 누르세요. 자동으로 다시 점검하지 않습니다.'));
  return root;
}

// 17단계 기초(18단계에서 넓힘): renderExplanation — 선택한 사건의 AI 설명 결과를 보여 줍니다.
// - 입력: renderExplanation({ event, explanation, checkedAt }), explanation = { status, mode, data?, error? }
// - ok 일 때만 바깥 요소에 data-student-explanation-event(event.id)를 붙이고 사건 ID 와 explanation.data.summary 를 보여 줍니다.
// - 실패면 안전한 code·message 와 「기록은 그대로」를 적고 data-student-explanation-event 는 붙이지 않습니다.
// 18단계(학생 구현): renderExplanation — AI 설명을 그 기록의 근거·규칙·현재 상태와 이어서 보여 줍니다.
// - 제공 코드가 근거 ID·조치·executed 를 이미 검사하지만, 학생 함수도 현재 event 와 다시 대조합니다.
//   맞지 않으면 성공 표식(data-student-explanation-event)을 붙이지 않고 쓸 수 없다고 보여 줍니다.
// - 호출마다 새 DOM 을 만들므로 다른 기록 선택·다시 불러오기·실패 시 이전 설명과 성공 속성이 남지 않습니다.
// - 실행 버튼은 만들지 않습니다. AI 설명·제안은 참고용이며 아무것도 실행하지 않습니다.
const EVENT_STATE_NAMES = [['access', '접속'], ['session', '세션'], ['device', '기기']];

const EXPLANATION_ERROR_REASONS = {
  ON_AI_INVALID_OUTPUT: '근거 부족·불일치: AI 설명의 근거 ID나 조치·응답 형식이 이 기록과 맞지 않아 설명을 쓸 수 없습니다.',
  ON_AI_INVALID_INPUT: '근거 부족: 설명에 필요한 이 기록의 근거·규칙을 확인할 수 없어 설명을 요청하지 않았습니다.',
};

function explanationErrorReason(code) {
  if (EXPLANATION_ERROR_REASONS[code]) return EXPLANATION_ERROR_REASONS[code];
  const group = aiErrorGroup(code);
  return `${group.title}: ${group.guide}`;
}

const isObj = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIdList = (list) => Array.isArray(list) && list.length > 0 && list.every((id) => typeof id === 'string' && id !== '');

// 현재 event 와 설명을 대조합니다. 문제가 있으면 { code, reason } 을, 맞으면 null 을 돌려줍니다.
function explanationMismatch(event, data) {
  if (!isObj(data)) return { code: 'EXPLANATION_DATA_MISSING', reason: '설명 자료가 없어 쓸 수 없습니다.' };
  if (data.executed !== false || data.requiresHumanConfirmation !== true) {
    return { code: 'EXPLANATION_EXECUTED', reason: 'AI가 이미 실행했다고 답했거나 사람 확인이 빠진 설명은 쓸 수 없습니다. 아무 조치도 실행되지 않았습니다.' };
  }
  if (typeof data.eventId === 'string' && data.eventId !== event.id) {
    return { code: 'EXPLANATION_WRONG_EVENT', reason: `다른 기록(${data.eventId})의 설명이라 지금 고른 기록(${event.id})에 붙이지 않습니다.` };
  }
  const evidence = Array.isArray(event.evidence) ? event.evidence : [];
  const known = new Set(evidence.map((row) => row?.id));
  if (!isIdList(data.evidenceIds)) return { code: 'EVIDENCE_MISSING', reason: '근거 부족: 설명이 인용한 근거 ID가 없습니다.' };
  const missing = data.evidenceIds.filter((id) => !known.has(id));
  if (missing.length > 0) {
    return { code: 'EVIDENCE_NOT_IN_EVENT', reason: `근거가 맞지 않음: 이 기록에 없는 근거 ID(${missing.join(', ')})를 인용했습니다. 다른 기록의 설명이거나 지어낸 근거일 수 있습니다.` };
  }
  if (new Set(data.evidenceIds).size !== data.evidenceIds.length) return { code: 'EVIDENCE_DUPLICATED', reason: '근거가 맞지 않음: 같은 근거 ID를 중복 인용했습니다.' };
  if (data.evidenceIds.length !== known.size) return { code: 'EVIDENCE_INCOMPLETE', reason: '근거 부족: 이 기록의 근거를 모두 인용하지 않았습니다.' };
  const proposals = Array.isArray(data.proposals) ? data.proposals : null;
  if (!proposals) return { code: 'PROPOSALS_INVALID', reason: '제안 목록 형식을 확인할 수 없습니다.' };
  const supported = Array.isArray(event.supportedActions) ? event.supportedActions : [];
  for (const p of proposals) {
    if (!isObj(p) || !supported.includes(p.action)) return { code: 'PROPOSAL_UNSUPPORTED', reason: '연동 시스템이 지원하지 않는 조치를 제안해 설명을 쓸 수 없습니다.' };
    if (!isIdList(p.evidenceIds) || p.evidenceIds.some((id) => !known.has(id))) return { code: 'PROPOSAL_EVIDENCE_MISMATCH', reason: '근거가 맞지 않음: 제안이 이 기록에 없는 근거 ID를 인용했습니다.' };
  }
  return null;
}

function rowText(row) {
  return `${textOf(row?.id, '(ID 없음)')} — ${textOf(row?.text, '(내용 없음)')}`;
}

function renderExplanationView(input) {
  const { event, explanation, checkedAt } = input ?? {};
  const status = explanation?.status;
  const eventId = typeof event?.id === 'string' && event.id !== '' ? event.id : '';

  // 1) 실패: event 가 null 이어도 실패 이유를 먼저 보여 줍니다(성공 표식 없음).
  if (status === 'error') {
    const code = safeCode(explanation?.error?.code);
    const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'error' });
    root.append(
      node('p', `AI 설명 실패: [${code}] ${safeAiMessage(explanation?.error?.message)}`, { 'data-state': 'error', role: 'alert' }),
      node('p', `실패 이유 — ${explanationErrorReason(code)}`),
    );
    if (eventId) root.append(node('p', `대상 기록: ${eventId}`));
    root.append(node('p', '기록은 그대로입니다. AI 설명 실패는 과제 실패가 아니며, 업무 앱 판정과 보안 기록 목록은 계속 동작합니다.'));
    return root;
  }

  // 2) 오류 없이 event 가 없으면 기록 선택부터 안내합니다.
  if (!eventId) {
    const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'no-event' });
    root.append(node('p', '보안 기록에서 기록을 먼저 고르세요. 기록을 고른 뒤 그 기록의 AI 설명을 따로 요청할 수 있습니다.', { 'data-state': 'idle' }));
    return root;
  }

  if (status === 'loading') {
    const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'loading' });
    root.append(node('p', `설명 요청 중: ${eventId} 기록의 AI 설명을 기다리는 중입니다. 결과가 오기 전에는 설명을 표시하지 않습니다.`, { 'data-state': 'loading', role: 'status' }));
    return root;
  }

  if (status !== 'ok') {
    const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'idle' });
    root.append(node('p', `선택한 기록: ${eventId}. 아직 AI 설명을 요청하지 않았습니다.`, { 'data-state': 'idle' }));
    return root;
  }

  // 3) 성공 응답이라도 현재 기록과 맞지 않으면 쓰지 않습니다(성공 표식 없음, 내용을 지어내지 않음).
  const data = explanation?.data;
  const mismatch = explanationMismatch(event, data);
  if (mismatch) {
    const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'rejected' });
    root.append(
      node('p', `AI 설명을 쓸 수 없음: [${mismatch.code}] ${mismatch.reason}`, { 'data-state': 'error', role: 'alert' }),
      node('p', `대상 기록: ${eventId}`),
      node('p', '설명 내용은 표시하지 않습니다. 기록은 그대로입니다.'),
    );
    return root;
  }

  // 4) 성공: 바깥 요소에만 성공 표식을 붙입니다.
  const root = node('div', null, { 'data-student': 'explanation', 'data-status': 'ok', 'data-student-explanation-event': eventId });
  const note = modeNote(explanation);
  if (note) root.append(note);
  root.append(
    node('p', `사건 ID: ${eventId}`),
    node('h4', 'AI 설명(참고용)'),
    node('p', textOf(data.summary, '(요약 없음)'), { 'data-field': 'summary' }),
    node('p', 'AI 설명은 해석입니다. 사실 판단은 아래 근거 글과 연동 시스템이 알려 준 상태로 하세요.'),
  );

  const evidenceText = new Map(event.evidence.map((row) => [row.id, row.text]));
  root.append(node('h5', '인용한 근거'));
  const evList = node('ul', null, { 'data-field': 'evidence' });
  for (const id of data.evidenceIds) evList.append(node('li', `${id} — ${textOf(evidenceText.get(id), '(내용 없음)')}`, { 'data-evidence-id': id }));
  root.append(evList);

  root.append(node('h5', '규칙'));
  const rules = Array.isArray(event.rules) ? event.rules : [];
  if (rules.length === 0) root.append(node('p', '없음'));
  else {
    const ruleList = node('ul', null, { 'data-field': 'rules' });
    for (const row of rules) ruleList.append(node('li', rowText(row)));
    root.append(ruleList);
  }

  root.append(node('h5', '확인 불가 상태'));
  const unknowns = EVENT_STATE_NAMES.filter(([key]) => event.state?.[key] === 'unknown' || event.state?.[key] == null);
  if (unknowns.length === 0) root.append(node('p', '없음', { 'data-field': 'unknown-states' }));
  else {
    const uList = node('ul', null, { 'data-field': 'unknown-states' });
    for (const [key, name] of unknowns) uList.append(node('li', `${name}: 확인 불가(${textOf(event.state?.[key], 'unknown')})`, { 'data-state-key': key }));
    root.append(uList);
    root.append(node('p', '확인 불가는 정상이나 안전이라는 뜻이 아닙니다.'));
  }

  root.append(node('h5', '조치 제안'));
  if (data.proposals.length === 0) {
    const supported = Array.isArray(event.supportedActions) ? event.supportedActions : [];
    root.append(node('p', supported.length === 0
      ? '연동 시스템이 지원하는 조치가 없어 제안이 없습니다(정상).'
      : 'AI가 제안한 조치가 없습니다. 필요하면 근거를 보고 담당자와 판단하세요.', { 'data-field': 'no-proposals' }));
  } else {
    const pList = node('ul', null, { 'data-field': 'proposals' });
    for (const p of data.proposals) {
      pList.append(node('li', `${p.action} — ${textOf(p.reason, '(이유 없음)')} (근거 ${p.evidenceIds.join(', ')}) · 사람 확인이 필요하며 실행되지 않았습니다.`, { 'data-proposal-action': p.action, 'data-executed': 'false' }));
    }
    root.append(pList);
  }
  root.append(
    node('p', 'AI는 아무것도 실행하지 않았습니다. 설명·제안만으로 보안 조치가 실행되지는 않습니다.'),
    node('p', `설명 시각: ${formatCheckedAt(checkedAt)}`),
  );
  return root;
}

// 19단계(학생 구현): renderAction — AI 제안·사람 확인·서버 접수(ACK)·실제 효과 확인을 나눠 보여 줍니다.
// - 버튼·POST 요청·확인 티켓은 만들지 않습니다. 조치 준비·집행·재조회·취소는 제공 화면 버튼이 합니다.
// - 접수(pending)·전달 중(executing)은 성공이 아닙니다. succeeded 이면서 observation.effectApplied===true 일 때만
//   「효과 확인」으로 적고, 조건이 맞지 않으면 결과 불명으로 처리합니다.
// - 호출마다 새 DOM 을 만들므로 새 입력이 오면 이전 대상·요청·결과가 남지 않습니다.
const ACTION_STATUS_TEXT = {
  idle: '아직 미실행(idle): 진행 중인 조치가 없습니다.',
  loading: '확인 중(loading): 조치 준비 또는 결과 조회 중입니다. 결과는 아직 확인되지 않았습니다.',
  prepared: '준비됨·미실행(prepared): 대상만 정해졌고 아직 서버에 전달하지 않았습니다.',
  executing: '서버에 전달 중(executing): 결과가 아직 없습니다. 완료 아님.',
  pending: '서버 접수·처리 중(pending): 서버가 요청을 받았다는 것(ACK)일 뿐 효과는 아직 확인되지 않았습니다. 완료 아님.',
  succeeded: '효과 확인(succeeded): 연동 시스템이 실제 효과를 관측했습니다.',
  denied: '거절(denied): 연동 시스템이 이 조치를 거절했습니다. 효과는 적용되지 않았습니다.',
  failed: '실패(failed): 연동 시스템이 조치를 처리하지 못했습니다.',
  unknown: '결과 불명(unknown): 성공으로도 효과 없음으로도 판단하지 마세요.',
  expired: '확인 기한 지남(expired): 이번 준비로는 집행할 수 없습니다.',
  error: '요청 처리 안 됨(error): 요청이 처리되지 않았습니다.',
};

const ACTION_GUIDE = {
  idle: '지금 기록은 연동 시스템이 지원하는 조치가 없어(supportedActions 빈 배열) 「조치 준비」 버튼이 나오지 않는 것이 정상입니다.',
  prepared: '실제 대상과 확인 기한을 읽은 뒤, 집행하려면 제공 화면의 「대상과 조치를 확인했으며 집행합니다」를 사람이 직접 누르세요. 누르기 전에는 아무것도 실행되지 않습니다.',
  executing: '결과가 오면 이 칸이 바뀝니다. 같은 조치를 다시 요청하지 마세요.',
  pending: '처리 결과는 제공 화면의 「연동 시스템 결과만 재조회」로 확인하세요. 재조회는 조치를 다시 집행하지 않습니다.',
  unknown: '제공 화면의 「연동 시스템 결과만 재조회」로 결과만 다시 확인하세요. 같은 조치를 다시 집행하지 마세요.',
  expired: '집행하려면 AI 설명의 제안에서 「조치 준비」를 다시 해 새 대상과 기한을 확인하세요.',
  denied: '다시 집행하지 말고 근거와 연동 시스템 정책을 담당자와 확인하세요.',
  failed: '자동으로 다시 시도하지 않습니다. 결과를 재조회하거나 담당자에게 확인하세요.',
  error: '요청이 처리되지 않았으므로 효과도 없습니다. 원인을 확인한 뒤 필요하면 다시 준비하세요.',
};

function renderActionView(input) {
  const s = isObj(input) ? input : {};
  let status = Object.hasOwn(ACTION_STATUS_TEXT, s.status) ? s.status : 'unknown';
  const event = isObj(s.event) ? s.event : null;
  const eventId = typeof event?.id === 'string' && event.id ? event.id : '';
  const actionId = typeof s.actionId === 'string' && s.actionId ? s.actionId : '';
  const receipt = isObj(s.receipt) ? s.receipt : null;
  const observation = isObj(s.observation) ? s.observation : null;
  const notes = [];

  // 현재 사건·조치와 영수증이 같은 의도인지 대조합니다. 다르면 효과로 인정하지 않습니다.
  let bound = true;
  if (receipt && ((receipt.eventId !== undefined && receipt.eventId !== eventId) || (receipt.actionId !== undefined && receipt.actionId !== actionId))) {
    bound = false;
    notes.push('영수증의 사건·조치가 지금 화면의 사건·조치와 다릅니다. 이 결과를 현재 조치의 결과로 쓰지 않습니다.');
  }
  // 효과 확인 조건: succeeded + observation.effectApplied === true + 관측 시각 + 같은 의도.
  if (status === 'succeeded' && !(bound && observation?.effectApplied === true && typeof observation?.observedAt === 'string' && observation.observedAt)) {
    status = 'unknown';
    notes.push('succeeded 로 왔지만 실제 효과 관측(effectApplied: true·관측 시각)을 확인할 수 없어 결과 불명으로 표시합니다.');
  } else if (!bound && ['pending', 'denied', 'failed'].includes(status)) {
    status = 'unknown';
  }

  const attrs = { 'data-student': 'action', 'data-status': status };
  if (eventId) attrs['data-student-action-event'] = eventId;
  if (bound && typeof receipt?.requestId === 'string' && receipt.requestId) attrs['data-student-action-request'] = receipt.requestId;
  const root = node('div', null, attrs);

  root.append(node('p', ACTION_STATUS_TEXT[status], { 'data-state': status, role: ['error', 'denied', 'failed', 'unknown', 'expired'].includes(status) ? 'alert' : 'status' }));
  for (const text of notes) root.append(node('p', `[주의] ${text}`));
  if (status === 'error' || ((status === 'denied' || status === 'failed' || status === 'expired' || status === 'unknown') && s.error)) {
    root.append(node('p', `원인: [${safeCode(s.error?.code)}] ${safeAiMessage(s.error?.message)}`));
  }
  if ((status === 'denied' || status === 'failed') && typeof s.message === 'string' && s.message) root.append(node('p', `연동 시스템 메시지: ${safeAiMessage(s.message)}`));
  if (status === 'idle' && typeof s.message === 'string' && s.message) root.append(node('p', safeAiMessage(s.message)));

  // 받은 범위의 식별 정보만 글자로 보여 줍니다(없는 값은 만들지 않음).
  const ids = node('ul', null, { 'data-field': 'action-ids' });
  const add = (label, value) => { if (value !== undefined && value !== null && value !== '') ids.append(node('li', `${label}: ${value}`)); };
  add('사건 ID(event.id)', eventId);
  const evidenceIds = Array.isArray(event?.evidence) ? event.evidence.map((row) => row?.id).filter((id) => typeof id === 'string' && id) : [];
  if (evidenceIds.length) add('근거 ID', evidenceIds.join(', '));
  add('조치(actionId)', actionId);
  if (isObj(s.target)) {
    add('실제 대상(target.id)', textOf(s.target.id, ''));
    add('대상 세대(target.generation)', Number.isSafeInteger(s.target.generation) ? s.target.generation : '');
  }
  if (status === 'prepared' || (status === 'expired' && s.confirmationExpiresAt)) add('확인 기한', s.confirmationExpiresAt ? formatCheckedAt(s.confirmationExpiresAt) : '확인 불가');
  if (receipt) {
    add('요청 ID(requestId)', textOf(receipt.requestId, ''));
    add('영수증 ID(receiptId)', textOf(receipt.receiptId, ''));
    add('버전(version)', Number.isSafeInteger(receipt.version) ? receipt.version : '');
  }
  if (status === 'succeeded') {
    add('관측 시각', formatCheckedAt(observation.observedAt));
    add('effectApplied', 'true');
  } else if (observation && typeof observation.effectApplied === 'boolean') {
    add('관측된 effectApplied', String(observation.effectApplied));
  }
  if (ids.childNodes.length) root.append(ids);

  // 중복 집행 방지: 같은 요청을 다시 보낸 경우와 이전 조회 결과를 구분합니다.
  if (receipt?.replayed === true) root.append(node('p', '같은 요청 ID로 이미 접수된 요청의 결과입니다(replayed). 조치를 한 번 더 집행하지 않았습니다.'));
  if (receipt?.superseded === true) root.append(node('p', '이전 조회는 최신 결과를 대신하지 않습니다(superseded). 결과만 다시 재조회하세요.'));

  if (ACTION_GUIDE[status]) root.append(node('p', ACTION_GUIDE[status]));
  root.append(node('p', 'AI 제안은 실행이 아닙니다. 사람 확인 → 서버 전달 → 연동 시스템 결과 재조회 순서로만 처리되며, 「조치 화면 취소」는 이미 서버에 전달된 조치 효과를 되돌리지 않습니다.'));
  return root;
}

// 20단계(학생 구현): renderVulnerabilities — package-lock.json·설치된 node_modules 의 정확한 버전과 OSV 조회 결과를 보여 줍니다.
// - 호출마다 새 DOM 을 만듭니다. loading·error 일 때는 표를 그리지 않아 이전 표가 현재 결과처럼 남지 않습니다.
//   (늦은 응답·취소는 제공 코드가 세대 번호로 버리고, 학생 함수는 받은 현재 입력만 그립니다.)
// - 미조회·조회 실패·확인 불가는 「취약점 없음」이 아닙니다. none_found 도 조회 범위의 알려진 항목이 없다는 뜻일 뿐 안전 보장이 아닙니다.
// - 버전은 받은 정확한 설치 버전만 씁니다. ^1.2.0 같은 범위는 설치 버전으로 표시하지 않습니다.
const SCAN_STATUS_TEXT = {
  complete: '모두 조회(complete): 허용된 공개 패키지를 모두 OSV 에 조회했습니다.',
  partial: '일부 조회 실패(partial): 일부 패키지는 조회를 확인하지 못했습니다. 이미 받은 취약점 ID 는 그대로 보여 줍니다.',
  not_checked: '아직 조회 안 함(not_checked): 승인된 공개 조회 대상 패키지가 없어 OSV 에 조회하지 않았습니다. 「취약점 없음」이 아닙니다.',
  not_configured: '조회 준비 미완료(not_configured): 조회 대상 프로젝트 설정이 필요합니다(담당자 준비). 조회하지 않았으며 「취약점 없음」이 아닙니다.',
  unverifiable: 'lock 파일 확인 불가(unverifiable): package-lock.json 을 확인할 수 없어 조회하지 않았습니다. 「취약점 없음」이 아닙니다.',
};

const PACKAGE_STATUS_TEXT = {
  known_vulnerabilities: '알려진 항목 있음(known_vulnerabilities)',
  none_found: '알려진 항목 없음(none_found): 이번 조회 범위의 OSV 에 알려진 항목이 없다는 뜻이며 안전 보장은 아닙니다',
  unverifiable: '조회 확인 불가(unverifiable): 「취약점 없음」이 아닙니다',
};

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function renderVulnerabilitiesView(input) {
  const status = input?.status;
  const root = node('div', null, { 'data-student': 'vulnerabilities', 'data-status': typeof status === 'string' ? status : 'idle' });

  if (status === 'loading') {
    root.append(node('p', '조회 중: 설치 패키지와 OSV 정보를 확인하는 중입니다. 이전 결과는 현재 결과가 아니므로 표시하지 않습니다.', { 'data-state': 'loading', role: 'status' }));
    return root;
  }
  if (status === 'error') {
    const code = safeCode(input?.error?.code);
    root.append(
      node('p', `조회 실패: [${code}] ${safeAiMessage(input?.error?.message)}`, { 'data-state': 'error', role: 'alert' }),
      node('p', '조회 실패는 「취약점 없음」이 아닙니다. 이전 표는 현재 결과가 아니므로 표시하지 않습니다. 다시 확인하려면 보호 현황의 「설치 패키지 조회」를 직접 누르세요(자동으로 다시 요청하지 않음).'),
    );
    return root;
  }
  if (status !== 'ok') {
    root.append(node('p', '조회 전: 아직 설치 패키지를 조회하지 않았습니다. 보호 현황의 「설치 패키지 조회」를 누르세요.', { 'data-state': 'idle' }));
    return root;
  }

  const data = isObj(input?.data) ? input.data : {};
  const note = modeNote(input);
  if (note) root.append(note);
  const scanStatus = Object.hasOwn(SCAN_STATUS_TEXT, data.status) ? data.status : null;
  root.append(node('p', scanStatus ? SCAN_STATUS_TEXT[scanStatus] : `전체 조회 상태 확인 불가(${textOf(data.status, '값 없음')}): 「취약점 없음」이 아닙니다.`, { 'data-scan-status': scanStatus ?? 'unknown', role: scanStatus === 'complete' ? 'status' : 'alert' }));

  // 전체 결과: package-lock.json 과 설치된 node_modules 메타데이터를 대조한 값. 전달된 값만 표시합니다.
  const summary = node('ul', null, { 'data-field': 'scan-summary' });
  if (typeof data.code === 'string' && data.code) summary.append(node('li', `코드: ${safeCode(data.code)}`));
  if (Number.isSafeInteger(data.lockfileVersion)) summary.append(node('li', `lockfileVersion: ${data.lockfileVersion}`));
  if (typeof data.lockfileHash === 'string' && data.lockfileHash) summary.append(node('li', `lockfileHash: ${data.lockfileHash}`));
  if (isObj(data.excluded) && Number.isSafeInteger(data.excluded.count)) summary.append(node('li', `조회 제외 패키지(허용 목록 밖·비공개 등, 외부로 보내지 않음): ${data.excluded.count}개`));
  if (data.checkedAt !== undefined) summary.append(node('li', `조회 시각: ${formatCheckedAt(data.checkedAt)}`));
  if (summary.childNodes.length) root.append(summary);
  root.append(node('p', '이 결과는 package-lock.json 과 설치된 node_modules 의 메타데이터를 대조한 값입니다. 패키지를 바꾼 뒤 다시 조회하면 새 lockfileHash 로 바뀝니다.'));

  const packages = Array.isArray(data.packages) ? data.packages : [];
  if (packages.length === 0) {
    root.append(node('p', scanStatus === 'complete'
      ? '조회 대상 패키지 행이 없습니다.'
      : '표시할 패키지 행이 없습니다. 조회하지 않았거나 확인할 수 없는 상태이며 「취약점 없음」이 아닙니다.'));
  } else {
    const list = node('ul', null, { 'data-field': 'packages' });
    for (const pkg of packages) {
      const name = textOf(pkg?.name, '(이름 없음)');
      const exact = typeof pkg?.version === 'string' && EXACT_VERSION.test(pkg.version) ? pkg.version : null;
      const attrs = { 'data-student-package-name': name };
      if (exact) attrs['data-student-package-version'] = exact;
      const row = node('li', null, attrs);
      const vulns = Array.isArray(pkg?.vulnerabilities) ? pkg.vulnerabilities : [];
      let statusText = Object.hasOwn(PACKAGE_STATUS_TEXT, pkg?.status) ? PACKAGE_STATUS_TEXT[pkg.status] : `조회 확인 불가(${textOf(pkg?.status, '값 없음')})`;
      if (pkg?.status === 'unverifiable' && vulns.length > 0) statusText = '일부 확인·전체 조회 확인 불가(unverifiable): 받은 취약점 ID 는 아래에 그대로 둡니다';
      row.append(
        node('p', `${name} ${exact ?? '(정확한 설치 버전 확인 불가 — 범위 값은 설치 버전으로 쓰지 않음)'}`),
        node('p', `상태: ${statusText}`),
        node('p', `출처(source): ${textOf(pkg?.source, '확인 불가')}`),
        node('p', `확인 시각: ${formatCheckedAt(pkg?.checkedAt)}`),
      );
      if (vulns.length > 0) {
        const vList = node('ul', null, { 'data-field': 'vulnerabilities' });
        for (const v of vulns) vList.append(node('li', `${textOf(v?.id, '(ID 없음)')} — 수정 시각(modified): ${formatCheckedAt(v?.modified)}`, { 'data-osv-id': textOf(v?.id, '') }));
        row.append(vList);
      }
      list.append(row);
    }
    root.append(list);
  }
  root.append(node('p', 'OSV 는 알려진 취약점 데이터베이스입니다. 조회 결과가 없다는 사실만으로 해당 패키지나 앱 전체가 안전하다고 보장할 수 없습니다.'));
  return root;
}

export function createStudentView() {
  const renderEventsView = createEventsView();
  const renderStatusView = createStatusView();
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
    renderEvents(input) {
      return renderEventsView(input);
    },
    renderStatus(input) {
      return renderStatusView(input);
    },
    renderVulnerabilities(input) {
      return renderVulnerabilitiesView(input);
    },
    renderAiConnection(input) {
      return renderAiConnectionView(input);
    },
    renderExplanation(input) {
      return renderExplanationView(input);
    },
    renderAction(input) {
      return renderActionView(input);
    },
  };
}
