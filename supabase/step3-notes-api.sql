-- 3단계: 메모 API가 {id(UUID), title, body} 모양으로 추가·조회·수정·삭제할 수 있게 테이블을 바꿉니다.
-- 2단계 SQL(public.notes 생성·RLS·가상 메모 네 건)을 이미 실행한 프로젝트에서 SQL Editor로 한 번 실행합니다.
-- 다시 실행해도 안전하게 만들었습니다. 메모 문장은 이 파일에 없습니다.

-- 1) id를 bigint 번호에서 UUID로 바꿉니다(기존 네 건에는 새 UUID가 채워집니다).
do $$
begin
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'notes' and column_name = 'id') <> 'uuid' then
    alter table public.notes drop column id;                 -- 기본키·번호 생성기도 함께 사라집니다
    alter table public.notes add column id uuid not null default gen_random_uuid();
    alter table public.notes add primary key (id);
  end if;
end $$;

-- 2) 수정 시각과 소유자 조회용 색인
alter table public.notes add column if not exists updated_at timestamptz not null default now();
create index if not exists notes_owner_id_idx on public.notes (owner_id);

-- 3) 권한: 공개 역할은 계속 막고, 서버 전용 역할만 읽기·쓰기
alter table public.notes enable row level security;
revoke all on table public.notes from anon, authenticated;
grant select, insert, update, delete on table public.notes to service_role;

-- 확인 (기대값: id_type = uuid, rls_enabled = true, anon_can_read = false,
--        authenticated_can_read = false, server_can_write = true, foreign_keys = 0, note_count ≥ 4)
select
  (select data_type from information_schema.columns
    where table_schema = 'public' and table_name = 'notes' and column_name = 'id') as id_type,
  (select relrowsecurity from pg_class where oid = 'public.notes'::regclass)    as rls_enabled,
  has_table_privilege('anon', 'public.notes', 'select')                        as anon_can_read,
  has_table_privilege('authenticated', 'public.notes', 'select')               as authenticated_can_read,
  has_table_privilege('service_role', 'public.notes', 'insert, update, delete') as server_can_write,
  (select count(*) from pg_constraint
    where conrelid = 'public.notes'::regclass and contype = 'f')                as foreign_keys,
  (select count(*) from public.notes)                                           as note_count;
