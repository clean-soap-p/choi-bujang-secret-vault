// GET·PUT·DELETE /api/notes/:id : 한 건 조회 {id,title,body} · 수정 · 삭제(삭제 뒤 GET은 404)
// 4단계 전: 로그인만 확인하고 소유자 검사는 하지 않습니다(알려진 허점).
import { handleItem } from '../../src/notes-api.mjs';

export default function handler(request, response) {
  return handleItem(request, response);
}
