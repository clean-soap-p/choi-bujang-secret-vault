// 12단계: GET /api/ops/summary — 탈환 작전실 요약(판정기·탐지 사건·회수 상태·복구 버전)
// 로그인 + 서버가 승인한 기기의 서명이 있어야 열립니다. 메모 제목·본문은 돌려주지 않습니다.
import { handleOpsSummary } from '../../src/ops-api.mjs';
import { withOpsLog } from '../../src/ops-log.mjs';

export default withOpsLog('/api/ops/summary', (request, response) => handleOpsSummary(request, response));
