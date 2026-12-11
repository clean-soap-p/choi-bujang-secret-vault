// 보너스 xdr-04 제작 1: 지속 프로그램(서비스·예약 작업·시작 폴더) 경보 읽기(확인용).
// xdr/fixtures/persistence.json 의 Wazuh 모양 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑아 보여 줍니다(실행 파일 경로는 출력하지 않음).
// 원본 경보는 읽기만 하고 고치지 않습니다. decide.mjs 는 이 파일을 불러오지 않습니다.
// 실행: node xdr/persistence/read-alerts.mjs
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// 비밀값처럼 보이는 문자열(토큰·키·비밀번호 표기)은 출력 전에 가립니다.
const SECRET_LIKE = /(-----BEGIN [A-Z ]*PRIVATE KEY-----|\bBearer\s+\S{8,}|\b(?:sb_secret|sb_publishable|sk|ghp|xox[bp])_[A-Za-z0-9_-]{8,}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}|(?:password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*\S+)/giu;
const mask = value => (typeof value === 'string' ? value.replace(SECRET_LIKE, '[가림]') : '');

export function extract(alert) {
  return {
    id: mask(alert?.id),
    time: mask(alert?.timestamp),
    srcip: mask(alert?.data?.srcip),
    user: mask(alert?.data?.srcuser) || '-',
    level: Number.isFinite(alert?.rule?.level) ? alert.rule.level : null,
    description: mask(alert?.rule?.description),
  };
}

export async function readAlerts(path = new URL('../fixtures/persistence.json', import.meta.url)) {
  const fixture = JSON.parse(await readFile(path, 'utf8'));
  const alerts = Array.isArray(fixture?.alerts) ? fixture.alerts : [];
  return { total: alerts.length, rows: alerts.map(extract) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { total, rows } = await readAlerts();
  for (const row of rows) {
    console.log([row.id, row.time, row.srcip, row.user, `L${row.level ?? '-'}`, row.description].join(' | '));
  }
  console.log(`경보 ${total}건 · 뽑은 줄 ${rows.length}줄 · ${total === rows.length ? '일치' : '불일치'}`);
}
