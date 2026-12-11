// GET /api/notices/:id : 반 공지 한 건(읽기 전용, 쓰기는 403)
import { handleNoticeItem } from '../../src/notices-api.mjs';

export default function handler(request, response) {
  return handleNoticeItem(request, response);
}
