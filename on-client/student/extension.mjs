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
// - 새 자료가 오면(다시 불러오기·불러오는 중·오류 포함) 이전 목록과 상세 선택을 모두 지우고 다시 그립니다.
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
    const actions = Array.isArray(event.supportedActions) ? event.supportedActions : [];
    detail.append(node('p', actions.length === 0
      ? '지원되는 조치가 없습니다. 조치 버튼은 만들지 않았습니다.'
      : `서버가 알려 준 조치 ${actions.length}개가 있습니다. 조치 실행은 이 화면에서 하지 않습니다.`, { 'data-field': 'supportedActions' }));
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
    const root = node('div', null, { 'data-student': 'events', 'data-status': typeof status === 'string' ? status : 'unknown' });
    const note = modeNote({ mode });
    if (note) root.append(note);
    root.append(node('p', '본인의 최근 기록(최대 40건)과 서버에 이미 저장된 XDR 경보입니다. 모든 직원의 전체 이력이나 실시간 위협 탐지가 아닙니다.'));
    if (status !== 'ok') {
      // 새 자료가 오기 전(불러오는 중·실패)에는 이전 목록과 상세 선택을 남기지 않습니다.
      selectedId = null;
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
    if (selectedId && !events.some((event) => event.id === selectedId)) selectedId = null;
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
    if (selectedId) renderDetail(detailSlot, events.find((event) => event.id === selectedId));
    return root;
  };
}

export function createStudentView() {
  const renderEventsView = createEventsView();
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
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
