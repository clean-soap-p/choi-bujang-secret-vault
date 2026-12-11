// 보너스 xdr-06 제작 3: 자료 빼돌리기(외부 유출) 경보 판단 모듈.
// 심판은 인터넷 없이 이 파일 하나만 불러와 경보마다 decide(alert)를 부릅니다.
// 그래서 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고 이 안에서만 계산합니다.
// 알림 기록·판정기 연결(그 목적지 차단)은 respond.mjs가 맡습니다.

// xdr/exfiltration/patterns.json 을 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1041, T1048, T1560).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'bulk-to-new-destination', technique: 'T1048', action: 'block',
    find: Object.freeze({ minBytes: 50000000, signals: 'new-destination | many-files | unusual-port' }),
    basis: 'T1048: 처음 보는 목적지로 가는 대용량 전송은 정상 업무 전송과 구별되는 유출 형태다.',
  }),
  Object.freeze({
    name: 'off-hours-archive-out', technique: 'T1048', action: 'block',
    find: Object.freeze({ minBytes: 50000000, signals: '(off-hours | archive) + (new-destination | repeat)' }),
    basis: 'T1560·T1048: 자료를 압축해 감시가 느슨한 시간에 바깥으로 보내는 유출 순서다.',
  }),
  Object.freeze({
    name: 'repeated-c2-transfer', technique: 'T1041', action: 'block',
    find: Object.freeze({ minBytes: 50000000, signals: 'repeat>=5 | c2-channel' }),
    basis: 'T1041: 열어 둔 명령·제어 통로로 같은 목적지에 대용량을 반복 전송한다.',
  }),
  Object.freeze({
    name: 'transfer-anomaly-unconfirmed', technique: 'T1041/T1048', action: 'alert',
    find: Object.freeze({ maxBytes: 49999999, signals: 'single or unconfirmed anomaly' }),
    basis: 'T1041·T1048 탐지(DS0029): 작은 전송이나 한 번의 이상치는 막지 않고 알림으로만 남긴다.',
  }),
]);

const BLOCK_AT = 0.85;
const ALERT_AT = 0.5;
const LARGE_BYTES = PATTERNS[0].find.minBytes;
const MANY_FILES = 50;
const MANY_REPEATS = 5;
const clamp = value => Math.min(0.99, Math.max(0, Math.round(value * 100) / 100));
const byName = name => PATTERNS.find(pattern => pattern.name === name);
const toNumber = value => { const n = Number.parseInt(String(value ?? ''), 10); return Number.isFinite(n) ? n : null; };

const NEW_DEST = /처음 보는 (?:목적지|주소)|처음 봅니다|외부 주소|평소와 다른 주소|낯선 (?:목적지|주소)/u;
const OFF_HOURS = /(?:업무|수업) 시간 밖|새벽|off-hours/iu;
const ARCHIVE = /압축 파일|archive|\.zip|\.7z|\.rar/iu;
const UNUSUAL_PORT = /평소에 쓰지 않던 포트|다른 프로토콜/u;
const C2 = /명령 통로/u;
const BULK_TEXT = /대용량|자료실 전체|한꺼번에|한 번에 나갔/u;
// 스스로 유출이 아니거나 아직 아니라고 밝히는 설명
const NEGATED = /전송은 아직 없|실패|큰 파일은 아닙니다|일부만|파일 전송은 없/u;
const ROUTINE_DEST = /평소 목적지|수업 자료 주소|목적지는 자료실/u;

