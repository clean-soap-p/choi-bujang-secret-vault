// GET /api/notes  : 로그인 사용자의 메모 목록(+ 소유자 없는 공용 가상 예시)
// POST /api/notes : {id?, title, body} 추가 → 201 {id}
import { handleCollection } from '../../src/notes-api.mjs';

export default function handler(request, response) {
  return handleCollection(request, response);
}
