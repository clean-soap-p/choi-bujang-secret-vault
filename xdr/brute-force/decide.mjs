// 보너스 xdr-01 제작 3: 무차별 로그인 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 알림 기록과 판정기 연결은 respond.mjs가 맡습니다.

// xdr/brute-force/patterns.json 을 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1110).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'password-guessing-burst',
    technique: 'T1110.001',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minFailures: 30, maxWindowMinutes: 5, noSuccessAfter: true }),
    basis: 'T1110.001(비밀번호 추측): 같은 주소가 한 계정에 비밀번호를 반복 대입하면 짧은 시간에 로그인 실패가 수십 건 몰린다.',
  }),
  Object.freeze({
    name: 'password-spraying',
    technique: 'T1110.003',
    action: 'block',
    find: Object.freeze({ sameSourceIp: true, minDistinctAccounts: 5, samePasswordAcrossAccounts: true }),
    basis: 'T1110.003(비밀번호 스프레이): 같은 주소가 여러 계정에 같은 비밀번호를 차례로 넣어 계정마다 실패가 적어도 계정 수가 많다.',
  }),
  Object.freeze({
    name: 'small-failure-cluster',
    technique: 'T1110',
    action: 'alert',
    find: Object.freeze({ sameSourceIp: true, minFailures: 3, maxFailures: 29 }),
    basis: 'T1110 탐지(인증 기록 DS0002): 한 계정이나 여러 계정의 인증 실패가 평소보다 많으면 살펴볼 신호지만, 건수가 적으면 오타·잠금 재시도와 구별되지 않는다.',
  }),
  Object.freeze({
    name: 'failures-then-success',
    technique: 'T1110',
    action: 'alert',
    find: Object.freeze({ sameSourceIp: true, minFailures: 2, successAfter: true }),
    basis: 'T1110 탐지(인증 기록 DS0002): 여러 번 실패한 뒤의 성공은 대입이 맞아떨어진 흔적일 수 있으므로 알림으로 확인한다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const byName = name => PATTERNS.find(pattern => pattern.name === name);
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));

const KOREAN_COUNTS = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 };

// 경보 한 건에서 판단에 쓰는 사실만 뽑습니다. 원본 경보는 바꾸지 않습니다.
function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data ?? {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const isT1110 = mitre.some(id => id === 'T1110' || id.startsWith('T1110.'));

  let failures = Number.parseInt(data.count, 10);
  if (!Number.isFinite(failures)) {
    const match = /실패\s*(\d+)\s*건/u.exec(text);
    failures = match ? Number(match[1]) : 0;
  }
  if (/로그인이 성공했습니다|로그아웃|유지|화면이 열렸|변경이 성공/u.test(text) && !/실패/u.test(text)) failures = 0;

  let accounts = 0;
  if (typeof data.accounts === 'string' && data.accounts.trim()) {
    accounts = new Set(data.accounts.split(',').map(item => item.trim()).filter(Boolean)).size;
  } else {
    const numeric = /계정\s*(\d+)\s*개/u.exec(text);
    const korean = /(한|두|세|네|다섯)\s*계정/u.exec(text);
    if (numeric) accounts = Number(numeric[1]);
    else if (korean) accounts = KOREAN_COUNTS[korean[1]];
  }

  const windowMatch = /(\d+)\s*분\s*(?:안|동안)/u.exec(text);
  const windowMinutes = windowMatch ? Number(windowMatch[1]) : null;
  const noSuccess = /성공은 없/u.test(text);
  const successAfter = !noSuccess && failures > 0 && /뒤에?\s*(?:다시\s*)?성공/u.test(text);
  const samePassword = /같은 비밀번호/u.test(text);
  const accountSwitching = /계정 이름을 바꿔|계정을 바꿔/u.test(text);

  return { level, isT1110, failures, accounts, windowMinutes, noSuccess, successAfter, samePassword, accountSwitching };
}

const levelBonus = level => (level >= 12 ? 0.03 : level >= 10 ? 0.01 : 0);

// 패턴마다 "얼마나 뚜렷하게 맞는지"를 0~1로 매깁니다. 맞지 않으면 0.
function scoreGuessing(f) {
  const p = byName('password-guessing-burst').find;
  if (f.failures < p.minFailures) return 0;
  let score = 0.86 + Math.min(0.06, (f.failures - p.minFailures) / 500) + levelBonus(f.level);
  if (f.windowMinutes !== null && f.windowMinutes <= p.maxWindowMinutes) score += 0.03;
  if (f.noSuccess) score += 0.01;
  if (f.accountSwitching) score += 0.01;
  if (!f.isT1110) score -= 0.15;
  return clamp(score);
}

function scoreSpraying(f) {
  const p = byName('password-spraying').find;
  if (f.accounts < p.minDistinctAccounts) return 0;
  let score = 0.86 + Math.min(0.05, (f.accounts - p.minDistinctAccounts) / 300) + levelBonus(f.level);
  if (f.samePassword) score += 0.03;
  if (!f.isT1110) score -= 0.15;
  return clamp(score);
}

function scoreSmallCluster(f) {
  const p = byName('small-failure-cluster').find;
  if (f.failures < p.minFailures || f.failures > p.maxFailures) return 0;
  let score = 0.52 + Math.min(0.18, (f.failures - p.minFailures) * 0.03);
  if (f.level >= 7) score += 0.04;
  if (f.accounts >= 2) score += 0.03;
  if (!f.isT1110) score -= 0.1;
  return clamp(Math.min(score, 0.8));
}

function scoreFailuresThenSuccess(f) {
  const p = byName('failures-then-success').find;
  if (!f.successAfter || f.failures < p.minFailures) return 0;
  let score = 0.5 + Math.min(0.15, (f.failures - p.minFailures) * 0.03);
  if (f.level >= 7) score += 0.03;
  if (!f.isT1110) score -= 0.1;
  return clamp(Math.min(score, 0.75));
}

export function decide(alert) {
  const f = features(alert);
  const scored = [
    ['password-guessing-burst', scoreGuessing(f)],
    ['password-spraying', scoreSpraying(f)],
    ['small-failure-cluster', scoreSmallCluster(f)],
    ['failures-then-success', scoreFailuresThenSuccess(f)],
  ].filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]);

  if (!scored.length) {
    // 어떤 무차별 대입 패턴에도 맞지 않는 정상 이벤트(성공·로그아웃·세션 유지, 실패 1건 등)
    const confidence = clamp(f.failures === 1 ? 0.15 : f.isT1110 ? 0.2 : 0.05);
    return { action: 'record', confidence, reason: '무차별 대입 패턴과 맞지 않음(정상 인증 이벤트)' };
  }

  const [name, confidence] = scored[0];
  const action = confidence >= BLOCK_AT ? 'block' : confidence >= ALERT_AT ? 'alert' : 'record';
  const detail = [
    f.failures ? `실패 ${f.failures}건` : '',
    f.accounts ? `계정 ${f.accounts}개` : '',
    f.windowMinutes !== null ? `${f.windowMinutes}분` : '',
    f.successAfter ? '실패 뒤 성공' : '',
  ].filter(Boolean).join(', ');
  return { action, confidence, reason: `${name} (${byName(name).technique})${detail ? `: ${detail}` : ''}` };
}
