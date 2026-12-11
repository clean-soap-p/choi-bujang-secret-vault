// PUT·DELETE /api/admin/notices/:id : 강사(DB 강사 목록)만 공지 수정·삭제
import { handleAdminNoticeItem } from '../../../src/notices-api.mjs';

export default function handler(request, response) {
  return handleAdminNoticeItem(request, response);
}
