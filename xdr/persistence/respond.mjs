// 보너스 xdr-04 제작 4: 지속 프로그램 알림과 그 PC 격리 연결.
// decide.mjs 의 판단 결과 가운데 차단 후보(block)만 내 ZTNA 판정기용 거부 규칙으로 넣고,
// 알림(block·alert)은 xdr/alerts.log 에 한 줄씩 쌓습니다.
// - decide.mjs 는 판단만 하고, 파일 쓰기와 판정기 연결은 이 파일이 맡습니다.
// - 판정기(src/decider.mjs)의 기존 규칙은 고치지 않습니다. 거부 규칙은 별도 파일 xdr/ztna-deny-rules.json 에 둡니다.
// - 규칙마다 만료 시각(근거 경보 시각 + 60분)과 근거 경보 번호를 붙입니다.
// - 격리 단위는 그 PC 의 주소(srcip)입니다. 계정 이름은 규칙에 넣지 않습니다(같은 계정이 다른 PC 에서 정상 로그인할 수 있음).
// - 경보가 모두 같은 감시 에이전트 이름이라 에이전트 이름으로는 막지 않습니다(정상 PC 까지 막힘).
// - 정상(record)·애매(alert) 경보에 나온 주소는 규칙에 넣지 않습니다(정상 사용자 보호). 실행 파일 경로는 기록하지 않습니다.
// 실행: node xdr/persistence/respond.mjs
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { decide } from './decide.mjs';

const BLOCK_TTL_MINUTES = 60;
const MIN_BLOCK_CONFIDENCE = 0.85;
const RULES_SCHEMA = 'aleph.ztna.deny-rules.v1';
const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/u;
const RULE_PREFIX = 'xdr.persistence.';

const here = path => new URL(path, import.meta.url);
const plusMinutes = (iso, minutes) => new Date(Date.parse(iso) + minutes * 60000).toISOString();

export async function respond({
  fixturePath = here('../fixtures/persistence.json'),
  rulesPath = here('../ztna-deny-rules.json'),
  logPath = here('../alerts.log'),
} = {}) {
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
  const alerts = Array.isArray(fixture?.alerts) ? fixture.alerts : [];
  const judged = [];
  for (const alert of alerts) judged.push({ alert, decision: await decide(alert) });

  // 정상 사용자 보호 목록: 정상(record)·애매(alert)로 판단된 경보의 주소는 막지 않습니다.
  // (지속 기법은 이미 로그인한 계정으로 심어지므로 계정이 붙었다는 이유만으로 보호하지 않습니다.)
  const protectedIps = new Set(judged
    .filter(({ decision }) => decision.action !== 'block')
    .map(({ alert }) => alert?.data?.srcip)
    .filter(Boolean));

  // 1) 차단 후보만 거부 규칙으로
  const byIp = new Map();
  for (const { alert, decision } of judged) {
    const ip = alert?.data?.srcip;
    if (decision.action !== 'block' || decision.confidence < MIN_BLOCK_CONFIDENCE) continue;
    if (typeof ip !== 'string' || !IPV4.test(ip) || protectedIps.has(ip)) continue;
    const at = Number.isFinite(Date.parse(alert.timestamp)) ? alert.timestamp : null;
    if (!at) continue;
    const rule = byIp.get(ip) ?? {
      ruleId: `${RULE_PREFIX}deny.${ip.replaceAll('.', '_')}`,
      effect: 'deny',
      match: { srcip: ip },
      expiresAt: plusMinutes(at, BLOCK_TTL_MINUTES),
      evidenceAlertIds: [],
      confidence: 0,
      reason: decision.reason,
    };
    rule.evidenceAlertIds.push(alert.id);
    if (plusMinutes(at, BLOCK_TTL_MINUTES) > rule.expiresAt) rule.expiresAt = plusMinutes(at, BLOCK_TTL_MINUTES);
    if (decision.confidence > rule.confidence) { rule.confidence = decision.confidence; rule.reason = decision.reason; }
    byIp.set(ip, rule);
  }
  const rules = [...byIp.values()].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
  // 같은 파일을 다른 XDR 모듈도 쓰므로, 이 모듈(xdr.persistence.*) 규칙만 바꾸고 나머지는 그대로 둡니다.
  let others = [];
  try {
    const current = JSON.parse(await readFile(rulesPath, 'utf8'));
    if (Array.isArray(current?.rules)) others = current.rules.filter(rule => !String(rule?.ruleId).startsWith(RULE_PREFIX));
  } catch { others = []; }
  await writeFile(rulesPath, `${JSON.stringify({
    schema: RULES_SCHEMA,
    source: 'xdr/<moduleKey>/respond.mjs',
    note: '판정기 기존 규칙과 별도인 XDR 거부 규칙입니다. 만료 시각이 지나면 적용하지 않습니다. 학습용 문서 대역 주소만 담습니다.',
    rules: [...others, ...rules].sort((a, b) => a.ruleId.localeCompare(b.ruleId)),
  }, null, 2)}\n`, 'utf8');

  // 2) 알림 로그: block·alert 만 한 줄씩. 이미 적힌 경보 번호는 다시 쓰지 않습니다.
  let existing = '';
  try { existing = await readFile(logPath, 'utf8'); } catch { existing = ''; }
  const logged = new Set(existing.split('\n').map(line => line.split('\t')[2]).filter(Boolean));
  const lines = judged
    .filter(({ alert, decision }) => decision.action !== 'record' && !logged.has(`persistence:${alert.id}`))
    .map(({ alert, decision }) => [
      alert.timestamp, decision.action, `persistence:${alert.id}`, alert?.data?.srcip ?? '-', alert?.data?.srcuser ?? '-',
      decision.confidence.toFixed(2), decision.reason,
    ].join('\t'));
  if (lines.length) await appendFile(logPath, `${lines.join('\n')}\n`, 'utf8');

  return { judged, rules, appended: lines.length };
}

// 판정기 쪽에서 쓰는 확인 함수: 주소와 시각이 유효한 XDR 거부 규칙(이 모듈 것)에 걸리는지.
export function isDeniedByXdr(rules, srcip, atIso) {
  const at = Date.parse(atIso);
  return rules.find(rule => rule.effect === 'deny' && String(rule.ruleId).startsWith(RULE_PREFIX) && rule.match?.srcip === srcip
    && Number.isFinite(at) && at < Date.parse(rule.expiresAt)) ?? null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { judged, rules, appended } = await respond();
  // 시험 경보를 다시 흘려 보기: 각 경보 시각에 그 주소의 요청이 막히는지 확인
  const replay = judged.map(({ alert, decision }) => ({
    id: alert.id, action: decision.action, blocked: Boolean(isDeniedByXdr(rules, alert?.data?.srcip, alert.timestamp)),
  }));
  const wronglyBlocked = replay.filter(item => item.blocked && item.action !== 'block');
  const missed = replay.filter(item => !item.blocked && item.action === 'block');
  console.log(`거부 규칙 ${rules.length}개 · 알림 로그 새 줄 ${appended}줄`);
  console.log(`다시 흘려 보기: 막힘 ${replay.filter(item => item.blocked).length}건(모두 block 판단) · 통과 ${replay.filter(item => !item.blocked).length}건`);
  console.log(`정상·애매 이벤트를 막은 경우: ${wronglyBlocked.length ? wronglyBlocked.map(item => item.id).join(', ') : '없음'}`);
  console.log(`차단 판단인데 규칙에 안 들어간 경우: ${missed.length ? missed.map(item => item.id).join(', ') : '없음'}`);
}
