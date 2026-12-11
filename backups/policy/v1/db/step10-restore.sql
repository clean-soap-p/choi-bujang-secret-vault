-- 10단계: 메모 비공개 사본(note_backups)과 복구 감사 기록(restore_audit)을 만들고,
-- 지금 있는 메모의 검증된 사본을 남깁니다. 기존 public.notes 의 내용은 바꾸지 않습니다.
-- SQL Editor에서 한 번 실행합니다. 다시 실행해도 기존 사본·감사 기록은 그대로 둡니다.

-- 1) 비공개 사본: 메모마다 처음(침해 전) 버전 하나와 내용 해시
create table if not exists public.note_backups (
  note_id        uuid primary key,
  owner_id       uuid not null,
  title          text not null,
  content        text not null,
  content_sha256 text not null,
  backed_up_at   timestamptz not null default now()
);

-- 2) 복구 감사 기록: 추가만 하고 지우지 않습니다
create table if not exists public.restore_audit (
  id            bigint generated always as identity primary key,
  note_id       uuid not null,
  owner_id      uuid not null,
  before_sha256 text,
  after_sha256  text,
  result        text not null,
  restored_at   timestamptz not null default now()
);

-- 3) 공개 역할 직접 권한 없음, 서버 함수만 접근(감사 기록은 추가·조회만)
alter table public.note_backups enable row level security;
alter table public.restore_audit enable row level security;
revoke all on table public.note_backups, public.restore_audit from public, anon, authenticated;
grant select, insert on table public.note_backups to service_role;
grant select, insert on table public.restore_audit to service_role;

-- 4) 지금 있는 메모의 사본 + 해시(서버 코드 noteHash 와 같은 규칙)
--    sha256( id | owner_id | 제목 바이트 수 | 제목 | 내용 )
insert into public.note_backups (note_id, owner_id, title, content, content_sha256)
select n.id, n.owner_id, n.title, n.content,
       encode(sha256(convert_to(
         n.id::text || '|' || n.owner_id::text || '|' || octet_length(n.title)::text || '|' || n.title || '|' || n.content,
         'UTF8')), 'hex')
from public.notes n
where n.owner_id is not null
on conflict (note_id) do nothing;

-- 확인: B 계정 메모의 사본(복원 대상) — 현재 메모 해시와 사본 해시가 같아야 합니다(same_now = true)
select b.note_id, u.email as owner_email, b.title,
       b.content_sha256 = encode(sha256(convert_to(
         n.id::text || '|' || n.owner_id::text || '|' || octet_length(n.title)::text || '|' || n.title || '|' || n.content,
         'UTF8')), 'hex') as same_now,
       (select count(*) from public.note_backups) as backup_count,
       has_table_privilege('anon', 'public.note_backups', 'select') as anon_backups,
       has_table_privilege('authenticated', 'public.note_backups', 'select') as auth_backups
from public.note_backups b
join auth.users u on u.id = b.owner_id
left join public.notes n on n.id = b.note_id
where u.email = 'vault-b@example.com';
