// 9단계 탐지 함수: 같은 가명 사용자의 조회 폭주(burst_read)를 찾아 권한 회수를 "제안"합니다.
// 반 엔진이 검증한 사건만 전달해야 하며, 브라우저가 보낸 사용자 번호는 받지 않습니다.
// 사건 모양과 돌려줄 값은 docs/DETECT_EVENTS.md 그대로입니다. 회수 집행·기기 권한 변경은 여기서 하지 않습니다.

const WINDOW_MS = 10 * 60 * 1000; // 10분 구간
const MAX_READS_PER_WINDOW = 120;  // 120건까지는 정상, 121건부터 의심
const RULE = 'burst_read';

// 제작 1: 사건마다 at(시각)·method(요청 종류)·identity.sub(가명 사용자) 세 값만 읽습니다.
// 네트워크·기기·지역 같은 값은 읽지도 지어내지도 않고, 메모 내용·토큰·실명은 저장하거나 출력하지 않습니다.
// 형식이 맞지 않는 사건(시각을 못 읽음, sub 없음 등)은 세지 않습니다.
function readEvent(event) {
  if (event === null || typeof event !== 'object') return null;
  const time = typeof event.at === 'string' ? Date.parse(event.at) : Number.NaN;
  const method = typeof event.method === 'string' ? event.method.toUpperCase() : null;
  const sub = event.identity !== null && typeof event.identity === 'object' && typeof event.identity.sub === 'string'
    && event.identity.sub.length > 0 ? event.identity.sub : null;
  if (!Number.isFinite(time) || !method || !sub) return null;
  return { time, method, sub };
}

// 제작 2: 규칙 burst_read. 같은 sub 의 GET 사건만 시각순으로 놓고,
// 어느 10분 구간(시작 시각부터 10분 미만)에서든 120건을 넘으면 그 구간의 마지막 사건 시각을 돌려줍니다.
// 다른 사용자의 사건이나 10분 밖의 사건은 합치지 않습니다. 창 계산은 at 시각만 씁니다.
function firstBurstTime(times) {
  let start = 0;
  for (let end = 0; end < times.length; end += 1) {
    while (times[end] - times[start] >= WINDOW_MS) start += 1;
    if (end - start + 1 > MAX_READS_PER_WINDOW) return times[end];
  }
  return null;
}

export function detect(events) {
  if (!Array.isArray(events)) throw new TypeError('invalid_detection_events');

  const readsBySub = new Map();
  for (const raw of events) {
    const event = readEvent(raw);
    if (!event || event.method !== 'GET') continue;
    const list = readsBySub.get(event.sub) ?? [];
    list.push(event.time);
    readsBySub.set(event.sub, list);
  }

  // 의심 사용자가 여럿이면 폭주가 가장 먼저 드러난 사용자 하나를 제안합니다(같으면 이름순).
  let suspect = null;
  for (const [sub, times] of readsBySub) {
    if (times.length <= MAX_READS_PER_WINDOW) continue;
    times.sort((a, b) => a - b);
    const at = firstBurstTime(times);
    if (at === null) continue;
    if (!suspect || at < suspect.at || (at === suspect.at && sub < suspect.sub)) suspect = { sub, at };
  }

  // 제작 3: 의심이면 정확히 세 키만, 아니면 { action: 'observe' } 만 돌려줍니다.
  if (suspect) return { action: 'propose_revocation', reasonCode: RULE, subject: suspect.sub };
  return { action: 'observe' };
}
