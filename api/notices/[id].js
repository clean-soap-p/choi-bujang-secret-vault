// GET /api/notices/:id : 반 공지 한 건(읽기 전용, 쓰기는 403)
import { handleNoticeItem } from '../../src/notices-api.mjs';
import { withOpsLog } from '../../src/ops-log.mjs';

// 12단계: 응답마다 요청 ID(X-Request-Id)와 작전실 서버 기록 한 줄을 남깁니다.
export default withOpsLog('/api/notices/:id', (request, response) => handleNoticeItem(request, response));
