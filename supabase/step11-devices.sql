-- 11단계: 기기 승인 표(devices)와 서명 1회용 번호 표(device_nonces).
-- SQL Editor에서 한 번 실행합니다. 다시 실행해도 안전합니다. 개인키는 서버에 오지 않으며 공개키만 저장합니다.

create table if not exists public.devices (
  id          text primary key check (id ~ '^[0-9a-f]{16}$'),   -- 공개키 지문 앞 16자리
  owner_id    uuid not null,                                      -- 서버가 검증한 로그인 사용자
  public_jwk  jsonb not null,                                     -- EC P-256 공개키(JWK)
  status      text not null default 'pending' check (status in ('pending', 'approved', 'revoked')),
  label       text not null default '',
  created_at  timestamptz not null default now(),
  approved_at timestamptz,
  expires_at  timestamptz
);
create index if not exists devices_owner_idx on public.devices (owner_id);

create table if not exists public.device_nonces (
  device_id  text not null,
  nonce      text not null,
  created_at timestamptz not null default now(),
  primary key (device_id, nonce)
);

alter table public.devices enable row level security;
alter table public.device_nonces enable row level security;
revoke all on table public.devices, public.device_nonces from public, anon, authenticated;
grant select, insert, update on table public.devices to service_role;
grant select, insert, delete on table public.device_nonces to service_role;

-- 확인 (기대값: anon_devices = false, auth_devices = false, server_devices = true)
select has_table_privilege('anon', 'public.devices', 'select')          as anon_devices,
       has_table_privilege('authenticated', 'public.devices', 'select') as auth_devices,
       has_table_privilege('service_role', 'public.devices', 'select')  as server_devices;

-- ── 승인(서버 관리자 조치) ── 화면에서 승인 요청을 보낸 뒤, 화면에 보이는 기기 ID로 실행합니다.
-- update public.devices
--    set status = 'approved', approved_at = now(), expires_at = now() + interval '12 hours'
--  where id = '<기기 ID>' and status = 'pending';
-- 승인 대기 목록 보기:
-- select d.id, u.email, d.status, d.created_at from public.devices d join auth.users u on u.id = d.owner_id order by d.created_at desc;
-- 승인 취소:
-- update public.devices set status = 'revoked' where id = '<기기 ID>';
