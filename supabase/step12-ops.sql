-- 12단계: 탈환 작전실용 서버 기록(ops_events). 보호 API가 응답할 때마다 한 줄씩 남깁니다.
-- 담는 것: 요청 ID · 시각 · 메서드 · 경로 모양 · 응답 코드 · 짧은 사유 코드 · (로그인했다면) 서버가 검증한 사용자 ID · 기기 ID
-- 담지 않는 것: 토큰 · 서명 · 메모 제목/본문 · 이메일 · IP. 공개 역할은 읽지도 쓰지도 못하고 서버 함수만 씁니다.
-- SQL Editor 새 탭에서 한 번 실행합니다. 다시 실행해도 기존 기록은 그대로 둡니다.
create table if not exists public.ops_events (
  id         bigint generated always as identity primary key,
  request_id uuid not null unique,
  at         timestamptz not null default now(),
  owner_id   uuid,
  device_id  text,
  method     text not null,
  route      text not null,
  status     integer not null,
  reason     text not null
);
create index if not exists ops_events_owner_at_idx on public.ops_events (owner_id, at desc);
create index if not exists ops_events_at_idx on public.ops_events (at desc);

alter table public.ops_events enable row level security;
revoke all on table public.ops_events from public, anon, authenticated;
grant select, insert on table public.ops_events to service_role;

-- 확인(같은 탭에서 실행하지 말고 새 탭에서): 표가 있고 공개 역할 권한이 없으면 true, false, false
-- select to_regclass('public.ops_events') is not null as table_ready,
--        has_table_privilege('anon', 'public.ops_events', 'select') as anon_select,
--        has_table_privilege('authenticated', 'public.ops_events', 'select') as auth_select;
