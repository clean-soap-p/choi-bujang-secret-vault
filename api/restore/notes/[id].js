// POST /api/restore/notes/:id : 내 메모 한 건을 비공개 사본(검증한 첫 버전)으로 복구
import { handleRestoreNote } from '../../../src/restore-api.mjs';

export default function handler(request, response) {
  return handleRestoreNote(request, response);
}
