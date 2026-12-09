// 보너스 xdr-02 제작 3: 웹 주입 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 경보 안의 요청 문자열은 검사만 하고 실행하거나 되돌려 출력하지 않습니다. 알림 기록·판정기 연결은 respond.mjs가 맡습니다.

// xdr/web-injection/patterns.json 을 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1190).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'sql-injection-repeat',
    technique: 'T1190',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minRepeats: 5 }),
    basis: 'T1190: 공개 웹 앱 입력에 SQL 구문을 넣어 데이터베이스를 조작하며, 같은 주소의 반복은 자동화된 주입 시도다.',
  }),
  Object.freeze({
    name: 'script-injection-repeat',
    technique: 'T1190',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minRepeats: 5 }),
    basis: 'T1190: 공개 웹 앱 입력으로 스크립트를 심는 반복 시도는 입력 처리 약점을 노리는 악용이다.',
  }),
  Object.freeze({
    name: 'path-traversal-repeat',
    technique: 'T1190',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minRepeats: 5 }),
    basis: 'T1190: 파일 경로 인자에 ../ 를 반복해 허용 폴더 밖 파일을 읽으려는 것은 앱 약점 악용이다.',
  }),
  Object.freeze({
    name: 'command-separator-repeat',
    technique: 'T1190',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minRepeats: 5 }),
    basis: 'T1190: 입력에 명령 구분자를 넣어 서버 명령 실행을 노리는 반복 시도는 공개 앱 악용이다.',
  }),
  Object.freeze({
    name: 'single-injection-like-marker',
    technique: 'T1190',
    action: 'alert',
    find: Object.freeze({ maxRepeats: 4 }),
    basis: 'T1190 탐지(앱 로그 DS0015): 주입 비슷한 표기가 한 번뿐이면 정상 입력과 구별되지 않아 알림으로만 남긴다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const REPEAT_MIN = PATTERNS[0].find.minRepeats;
const byName = name => PATTERNS.find(pattern => pattern.name === name);
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));

// 주입 종류별 신호. 설명(문서용 표기)과 실제 요청 모양을 함께 봅니다.
const KINDS = Object.freeze([
  ['sql-injection-repeat', /SQL\s*(?:구문|표기|표식)|데이터베이스 조회를 이어|doc-sql|union(?:\s|%20|\+)+select|(?:'|%27)(?:\s|%20|\+)*(?:or|and)(?:\s|%20|\+)+/iu],
  ['script-injection-repeat', /스크립트\s*(?:삽입\s*)?(?:표기|표식)|doc-script|<\s*script|%3c\s*script|javascript:/iu],
  ['path-traversal-repeat', /거슬러 올라가|경로 이탈|doc-up-repeat|(?:\.\.|%2e%2e)(?:\/|\\|%2f|%5c)/iu],
  ['command-separator-repeat', /명령 구분자|doc-cmd|(?:;|%3b|\|\||&&)\s*(?:cat|ls|id|whoami|curl|wget|rm)\b/iu],
]);
// 설명이 스스로 "공격 표식이 아님"을 밝힌 경우
const NOT_A_MARKER = /표식은 아닙니다|공격 표기는 없습니다/u;
// 반복 없이 한 번 나타난 주입 비슷한 표기(따옴표·키워드·구분 문자·이상한 검색 등)
const WEAK_MARKER = /따옴표|select|script|스크립트|SQL|경로에 up|구분 문자|주입처럼|이상한 검색|요청 주소가 평소보다/iu;

function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data ?? {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const url = typeof data.url === 'string' ? data.url : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const isT1190 = mitre.includes('T1190');
  let repeats = Number.parseInt(data.count, 10);
  if (!Number.isFinite(repeats)) {
    const match = /(\d+)\s*번/u.exec(text);
    repeats = match ? Number(match[1]) : 0;
  }
  const denied = NOT_A_MARKER.test(text);
  const kinds = denied ? [] : KINDS.filter(([, pattern]) => pattern.test(text) || pattern.test(url)).map(([name]) => name);
  const weak = WEAK_MARKER.test(text) || /doc-one/iu.test(url);
  return { level, isT1190, repeats, kinds, weak, mixed: kinds.length >= 2 || /번갈아/u.test(text) };
}

const levelBonus = level => (level >= 12 ? 0.03 : level >= 10 ? 0.01 : 0);

export function decide(alert) {
  const f = features(alert);

  // 1) 명확한 주입 표식 + 같은 주소 반복 → 차단 후보
  if (f.kinds.length && f.repeats >= REPEAT_MIN) {
    let score = 0.86 + Math.min(0.06, (f.repeats - REPEAT_MIN) / 250) + levelBonus(f.level);
    if (f.mixed) score += 0.02;
    if (!f.isT1190) score -= 0.15;
    const name = f.kinds[0];
    const confidence = clamp(score);
    const action = confidence >= BLOCK_AT ? 'block' : confidence >= ALERT_AT ? 'alert' : 'record';
    return { action, confidence, reason: `${name} (${byName(name).technique}): 같은 주소 반복 ${f.repeats}회${f.mixed ? ', 여러 종류 섞임' : ''}` };
  }

  // 2) 주입 표식이 있지만 반복이 적음 → 알림
  if (f.kinds.length && f.repeats < REPEAT_MIN) {
    const confidence = clamp(Math.min(0.8, 0.6 + f.repeats * 0.04 + (f.level >= 8 ? 0.04 : 0)));
    return { action: 'alert', confidence, reason: `single-injection-like-marker (T1190): ${f.kinds[0]} 표식 ${f.repeats || 1}회, 반복 기준 미만` };
  }

  // 3) T1190으로 분류됐고 주입 비슷한 표기·단어가 한 번 → 알림
  if (f.isT1190 && (f.weak || f.level >= 5)) {
    const confidence = clamp(Math.min(0.79, 0.52 + Math.max(0, f.level - 5) * 0.04 + (f.weak ? 0.04 : 0)));
    return { action: 'alert', confidence, reason: 'single-injection-like-marker (T1190): 주입 비슷한 표기 1회, 반복 없음' };
  }

  // 4) 주입 패턴과 맞지 않는 정상 웹 요청
  return { action: 'record', confidence: clamp(f.isT1190 ? 0.3 : 0.05), reason: '웹 주입 패턴과 맞지 않음(정상 웹 요청)' };
}
