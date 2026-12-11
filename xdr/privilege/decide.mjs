// 보너스 xdr-05 제작 3: 권한 가로채기(관리자 그룹 추가·관리자 권한 사용) 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 알림 기록·판정기 연결(그 계정 세션 회수)은 respond.mjs가 맡습니다.

// xdr/privilege/patterns.json 을 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1078, T1068, T1098.007).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'admin-group-add-unusual', technique: 'T1078', action: 'block',
    find: Object.freeze({ signals: 'admin-group-add + (new-source | off-hours | admin-command | repeat)' }),
    basis: 'T1078·T1098.007: 평범한 계정을 관리자 그룹에 넣어 정상 계정처럼 높은 권한을 쓴다.',
  }),
  Object.freeze({
    name: 'new-admin-command', technique: 'T1068', action: 'block',
    find: Object.freeze({ signals: 'admin-command + (just-elevated | new-source | off-hours)' }),
    basis: 'T1068: 권한 상승 뒤 처음 보는 관리자 명령을 낯선 곳·시각에 바로 실행한다.',
  }),
  Object.freeze({
    name: 'session-elevated-or-impersonated', technique: 'T1068', action: 'block',
    find: Object.freeze({ signals: '(session-elevated | impersonation) + (new-source | admin-command)' }),
    basis: 'T1068·T1078: 세션이 갑자기 관리자로 바뀌거나 남의 권한으로 명령을 실행한다.',
  }),
  Object.freeze({
    name: 'privilege-change-unconfirmed', technique: 'T1068/T1078', action: 'alert',
    find: Object.freeze({ signals: 'single or cancelled/failed/non-admin trace' }),
    basis: 'T1078·T1068 탐지(DS0002, DS0017): 흔적이 하나뿐이면 막지 않고 알림으로만 남긴다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));
const byName = name => PATTERNS.find(pattern => pattern.name === name);

const ADMIN_GROUP = /^(?:administrators|admins?|domain admins|enterprise admins|wheel|sudo|sudoers|root)$/iu;
const ADMIN_ADD_TEXT = /관리자 그룹에 (?:추가|들어)|관리자로 (?:다시 )?들어|관리자 그룹 추가|added to (?:the )?administrators/iu;
const NOT_ADMIN_GROUP = /관리자 그룹은 아닙니다|관리자 그룹이 아닙니다/u;
const JUST_ELEVATED = /방금 관리자가 된/u;
const ADMIN_COMMAND = /관리자 명령(?:을|이)?(?: 한 번)? 실행|권한 명령을 실행|명령 실행/u;
const COMMAND_FAILED = /실패/u;
const OFF_HOURS = /(?:수업|업무) 시간 밖|업무처럼 보이지 않는 시각|새벽|off-hours/iu;
const NEW_SOURCE = /처음 보는 주소|처음 봅니다|원격 주소|낯선 주소/u;
const IMPERSONATION = /다른 계정의 권한/u;
const SESSION_ELEVATED = /관리자 권한으로 바뀌/u;
const MANY_ACCOUNTS = /계정\s*(\d+)\s*개/u;
const READDED = /빠진 계정이 .*다시 관리자/u;
// 스스로 상승·변경이 없었다고 밝히는 설명
const NEGATED = /취소됐|변경은 없|명령은 없|설명만 바뀌|읽기만|조회한 뒤/u;
const USUAL_SOURCE = /평소 주소/u;

function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data && typeof alert.data === 'object' ? alert.data : {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const group = typeof data.group === 'string' ? data.group.trim() : '';
  let count = Number.parseInt(data.count, 10);
  if (!Number.isFinite(count)) count = 1;
  const many = MANY_ACCOUNTS.exec(text);
  const notAdmin = NOT_ADMIN_GROUP.test(text);
  const adminAdd = !notAdmin && (ADMIN_GROUP.test(group) || ADMIN_ADD_TEXT.test(text));
  const justElevated = JUST_ELEVATED.test(text);
  const adminCommand = ADMIN_COMMAND.test(text) && !COMMAND_FAILED.test(text);
  const offHours = OFF_HOURS.test(text);
  const newSource = NEW_SOURCE.test(text) && !USUAL_SOURCE.test(text);
  const impersonation = IMPERSONATION.test(text);
  const sessionElevated = SESSION_ELEVATED.test(text);
  const repeat = adminAdd && (count >= 2 || (many ? Number(many[1]) >= 2 : false) || READDED.test(text));
  const negated = NEGATED.test(text);
  const privilegeTopic = mitre.some(id => id.startsWith('T1068') || id.startsWith('T1078') || id.startsWith('T1098'))
    || adminAdd || adminCommand || sessionElevated || impersonation || /권한|그룹/u.test(text);
  const strong = [adminAdd || justElevated, adminCommand, offHours, newSource, impersonation, sessionElevated, repeat].filter(Boolean).length;
  return { level, mitre, adminAdd, justElevated, adminCommand, offHours, newSource, impersonation, sessionElevated, repeat, negated, privilegeTopic, strong };
}

function blockPattern(f) {
  if (f.sessionElevated || f.impersonation) return 'session-elevated-or-impersonated';
  if (f.adminAdd) return 'admin-group-add-unusual';
  return 'new-admin-command';
}

export function decide(alert) {
  const f = features(alert);
  const signals = [f.adminAdd && '관리자 그룹 추가', f.justElevated && '방금 관리자가 된 계정', f.adminCommand && '관리자 명령 실행',
    f.offHours && '시간 밖', f.newSource && '처음 보는 주소', f.impersonation && '다른 계정 권한 사용',
    f.sessionElevated && '세션 관리자 전환', f.repeat && '반복·여러 계정'].filter(Boolean);

  // 1) 권한 상승 흔적 2개 이상, 스스로 부정하는 설명 없음 → 그 계정 세션 회수 후보
  if (f.privilegeTopic && !f.negated && f.strong >= 2) {
    const pattern = byName(blockPattern(f));
    let confidence = BLOCK_AT + 0.03 * (f.strong - 2);
    if (f.level >= 11) confidence += 0.04;
    else if (f.level >= 10) confidence += 0.02;
    return { action: 'block', confidence: clamp(Math.max(confidence, BLOCK_AT)),
      reason: `${pattern.name} (${pattern.technique}): ${signals.join(' + ')}, 수준 ${f.level}` };
  }

  // 2) 권한 관련 변경이지만 흔적이 하나뿐·취소·실패·관리자 아닌 그룹 → 알림
  if (f.privilegeTopic && f.mitre.length && (f.level >= 4 || f.strong >= 1)) {
    const pattern = byName('privilege-change-unconfirmed');
    let confidence = 0.55 + 0.05 * Math.min(f.strong, 2);
    if (f.level >= 7) confidence += 0.05;
    return { action: 'alert', confidence: clamp(Math.min(Math.max(confidence, ALERT_AT), BLOCK_AT - 0.01)),
      reason: `${pattern.name} (${pattern.technique}): ${signals.length ? signals.join(' + ') : '권한 변경 흔적 미확인'}${f.negated ? ', 설명상 상승·변경 없음' : ''}, 수준 ${f.level}` };
  }

  // 3) 평소 로그인·조회 → 기록만
  return { action: 'record', confidence: clamp(f.privilegeTopic ? 0.2 : 0.1),
    reason: `privilege 패턴과 맞지 않음(권한 상승 흔적 없음), 수준 ${f.level}` };
}
