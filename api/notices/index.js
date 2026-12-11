// GET /api/notices : 반 공지 목록(읽기 전용, 쓰기는 403)
import { handleNoticeCollection } from '../../src/notices-api.mjs';

export default function handler(request, response) {
  return handleNoticeCollection(request, response);
}
