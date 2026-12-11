// 10단계: 메모 한 건 복구.
// - 메모를 만들 때(POST /api/notes) 서버가 비공개 사본(public.note_backups)에 처음 버전과 내용 해시를 저장합니다.
//   이 사본이 "침해 전에 검증한 자료 사본"입니다. 수정·삭제는 사본을 바꾸지 않습니다.
// - POST /api/restore/notes/:id 는 검증된 사용자 ID가 사본의 소유자와 같을 때만, 그 한 건만 사본으로 되돌립니다.
//   1) 사본을 다시 읽어 ID·소유자·내용으로 해시를 다시 계산해 저장된 해시와 대조(다르면 중단)
//   2) 현재 메모가 남아 있으면 소유자가 같은지 확인(다르면 중단), 없으면 같은 ID로 다시 만듦
//   3) 복구한 행을 다시 읽어 해시가 사본과 같은지 확인
//   4) 감사 기록(public.restore_audit)에 한 줄 추가(기존 감사 기록·다른 메모는 건드리지 않음)
// - 화면 메뉴·요청 본문의 owner_id·role 은 믿지 않습니다. 본문 내용·토큰은 로그에 남기지 않습니다.
import { UUID, authenticate, dbFailed, deny, markResource, send } from './notes-api.mjs';
import { noteHash } from './note-backup.mjs';

async function writeAudit(db, entry) {
  const { error } = await db.from('restore_audit').insert(entry);
  if (error) console.error('restore api: 감사 기록 실패', error.code ?? 'unknown');
}

// POST /api/restore/notes/:id
export async function handleRestoreNote(request, response, deps) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const rawId = Array.isArray(request.query?.id) ? request.query.id[0] : request.query?.id;
  const ctx = await authenticate(request, response, deps, { path: `/api/restore/notes/${typeof rawId === 'string' ? rawId : ''}` });
  if (!ctx) return;
  const { user, db } = ctx;

  if (typeof rawId !== 'string' || !UUID.test(rawId)) return deny(response, 404, 'BACKUP_NOT_FOUND', 'backup_missing');
  const id = rawId.toLowerCase();
  markResource(response, `note:${id}`);

  // 1) 사본 다시 읽기 + 소유자 확인(남의 사본은 있는지도 알리지 않음)
  const { data: backup, error: backupError } = await db.from('note_backups')
    .select('note_id, owner_id, title, content, content_sha256')
    .eq('note_id', id).eq('owner_id', user.userId).maybeSingle();
  if (backupError) return dbFailed(response, backupError);
  if (!backup) return deny(response, 404, 'BACKUP_NOT_FOUND', 'backup_missing');
  const source = { id: backup.note_id, owner_id: backup.owner_id, title: backup.title, content: backup.content };
  const sourceHash = noteHash(source);
  if (sourceHash !== backup.content_sha256) {
    await writeAudit(db, { note_id: id, owner_id: user.userId, before_sha256: null, after_sha256: null, result: 'backup_hash_mismatch' });
    return deny(response, 409, 'BACKUP_HASH_MISMATCH', 'backup_hash_mismatch', { message: '사본 해시가 맞지 않아 복구를 중단했습니다.' });
  }

  // 2) 현재 메모 확인 후 그 한 건만 되돌리기
  const { data: current, error: currentError } = await db.from('notes')
    .select('id, owner_id, title, content').eq('id', id).maybeSingle();
  if (currentError) return dbFailed(response, currentError);
  if (current && current.owner_id !== backup.owner_id) {
    await writeAudit(db, { note_id: id, owner_id: user.userId, before_sha256: null, after_sha256: null, result: 'owner_mismatch' });
    return deny(response, 409, 'RESTORE_OWNER_MISMATCH', 'owner_mismatch', { message: '현재 메모의 소유자가 사본과 달라 복구를 중단했습니다.' });
  }
  const beforeHash = current ? noteHash(current) : null;
  const write = current
    ? db.from('notes').update({ title: source.title, content: source.content, updated_at: new Date().toISOString() })
      .eq('id', id).eq('owner_id', backup.owner_id)
    : db.from('notes').insert({ id, owner_id: backup.owner_id, title: source.title, content: source.content });
  const { error: writeError } = await write;
  if (writeError) return dbFailed(response, writeError);

  // 3) 복구한 행을 다시 읽어 사본과 같은지 확인
  const { data: restored, error: readError } = await db.from('notes')
    .select('id, owner_id, title, content').eq('id', id).eq('owner_id', backup.owner_id).maybeSingle();
  if (readError) return dbFailed(response, readError);
  const afterHash = restored ? noteHash(restored) : null;

  // 4) 감사 기록 추가
  await writeAudit(db, { note_id: id, owner_id: user.userId, before_sha256: beforeHash, after_sha256: afterHash,
    result: afterHash === sourceHash ? (current ? 'restored_tampered' : 'restored_deleted') : 'verify_failed' });
  if (afterHash !== sourceHash) {
    return send(response, 500, { error: 'RESTORE_VERIFY_FAILED', reason: 'verify_failed' });
  }
  send(response, 200, { id, title: restored.title, body: restored.content });
}
