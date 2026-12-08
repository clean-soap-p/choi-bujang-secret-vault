-- 4단계 제작 1: 기존 가상 메모 네 건을 A 소유로 연결하고, B 소유의 공개 가능한 시험 메모 한 건을 넣습니다.
-- A·B의 ID는 이메일로 auth.users에서 찾습니다(실습용 가짜 이메일). API와 권한 정책은 이 파일에서 바꾸지 않습니다.
-- SQL Editor에서 한 번 실행합니다. 다시 실행해도 B 메모가 두 번 들어가지 않습니다.

do $$
declare
  a_id uuid := (select id from auth.users where email = 'vault-a@example.com');
  b_id uuid := (select id from auth.users where email = 'vault-b@example.com');
begin
  if a_id is null or b_id is null then
    raise exception 'A 또는 B 계정을 auth.users에서 찾지 못했습니다. 이메일을 확인하세요.';
  end if;

  -- 소유자가 비어 있는 기존 가상 메모(2단계에서 옮긴 네 건)를 A에게 연결
  update public.notes set owner_id = a_id, updated_at = now()
  where owner_id is null;

  -- B 소유 시험 메모 한 건(공개해도 되는 가상 문장)
  insert into public.notes (owner_id, title, content)
  select b_id, 'B의 시험 메모', 'B 계정 소유 확인용 가상 메모'
  where not exists (select 1 from public.notes where owner_id = b_id and title = 'B의 시험 메모');
end $$;

-- 확인: 메모마다 소유자 이메일이 보여야 합니다(A 네 건, B 한 건, 소유자 없음 0건)
-- (3단계 심판 점검이 남긴 메모가 있으면 '심판 등 외부 신원'으로 따로 보입니다)
select case when n.owner_id is null then '(소유자 없음)'
            when u.email is null then '(심판 등 외부 신원)'
            else u.email end as owner,
       count(*) as note_count
from public.notes n
left join auth.users u on u.id = n.owner_id
group by 1
order by 1;
