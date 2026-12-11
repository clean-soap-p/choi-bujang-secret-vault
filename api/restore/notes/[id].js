// POST /api/restore/notes/:id : 내 메모 한 건을 비공개 사본(검증한 첫 버전)으로 복구
import { handleRestoreNote } from '../../../src/restore-api.mjs';
import { withOpsLog } from '../../../src/ops-log.mjs';

// 12단계: 응답마다 요청 ID(X-Request-Id)와 작전실 서버 기록 한 줄을 남깁니다.
export default withOpsLog('/api/restore/notes/:id', (request, response) => handleRestoreNote(request, response));
