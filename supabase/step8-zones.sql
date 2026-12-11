-- 8단계: 반 공지 구역과 강사 권한 목록을 만듭니다. 기존 public.notes는 건드리지 않습니다.
-- SQL Editor에서 한 번 실행합니다. 다시 실행해도 안전합니다. 실제 개인정보는 넣지 않습니다.

-- 1) 반 공지(읽기 전용 구역). 수정은 서버 관리 경로에서 강사만.
create table if not exists public.notices (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) 저장된 강사 권한. 서버가 검증한 사용자 ID가 여기 있어야 공지를 관리할 수 있습니다.
--    지금은 비워 둡니다(학생 시험 계정 A·B는 강사가 아님).
create table if not exists public.instructors (
  user_id    uuid primary key,
  created_at timestamptz not null default now()
);

-- 3) 5단계와 같은 원칙: 공개 역할의 직접 권한은 없고, 서버 함수(service_role)만 접근
alter table public.notices enable row level security;
alter table public.instructors enable row level security;
revoke all on table public.notices, public.instructors from public, anon, authenticated;
grant select, insert, update, delete on table public.notices to service_role;
grant select on table public.instructors to service_role;

-- 4) 공개해도 되는 가상 공지 한 건
insert into public.notices (title, body)
select '이번 주 실습 안내', '가상 공지: 금요일까지 단계 과제를 제출합니다.'
where not exists (select 1 from public.notices);

-- 확인 (기대값: notice_count ≥ 1, instructor_count = 0, anon·authenticated 권한 false, server_can_read true)
select
  (select count(*) from public.notices)                                         as notice_count,
  (select count(*) from public.instructors)                                     as instructor_count,
  has_table_privilege('anon', 'public.notices', 'select')                       as anon_notices,
  has_table_privilege('authenticated', 'public.notices', 'select')              as auth_notices,
  has_table_privilege('authenticated', 'public.instructors', 'select')          as auth_instructors,
  has_table_privilege('service_role', 'public.notices', 'select')               as server_can_read;
