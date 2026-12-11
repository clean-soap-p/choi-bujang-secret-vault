// 보너스 xdr-04 제작 3: 몰래 심어진 프로그램(지속 기법) 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 알림 기록·판정기 연결(그 PC 주소 격리)은 respond.mjs가 맡습니다.

// xdr/persistence/patterns.json 을 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1543, T1053).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'unsigned-new-service', technique: 'T1543', action: 'block',
    find: Object.freeze({ mechanism: 'service', signals: 'unsigned + (temp-path | unfamiliar | repeat>=3)' }),
    basis: 'T1543.003: Windows 서비스를 새로 만들거나 실행 파일을 바꿔 재부팅 뒤에도 악성 프로그램이 다시 돌게 한다.',
  }),
  Object.freeze({
    name: 'unfamiliar-scheduled-task', technique: 'T1053', action: 'block',
    find: Object.freeze({ mechanism: 'task', signals: '(unfamiliar | random-name | off-hours) + temp-path' }),
    basis: 'T1053.005: 예약 작업으로 정해진 시각·로그인 때 악성 프로그램을 다시 실행한다.',
  }),
  Object.freeze({
    name: 'startup-folder-unknown-program', technique: 'T1543', action: 'block',
    find: Object.freeze({ mechanism: 'startup', signals: 'unfamiliar program | startup+task same temp file' }),
    basis: 'T1547.001 계열과 T1543·T1053: 평소 목록에 없는 프로그램을 로그인 때마다 다시 돌게 심는다.',
  }),
  Object.freeze({
    name: 'persistence-change-unconfirmed', technique: 'T1543/T1053', action: 'alert',
    find: Object.freeze({ mechanism: 'any', signals: 'single or unconfirmed trace' }),
    basis: 'T1543·T1053 탐지(DS0019, DS0003): 흔적이 하나뿐이면 막지 않고 알림으로만 남긴다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));
const byName = name => PATTERNS.find(pattern => pattern.name === name);

const SERVICE = /서비스|service/iu;
const TASK = /예약 작업|scheduled task|schtasks|cron/iu;
const STARTUP = /시작 (?:폴더|프로그램|항목)|startup|\\run\\|\\runonce\\/iu;
const TEMP_PATH = /\\appdata\\local\\temp\\|\\windows\\temp\\|\\temp\\|\/tmp\//iu;
const STARTUP_PATH = /\\start menu\\programs\\startup\\/iu;
// 서명 없음이 "확인된" 경우만(확인되지 않음·모름은 제외)
const UNSIGNED = /서명(?:이|은|는)?\s*없|서명 없는|unsigned/iu;
const UNSIGNED_UNKNOWN = /서명(?:은|이)?\s*(?:확인되지 않|아직 모릅|모릅)/u;
const UNFAMILIAR = /평소 목록에 없|처음 보는|임의 문자열|수업 시간 밖|다시 켜도 남/u;
const RANDOM_NAME = /\\[a-z0-9]{6,8}\.exe$/iu;
// 지속 흔적을 스스로 부정하는 설명
const NEGATED = /등록은 없습니다|실행된 기록은 없|설명만 (?:한 번 )?바뀌|실행 파일은 그대로|같은 파일로 다시 시작/u;
// 평소 그대로인 정상 활동 설명
const ROUTINE = /서명된 채로|읽기만|평소 (?:시각|저장소)|그대로입니다|기존 (?:예약 작업|수업 도구 서비스)|업데이트가 .*끝났|로그인했|로그아웃|화면이 열렸/u;

function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data && typeof alert.data === 'object' ? alert.data : {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const path = typeof data.path === 'string' ? data.path : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  let repeats = Number.parseInt(data.count, 10);
  if (!Number.isFinite(repeats)) {
    const match = /(\d+)\s*건/u.exec(text);
    repeats = match ? Number(match[1]) : 1;
  }
  const service = mitre.some(id => id.startsWith('T1543')) || SERVICE.test(text);
  const task = mitre.some(id => id.startsWith('T1053')) || TASK.test(text);
  const startup = STARTUP.test(text) || STARTUP_PATH.test(path);
  const tempPath = TEMP_PATH.test(path);
  const unsigned = UNSIGNED.test(text) && !UNSIGNED_UNKNOWN.test(text);
  const unfamiliar = UNFAMILIAR.test(text) || RANDOM_NAME.test(path);
  const sharedTemp = (mitre.some(id => id.startsWith('T1543')) && mitre.some(id => id.startsWith('T1053')) || (startup && task)) && (tempPath || /같은 임시 파일/u.test(text));
  const negated = NEGATED.test(text);
  const routine = ROUTINE.test(text);
  const strong = [unsigned, tempPath || STARTUP_PATH.test(path), unfamiliar, repeats >= 3, sharedTemp].filter(Boolean).length;
  const startupPath = STARTUP_PATH.test(path);
  const serviceText = SERVICE.test(text);
  return { level, mitre, service, serviceText, task, startup, startupPath, tempPath, unsigned, unfamiliar, sharedTemp, negated, routine, repeats, strong };
}

function blockPattern(f) {
  if (f.sharedTemp || (f.startup && !f.serviceText)) return 'startup-folder-unknown-program';
  if (f.task && !f.service) return 'unfamiliar-scheduled-task';
  return 'unsigned-new-service';
}

export function decide(alert) {
  const f = features(alert);
  const mechanism = f.service || f.task || f.startup;
  const signals = [f.unsigned && '서명 없음', f.tempPath && '임시 폴더 실행 파일', f.startupPath && '시작 폴더 실행 파일', f.unfamiliar && '평소 목록에 없음',
    f.repeats >= 3 && `${f.repeats}건 반복`, f.sharedTemp && '여러 지속 방법이 같은 임시 파일'].filter(Boolean);

  // 1) 지속 장치 + 뚜렷한 흔적 2개 이상, 스스로 부정하는 설명 없음 → 그 PC 격리 후보
  if (mechanism && !f.negated && !f.routine && f.strong >= 2) {
    const pattern = byName(blockPattern(f));
    let confidence = BLOCK_AT + 0.03 * (f.strong - 2);
    if (f.level >= 11) confidence += 0.04;
    else if (f.level >= 10) confidence += 0.02;
    return { action: 'block', confidence: clamp(Math.max(confidence, BLOCK_AT)),
      reason: `${pattern.name} (${pattern.technique}): ${signals.join(' + ')}, 수준 ${f.level}` };
  }

  // 2) 지속 장치 변경이지만 흔적이 하나뿐·미확인·부정됨 → 알림
  if (mechanism && !(f.routine && f.level <= 3) && (f.level >= 4 || f.strong >= 1)) {
    const pattern = byName('persistence-change-unconfirmed');
    let confidence = 0.55 + 0.05 * Math.min(f.strong, 2);
    if (f.level >= 7) confidence += 0.05;
    return { action: 'alert', confidence: clamp(Math.min(Math.max(confidence, ALERT_AT), BLOCK_AT - 0.01)),
      reason: `${pattern.name} (${pattern.technique}): ${signals.length ? signals.join(' + ') : '지속 흔적 미확인'}${f.negated ? ', 설명상 지속 동작 없음' : ''}, 수준 ${f.level}` };
  }

  // 3) 평소 그대로인 활동 → 기록만
  return { action: 'record', confidence: clamp(mechanism ? 0.2 : 0.1),
    reason: `persistence 패턴과 맞지 않음(${mechanism ? '평소 목록의 정상 지속 항목' : '지속 장치 변경 없음'}), 수준 ${f.level}` };
}
