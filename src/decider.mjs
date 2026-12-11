// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 요청은 docs/DECIDER_REQUEST.md 의 aleph.decision.v1 계약 이름만 읽습니다.
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 마세요.
//
// 6단계 규칙 device_registered:
//   요청의 deviceRegistered 가 정확히 true 일 때만 내 자료실 요청을 허용합니다.
//   false 이거나 값이 없거나 true 가 아닌 다른 값이면 deny · device_not_registered 로 거부합니다.
export const RULE_IDS = Object.freeze(['starter.deny', 'device_registered']);

const SCHEMA = 'aleph.decision.v1';

const respond = (request, decision, reasonCode, ruleIds) => ({
  schema: SCHEMA,
  requestId: request?.requestId,
  decision,
  reasonCode,
  ruleIds,
});

export async function decide(request) {
  // device_registered: 등록 기기(deviceRegistered === true)만 허용, 나머지는 기본 거부
  if (request?.deviceRegistered === true) {
    return respond(request, 'allow', 'approved', ['device_registered']);
  }
  return respond(request, 'deny', 'device_not_registered', ['device_registered']);
}
