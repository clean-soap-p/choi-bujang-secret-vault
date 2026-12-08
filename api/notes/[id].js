// GET·PUT·DELETE /api/notes/:id : 한 건 조회 {id,title,body} · 수정 · 삭제(삭제 뒤 GET은 404)
// 4단계: 본인 소유 메모만 허용합니다. 남의 메모는 404.
import { handleItem } from '../../src/notes-api.mjs';

export default function handler(request, response) {
  return handleItem(request, response);
}
