// GET /api/notes  : 로그인 사용자 본인 소유의 메모 목록
// POST /api/notes : {id?, title, body} 추가 → 201 {id}
import { handleCollection } from '../../src/notes-api.mjs';
import { withOpsLog } from '../../src/ops-log.mjs';

// 12단계: 응답마다 요청 ID(X-Request-Id)와 작전실 서버 기록 한 줄을 남깁니다.
export default withOpsLog('/api/notes', (request, response) => handleCollection(request, response));