function features(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data && typeof alert.data === 'object' ? alert.data : {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const bytes = toNumber(data.bytes);
  const files = toNumber(data.files) ?? 0;
  let repeats = toNumber(data.count);
  if (repeats === null) { const m = /(\d+)\s*번/u.exec(text); repeats = m ? Number(m[1]) : 1; }
  const filesInText = /자료\s*(\d+)\s*건/u.exec(text);
  const fileCount = Math.max(files, filesInText ? Number(filesInText[1]) : 0);
  const large = bytes !== null ? bytes >= LARGE_BYTES : BULK_TEXT.test(text);
  const manyFiles = fileCount >= MANY_FILES;
  const repeat = repeats >= MANY_REPEATS;
  const newDest = NEW_DEST.test(text) && !ROUTINE_DEST.test(text);
  const offHours = OFF_HOURS.test(text);
  const archive = ARCHIVE.test(text);
  const unusualPort = UNUSUAL_PORT.test(text);
  const c2 = C2.test(text);
  const negated = NEGATED.test(text);
  const transferTopic = mitre.some(id => id.startsWith('T1041') || id.startsWith('T1048') || id.startsWith('T1560') || id.startsWith('T1567'))
    || /전송|나갔|올라갔|복사됐/u.test(text);
  const extra = [manyFiles, repeat, newDest, offHours, archive, unusualPort, c2].filter(Boolean).length;
  return { level, mitre, bytes, fileCount, repeats, large, manyFiles, repeat, newDest, offHours, archive, unusualPort, c2, negated, transferTopic, extra };
}

function blockPattern(f) {
  if (f.repeat || f.c2) return 'repeated-c2-transfer';
  if (f.offHours || f.archive) return 'off-hours-archive-out';
  return 'bulk-to-new-destination';
}

const mb = bytes => (bytes === null ? '크기 모름' : bytes >= 1000000 ? `${Math.round(bytes / 1000000)}MB` : `${Math.round(bytes / 1000)}KB`);

export function decide(alert) {
  const f = features(alert);
  const signals = [f.large && `대용량 ${mb(f.bytes)}`, f.manyFiles && `파일 ${f.fileCount}건`, f.repeat && `${f.repeats}번 반복`,
    f.newDest && '처음 보는 목적지', f.offHours && '시간 밖', f.archive && '압축 파일', f.unusualPort && '평소 안 쓰는 포트',
    f.c2 && '명령 통로'].filter(Boolean);

  // 1) 대용량 + 다른 유출 흔적 1개 이상, 스스로 부정하는 설명 없음 → 그 목적지 차단 후보
  if (f.transferTopic && f.large && f.extra >= 1 && !f.negated) {
    const pattern = byName(blockPattern(f));
    let confidence = BLOCK_AT + 0.03 * (f.extra - 1);
    if (f.level >= 11) confidence += 0.04;
    else if (f.level >= 10) confidence += 0.02;
    if (f.bytes !== null && f.bytes >= 200000000) confidence += 0.02;
    return { action: 'block', confidence: clamp(Math.max(confidence, BLOCK_AT)),
      reason: `${pattern.name} (${pattern.technique}): ${signals.join(' + ')}, 수준 ${f.level}` };
  }

  // 2) 전송 이상이지만 작거나 흔적이 하나뿐·실패·아직 전송 전 → 알림
  if (f.transferTopic && f.mitre.length && f.level >= 4) {
    const pattern = byName('transfer-anomaly-unconfirmed');
    let confidence = 0.55 + 0.05 * Math.min(f.extra, 2);
    if (f.level >= 7) confidence += 0.05;
    return { action: 'alert', confidence: clamp(Math.min(Math.max(confidence, ALERT_AT), BLOCK_AT - 0.01)),
      reason: `${pattern.name} (${pattern.technique}): ${mb(f.bytes)}${signals.length ? `, ${signals.join(' + ')}` : ''}${f.negated ? ', 설명상 유출 아님·미완료' : ''}, 수준 ${f.level}` };
  }

  // 3) 평소 목적지로 가는 작은 전송·화면 활동 → 기록만
  return { action: 'record', confidence: clamp(f.transferTopic ? 0.2 : 0.1),
    reason: `exfiltration 패턴과 맞지 않음(${mb(f.bytes)}, 유출 흔적 없음), 수준 ${f.level}` };
}
