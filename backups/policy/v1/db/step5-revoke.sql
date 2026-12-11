-- 5단계 제작 2: 학습용 메모 테이블(public.notes)에 대한 PUBLIC·anon·authenticated의 직접 권한을 모두 거둡니다.
-- 이후 메모 읽기·추가·수정·삭제는 Vercel 서버 함수(service_role 키 + 로그인·소유자 검사)로만 가능합니다.
-- 다른 테이블은 건드리지 않습니다. 실행 순서: (1) 확인 쿼리만 실행해 적용 전 기록 → (2) 적용 → (3) 확인 쿼리 다시 실행.

-- ── (2) 적용 ──────────────────────────────────────────────────────────────
revoke all on table public.notes from public, anon, authenticated;
grant select, insert, update, delete on table public.notes to service_role;  -- 서버 함수용 권한은 유지
alter table public.notes enable row level security;                         -- RLS와 4단계 정책은 그대로 둠(이중 안전장치)

-- ── 확인 쿼리 (적용 전·후 같은 쿼리) ─────────────────────────────────────
-- 기대값(적용 후): anon·authenticated → 모두 false, granted 비어 있음
--                  service_role → sel·ins·upd·del true
select r.role,
  has_table_privilege(r.role, 'public.notes', 'select') as sel,
  has_table_privilege(r.role, 'public.notes', 'insert') as ins,
  has_table_privilege(r.role, 'public.notes', 'update') as upd,
  has_table_privilege(r.role, 'public.notes', 'delete') as del,
  (select string_agg(g.privilege_type, ',' order by g.privilege_type)
     from information_schema.role_table_grants g
    where g.table_schema = 'public' and g.table_name = 'notes' and g.grantee = r.role) as granted,
  (select relrowsecurity from pg_class where oid = 'public.notes'::regclass) as rls_enabled
from (values ('anon'), ('authenticated'), ('service_role')) as r(role);
