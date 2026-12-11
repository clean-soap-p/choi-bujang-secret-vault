// GET·PUT·DELETE /api/notes/:id : 한 건 조회 {id,title,body} · 수정 · 삭제(삭제 뒤 GET은 404)
// 4단계: 본인 소유 메모만 허용합니다. 남의 메모는 404.
import { handleItem } from '../../src/notes-api.mjs';
import { withOpsLog } from '../../src/ops-log.mjs';

// 12단계: 응답마다 요청 ID(X-Request-Id)와 작전실 서버 기록 한 줄을 남깁니다.
export default withOpsLog('/api/notes/:id', (request, response) => handleItem(request, response));
