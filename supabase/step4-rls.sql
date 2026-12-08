-- 4단계 제작 3: public.notes 한 테이블에만 RLS와 최소 권한을 적용합니다. 다른 테이블은 건드리지 않습니다.
-- 실행 순서: (1) 적용 전 확인 쿼리를 따로 실행해 결과를 기록 → (2) 적용 + 적용 후 확인을 실행해 비교.
-- 앱 API는 서버 전용 역할(service_role)로 접속하므로 RLS를 우회하고, 서버 코드의 소유자 검사가 막습니다.
-- 이 RLS는 누군가 Data API에 직접 접속할 때를 위한 두 번째 방어선입니다.

-- ── (1) 적용 전 확인 ── (아래 "확인 쿼리"만 먼저 실행)

-- ── (2) 적용 ─────────────────────────────────────────────────────────────
alter table public.notes enable row level security;

revoke all on table public.notes from public, anon, authenticated;
grant select, insert, update, delete on table public.notes to authenticated;

drop policy if exists notes_select_own on public.notes;
drop policy if exists notes_insert_own on public.notes;
drop policy if exists notes_update_own on public.notes;
drop policy if exists notes_delete_own on public.notes;

create policy notes_select_own on public.notes
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy notes_insert_own on public.notes
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy notes_update_own on public.notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy notes_delete_own on public.notes
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- ── 확인 쿼리 (적용 전·후 같은 쿼리) ─────────────────────────────────────
-- 기대값(적용 후): anon      → 모두 false, granted 비어 있음
--                  authenticated → select·insert·update·delete true, truncate·references·trigger false,
--                                  granted = DELETE,INSERT,SELECT,UPDATE, policies = 4
select r.role,
  has_table_privilege(r.role, 'public.notes', 'select')     as sel,
  has_table_privilege(r.role, 'public.notes', 'insert')     as ins,
  has_table_privilege(r.role, 'public.notes', 'update')     as upd,
  has_table_privilege(r.role, 'public.notes', 'delete')     as del,
  has_table_privilege(r.role, 'public.notes', 'truncate')   as trunc,
  has_table_privilege(r.role, 'public.notes', 'references') as refs,
  has_table_privilege(r.role, 'public.notes', 'trigger')    as trig,
  (select string_agg(g.privilege_type, ',' order by g.privilege_type)
     from information_schema.role_table_grants g
    where g.table_schema = 'public' and g.table_name = 'notes' and g.grantee = r.role) as granted,
  (select count(*) from pg_policies p
    where p.schemaname = 'public' and p.tablename = 'notes' and r.role = any (p.roles)) as policies,
  (select relrowsecurity from pg_class where oid = 'public.notes'::regclass) as rls_enabled
from (values ('anon'), ('authenticated')) as r(role);
