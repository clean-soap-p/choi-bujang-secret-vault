// POST /api/admin/notices : 강사(DB 강사 목록)만 공지 추가
import { handleAdminNoticeCollection } from '../../../src/notices-api.mjs';

export default function handler(request, response) {
  return handleAdminNoticeCollection(request, response);
}
