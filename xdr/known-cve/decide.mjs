// 보너스 xdr-03 제작 3: 알려진 취약점(CVE-2021-44228) 악용 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 경보 안의 조회 구문은 문자열로 검사만 하고 해석·실행하거나 되돌려 출력하지 않습니다. 알림 기록·판정기 연결은 respond.mjs가 맡습니다.

// xdr/known-cve/patterns.json 을 옮겨 적은 상수입니다(근거: CVE-2021-44228, MITRE ATT&CK T1190).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'log4shell-header-lookup', technique: 'T1190', cve: 'CVE-2021-44228', action: 'block',
    find: Object.freeze({ field: 'header', marker: 'complete-remote-lookup' }),
    basis: 'CVE-2021-44228: Log4j2 가 로그에 남긴 머리글 안의 JNDI 조회 구문을 해석해 원격 코드를 불러오며, 공개 웹 앱을 통한 이 요청은 T1190 악용 형태다.',
  }),
  Object.freeze({
    name: 'log4shell-argument-lookup', technique: 'T1190', cve: 'CVE-2021-44228', action: 'block',
    find: Object.freeze({ field: 'argument', marker: 'complete-remote-lookup' }),
    basis: 'CVE-2021-44228: 주소 인자 값도 로그에 그대로 남아 같은 JNDI 조회가 실행되므로, 인자 속 완전한 조회 구문은 T1190 악용 형태다.',
  }),
  Object.freeze({
    name: 'known-vuln-scanner-trace', technique: 'T1190', cve: 'CVE-2021-44228', action: 'alert',
    find: Object.freeze({ field: 'any', marker: 'scanner-name' }),
    basis: 'T1190 정찰 단계: 알려진 취약점 점검 도구 흔적은 혼자서는 정상 점검과 구별되지 않아 알림으로 남긴다.',
  }),
  Object.freeze({
    name: 'cve-mention-without-lookup', technique: 'T1190', cve: 'CVE-2021-44228', action: 'alert',
    find: Object.freeze({ field: 'any', marker: 'similar-text-only' }),
    basis: 'T1190 탐지(앱 로그 DS0015): 공격 구문 없이 취약점 이름이나 비슷한 글자만 있으면 막지 않고 알림으로만 남긴다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));
const byName = name => PATTERNS.find(pattern => pattern.name === name);

// 머리글로 보는 칸과 주소(인자)로 보는 칸
const HEADER_FIELDS = Object.freeze(['useragent', 'user_agent', 'referer', 'referrer', 'x_forwarded_for', 'x-forwarded-for', 'x_api_version', 'header', 'headers', 'cookie']);
const ARGUMENT_FIELDS = Object.freeze(['url', 'uri', 'query', 'path', 'request', 'args', 'body']);
// 완전한 원격 조회 구문: ${ jndi : <원격 프로토콜> :// (난독화를 푼 뒤 검사)
const COMPLETE_LOOKUP = /\$\{\s*jndi\s*:\s*(?:ldaps?|rmi|dns|iiop|corba|nds|nis|https?)\s*:\s*\/\//u;
const SCANNER = /\b(?:nuclei|log4j-?scan(?:ner)?|log4shell-?scan|jndi-?exploit|interactsh|burp\s*collaborator)\b|취약점 점검 (?:흔적|도구)/iu;
const SIMILAR = /cve-?\d{4}-\d{4,}|jndi|\$\{|중괄호|조회 (?:구문|형태)|lookup|log4j|log-library|라이브러리/iu;
// 설명이 스스로 "구문이 없다/완전하지 않다"고 밝힌 경우
const DESCRIPTION_DENIES = /(?:구문|표기)(?:은|는)?\s*없습니다|완전한 구문은 아닙니다|글자만 있습니다|악용 구문은 없습니다|잘린 글자/u;
const DESCRIPTION_SAYS_LOOKUP = /원격 조회 구문이 있|CVE-2021-44228 (?:형태|표기)/u;

// 난독화 풀기: URL 인코딩, ${lower:x}·${upper:x}·${::-x}·${env:NAME:-x} 같은 한 글자 치환, 대소문자
function normalize(raw) {
  let text = String(raw);
  for (let i = 0; i < 3; i += 1) {
    try { const decoded = decodeURIComponent(text); if (decoded === text) break; text = decoded; } catch { break; }
  }
  text = text.toLowerCase();
  for (let i = 0; i < 6; i += 1) {
    const next = text.replace(/\$\{(?:lower|upper|::|[a-z]*:[^:{}]*:)?-?:?([^${}]{0,3})\}/gu, (match, inner) => inner)
      .replace(/\$\{(?:lower|upper):([^${}]{0,3})\}/gu, '$1');
    if (next === text) break;
    text = next;
  }
  return text;
}

function strings(value, depth = 0) {
  if (typeof value === 'string') return [value];
  if (depth > 3 || !value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(item => strings(item, depth + 1));
}

function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data && typeof alert.data === 'object' ? alert.data : {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const lower = Object.fromEntries(Object.entries(data).map(([key, value]) => [key.toLowerCase(), value]));
  const fieldText = names => names.flatMap(name => strings(lower[name])).map(normalize);
  const headerTexts = fieldText(HEADER_FIELDS);
  const argumentTexts = fieldText(ARGUMENT_FIELDS);
  const otherTexts = Object.keys(lower).filter(key => !HEADER_FIELDS.includes(key) && !ARGUMENT_FIELDS.includes(key)
    && !['srcip', 'srcuser', 'dstip', 'count'].includes(key)).flatMap(key => strings(lower[key])).map(normalize);
  const inHeader = headerTexts.some(item => COMPLETE_LOOKUP.test(item)) || otherTexts.some(item => COMPLETE_LOOKUP.test(item));
  const inArgument = argumentTexts.some(item => COMPLETE_LOOKUP.test(item));
  const allTexts = [...headerTexts, ...argumentTexts, ...otherTexts];
  let repeats = Number.parseInt(lower.count, 10);
  if (!Number.isFinite(repeats)) {
    const match = /(\d+)\s*번/u.exec(text);
    repeats = match ? Number(match[1]) : 1;
  }
  const denies = DESCRIPTION_DENIES.test(text);
  return {
    level, repeats, inHeader, inArgument,
    isT1190: mitre.includes('T1190'),
    describedLookup: !denies && DESCRIPTION_SAYS_LOOKUP.test(text),
    scanner: SCANNER.test(text) || allTexts.some(item => SCANNER.test(item)),
    similar: SIMILAR.test(text) || allTexts.some(item => SIMILAR.test(item)),
  };
}

export function decide(alert) {
  const f = features(alert);
  const extras = [f.repeats > 1 ? `${f.repeats}회` : '', `수준 ${f.level}`].filter(Boolean).join(', ');

  // 1) 완전한 원격 조회 구문이 실제 요청 칸(머리글·인자)에 있으면 형태가 뚜렷한 악용 → 차단
  if (f.inHeader || f.inArgument) {
    const pattern = byName(f.inHeader ? 'log4shell-header-lookup' : 'log4shell-argument-lookup');
    let confidence = 0.88;
    if (f.inHeader && f.inArgument) confidence += 0.03;
    if (f.isT1190) confidence += 0.03;
    if (f.level >= 10) confidence += 0.02;
    if (f.repeats >= 2) confidence += 0.02;
    if (f.scanner) confidence += 0.02;
    const where = f.inHeader && f.inArgument ? '머리글·인자' : f.inHeader ? '머리글' : '인자';
    return { action: 'block', confidence: clamp(Math.max(confidence, BLOCK_AT)),
      reason: `${pattern.name} (${pattern.cve}, ${pattern.technique}): ${where}에 완전한 원격 조회 구문${f.scanner ? ' + 점검 도구 흔적' : ''}, ${extras}` };
  }

  // 2) 요청 칸에는 없지만 높은 수준 경보가 원격 조회 구문을 직접 보고한 경우 → 알림(구문 원문이 없어 차단 근거는 부족)
  // 3) 점검 도구 흔적이나 비슷한 표기만 있으면 → 알림
  if (f.describedLookup || f.scanner || (f.isT1190 && f.similar) || (f.isT1190 && f.level >= 5)) {
    const pattern = byName(f.scanner ? 'known-vuln-scanner-trace' : 'cve-mention-without-lookup');
    let confidence = 0.55;
    if (f.describedLookup) confidence += 0.2;
    if (f.isT1190) confidence += 0.05;
    if (f.level >= 7) confidence += 0.05;
    if (f.repeats >= 2) confidence += 0.03;
    return { action: 'alert', confidence: clamp(Math.min(Math.max(confidence, ALERT_AT), BLOCK_AT - 0.01)),
      reason: `${pattern.name} (${pattern.cve}, ${pattern.technique}): 완전한 원격 조회 구문 없음, ${f.scanner ? '점검 도구 흔적' : '비슷한 표기만'}, ${extras}` };
  }

  // 4) 그 밖은 정상 이벤트로 기록만
  return { action: 'record', confidence: clamp(f.similar ? 0.3 : 0.1),
    reason: `known-cve 패턴과 맞지 않음(T1190 표시 ${f.isT1190 ? '있음' : '없음'}, 조회 구문 없음), 수준 ${f.level}` };
}
