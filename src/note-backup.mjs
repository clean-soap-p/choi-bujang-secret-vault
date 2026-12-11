// 10단계: 메모 비공개 사본과 내용 해시(다른 모듈을 불러오지 않는 작은 도우미).
import { createHash } from 'node:crypto';

// 내용 해시: SQL(supabase/step10-restore.sql)과 같은 규칙으로 계산합니다.
// sha256( id | owner_id | 제목 바이트 수 | 제목 | 내용 )
export function noteHash({ id, owner_id: ownerId, title, content }) {
  const text = `${String(id).toLowerCase()}|${String(ownerId).toLowerCase()}|${Buffer.byteLength(title, 'utf8')}|${title}|${content}`;
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

// 메모를 만들 때 처음 버전을 비공개 사본으로 남깁니다(이미 있으면 그대로 둠).
export async function saveFirstBackup(db, row) {
  const backup = { note_id: row.id, owner_id: row.owner_id, title: row.title, content: row.content, content_sha256: noteHash(row) };
  const { error } = await db.from('note_backups').upsert(backup, { onConflict: 'note_id', ignoreDuplicates: true });
  if (error) console.error('restore api: 사본 저장 실패', error.code ?? 'unknown');
  return !error;
}
