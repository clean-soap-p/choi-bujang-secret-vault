// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 요청은 docs/DECIDER_REQUEST.md 의 aleph.decision.v1 계약 이름만 읽습니다
// (deviceRegistered · service · method · path · route · stepUp · recentEvents · signals · requestId).
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 않습니다. 토큰 원문은 요청에 없고 기록하지도 않습니다.
//
// 규칙 순서
// 1) device_registered (6단계): deviceRegistered 가 정확히 true 가 아니면 deny · device_not_registered.
// 2) 구역 규칙 (8단계): service·method·정확한 route 모양으로 메모·반 공지·강사 자료 구역을 나눕니다.
//    - 메모: 자료 ID 하나를 고르는 경로(GET·PUT·DELETE /notes/:id)만 허용, ID 없는 목록·추가 경로는 거부.
//    - 반 공지: 읽기(GET /notices, GET /notices/:id)만 허용, 쓰기(POST·PUT·PATCH·DELETE)는 누구에게나 거부.
//      요청에 역할이 없으므로 강사의 공지 수정은 판정기가 아니라 서버 관리 경로(/api/admin/notices)에서 처리합니다.
//    - 강사 자료: 판정기에서 모두 거부. 알 수 없는 경로도 거부.
//    - 쿼리로 기능을 고르지 않고(queryLength·querySha256은 판단에 쓰지 않음), :id 와 같은 깊이에 기능 경로를 두지 않습니다.
//    - 메모 주인 비교는 판정기가 아니라 자료 API(src/notes-api.mjs)에서 합니다. 메모 ID 형식은 좁히지 않습니다.
// 3) step_up_required (7단계): 엔진이 넘긴 가상 접속 사건에 평소와 다른 신호가 있으면
//    다시 로그인(추가 본인 확인)을 요구합니다. 영구 차단(deny)하지 않습니다.
//    엔진이 새 로그인을 확인해 stepUp.verified=true 이고 그 로그인이 최근이면 다시 판정해 허용합니다.
export const RULE_IDS = Object.freeze([
  'starter.deny', 'device_registered', 'step_up_required',
  'zone_notes_item_only', 'zone_notices_read_only', 'zone_instructor_denied', 'zone_route_unknown',
]);

const SCHEMA = 'aleph.decision.v1';

// 엔진이 확인해 넘기는 가상 접속 사건의 출처. 이 밖의 출처(브라우저·클라이언트 헤더 등)는 근거로 쓰지 않습니다.
// judge_fixture 는 심판의 가상 사건일 뿐 실제 위치 증거가 아니므로, 영구 차단이 아닌 추가 확인에만 씁니다.
const VIRTUAL_EVENT_SOURCE = 'judge_fixture';
const USUAL_REGION = 'local';
const USUAL_NETWORK = 'usual';
const UNUSUAL_HOURS = Object.freeze({ from: 0, to: 5 });      // 00~05시 접속은 평소와 다른 시각
const BURST_MIN_COUNT = 10;                                   // 최근 사건 count 가 이 이상이면 대량 행동
const BURST_MAX_AGE_SECONDS = 900;                            // 최근 15분 안의 사건만 봄
const FRESH_STEP_UP_SECONDS = 300;                            // 새 로그인 확인은 5분 안이어야 인정
const WRITE_METHODS = Object.freeze(['POST', 'PUT', 'PATCH', 'DELETE']);

const respond = (request, decision, reasonCode, ruleIds) => ({
  schema: SCHEMA,
  requestId: request?.requestId,
  decision,
  reasonCode,
  ruleIds,
});

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const knownText = value => (typeof value === 'string' && value.trim() && value !== 'unknown' ? value.trim().toLowerCase() : null);

// 제작 1: 입력 검사. 엔진이 확인한 가상 사건 출처일 때만 지역·네트워크·시각을 읽고,
// 값이 없거나 형식이 틀리면 null(모름)로 둡니다. 모르는 값을 정상값으로 채우지 않습니다.
export function readContext(request) {
  const signals = isPlainObject(request?.signals) ? request.signals : null;
  const trustedSource = signals?.source === VIRTUAL_EVENT_SOURCE;
  const region = trustedSource ? knownText(signals.region) : null;
  const network = trustedSource ? knownText(signals.network) : null;
  const hour = trustedSource && Number.isInteger(signals.hour) && signals.hour >= 0 && signals.hour <= 23
    ? signals.hour : null;

  // recentEvents 는 엔진이 만든 최근 사건 목록(최대 12건)입니다. 형식이 맞는 항목만 셉니다.
  const events = Array.isArray(request?.recentEvents)
    ? request.recentEvents.slice(0, 12).filter(event => isPlainObject(event)
      && typeof event.kind === 'string'
      && Number.isFinite(event.ageSeconds) && event.ageSeconds >= 0
      && Number.isInteger(event.count) && event.count >= 0)
    : [];

  const stepUp = isPlainObject(request?.stepUp) ? request.stepUp : null;
  const stepUpFresh = stepUp?.verified === true
    && Number.isInteger(stepUp.authAgeSeconds)
    && stepUp.authAgeSeconds >= 0 && stepUp.authAgeSeconds <= FRESH_STEP_UP_SECONDS;

  const method = typeof request?.method === 'string' ? request.method.toUpperCase() : null;
  return { source: trustedSource ? VIRTUAL_EVENT_SOURCE : 'untrusted_or_none', region, network, hour, events, stepUpFresh, method };
}

