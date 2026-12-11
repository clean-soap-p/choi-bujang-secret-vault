// POST /api/admin/notices : 강사(DB 강사 목록)만 공지 추가
import { handleAdminNoticeCollection } from '../../../src/notices-api.mjs';
import { withOpsLog } from '../../../src/ops-log.mjs';

// 12단계: 응답마다 요청 ID(X-Request-Id)와 작전실 서버 기록 한 줄을 남깁니다.
export default withOpsLog('/api/admin/notices', (request, response) => handleAdminNoticeCollection(request, response));