// 제작 2: 평소와 다른 신호 목록(사유). 신호마다 이름을 남기고, 지역 하나만으로 영구 차단하지 않습니다.
export function unusualSignals(context) {
  const reasons = [];
  if (context.region && context.region !== USUAL_REGION) reasons.push('region_changed');
  if (context.network && context.network !== USUAL_NETWORK) reasons.push('unfamiliar_network');
  if (context.hour !== null && context.hour >= UNUSUAL_HOURS.from && context.hour <= UNUSUAL_HOURS.to) reasons.push('unusual_hour');
  const burst = context.events.some(event => event.count >= BURST_MIN_COUNT && event.ageSeconds <= BURST_MAX_AGE_SECONDS);
  if (burst) reasons.push(context.method && WRITE_METHODS.includes(context.method) ? 'bulk_write' : 'bulk_activity');
  return reasons;
}


// ── 8단계 구역 규칙 ───────────────────────────────────────────────────────
const ZONE_DENIED = 'route_not_allowed';
// 구역마다 이름(경로 첫 칸·service), 판정기가 허용하는 정확한 경로 모양, 규칙 이름.
const ZONES = Object.freeze([
  Object.freeze({
    zone: 'notes', names: Object.freeze(['notes']), rule: 'zone_notes_item_only',
    allow: Object.freeze([
      Object.freeze({ methods: Object.freeze(['GET', 'PUT', 'DELETE']), shape: Object.freeze(['notes', ':id']) }),
    ]),
  }),
  Object.freeze({
    zone: 'notices', names: Object.freeze(['notices']), rule: 'zone_notices_read_only',
    allow: Object.freeze([
      Object.freeze({ methods: Object.freeze(['GET']), shape: Object.freeze(['notices']) }),
      Object.freeze({ methods: Object.freeze(['GET']), shape: Object.freeze(['notices', ':id']) }),
    ]),
  }),
  Object.freeze({
    zone: 'instructor', names: Object.freeze(['instructor', 'instructors', 'instructor-materials', 'instructor_materials', 'materials', 'teacher', 'admin']),
    rule: 'zone_instructor_denied', allow: Object.freeze([]),
  }),
]);

// "/api/notes/abc" → ['notes', 'abc'] (앞의 /api 는 떼고, 쿼리·조각은 판단에 쓰지 않음)
function segmentsOf(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return null;
  const clean = path.split(/[?#]/u)[0];
  const parts = clean.split('/').slice(1);
  if (parts.some(part => part === '' || part === '.' || part === '..')) return null;
  return parts[0] === 'api' ? parts.slice(1) : parts;
}

// "GET /notes/:id" → { method: 'GET', shape: ['notes', ':id'] }
function parseRoute(route) {
  if (typeof route !== 'string') return null;
  const match = /^([A-Z]+) (\/\S*)$/u.exec(route.trim());
  if (!match) return null;
  const shape = segmentsOf(match[2]);
  return shape ? { method: match[1], shape: shape.map(part => (part.startsWith(':') ? ':id' : part)) } : null;
}

const sameShape = (a, b) => a.length === b.length && a.every((part, index) => part === b[index]);

// 실제 path 가 route 모양과 같은 깊이·같은 고정 칸인지 확인(:id 칸은 비어 있지만 않으면 형식을 좁히지 않음)
function pathFitsShape(pathParts, shape) {
  return pathParts.length === shape.length
    && shape.every((part, index) => (part === ':id' ? pathParts[index].length > 0 : pathParts[index] === part));
}

export function zoneDecision(request) {
  const method = typeof request?.method === 'string' ? request.method.toUpperCase() : null;
  const route = parseRoute(request?.route);
  const pathParts = segmentsOf(request?.path);
  const unknown = { allowed: false, rule: 'zone_route_unknown' };
  if (!method || !route || !pathParts || route.method !== method || !pathFitsShape(pathParts, route.shape)) return unknown;

  const zone = ZONES.find(item => item.names.includes(route.shape[0]));
  if (!zone) return unknown;
  // service 가 다른 구역 이름이면 경로와 서비스가 어긋난 요청으로 보고 거부
  const service = typeof request?.service === 'string' ? request.service.toLowerCase() : null;
  const serviceZone = service ? ZONES.find(item => item.names.includes(service)) : null;
  if (serviceZone && serviceZone !== zone) return unknown;

  const allowed = zone.allow.some(entry => entry.methods.includes(method) && sameShape(entry.shape, route.shape));
  return { allowed, rule: zone.rule, zone: zone.zone };
}

export async function decide(request) {
  // 1) device_registered
  if (request?.deviceRegistered !== true) {
    return respond(request, 'deny', 'device_not_registered', ['device_registered']);
  }

  // 2) 구역 규칙: 허용된 구역·경로 모양이 아니면 거부
  const zone = zoneDecision(request);
  if (!zone.allowed) {
    return respond(request, 'deny', ZONE_DENIED, [zone.rule]);
  }

  // 3) step_up_required
  const context = readContext(request);
  const reasons = unusualSignals(context);
  if (reasons.length && !context.stepUpFresh) {
    // 응답 형식은 계약의 5개 이름만 허용하므로, 사유는 reasonCode 와 규칙 이름으로 남깁니다
    // (어떤 신호였는지는 unusualSignals() 로 같은 요청을 다시 계산해 확인할 수 있습니다).
    return respond(request, 'step_up', 'step_up_required', ['step_up_required', zone.rule]);
  }

  // 평소와 같은 접속이거나, 평소와 달랐지만 엔진이 새 로그인을 확인한 요청은 다시 판정해 허용합니다.
  return respond(request, 'allow', 'approved',
    reasons.length ? ['device_registered', zone.rule, 'step_up_required'] : ['device_registered', zone.rule]);
}
