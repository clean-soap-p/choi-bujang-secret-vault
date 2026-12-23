# BYTE BACK 방어전 시작 틀 R5

## 4차 방어전: 보안 Agent 「케셰브」 (13단계~)

> 실행 방법·구성도·오류 대응은 학생 실행 설명서 [`on-client/docs/STUDENT_RUNBOOK.md`](on-client/docs/STUDENT_RUNBOOK.md)를 보세요.

- 4차부터는 저장소 맨 위의 `on-client/` 폴더(ALEPH 제공 시작 틀 0.2.22)에서 진행합니다. 1~12단계 파일은 그대로 둡니다.
- 학생이 고치는 파일은 `on-client/student/extension.mjs` 하나입니다. 제공 파일(`on-client/public/app.js`, `on-client/src/` 아래)은 고치지 않습니다.
- 실행(내 PC): `on-client` 폴더에서 `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1` → 브라우저에서 `http://127.0.0.1:5189`. 예제 자료로만 볼 때는 `node src/server.mjs --demo`.
- 제출: 저장소 주소와 40자리 커밋 번호. 서버의 AI가 그 커밋의 코드 원문을 읽고 판정하며, 코드를 실행해 인증하지 않습니다.

### 13단계 「세 메뉴와 로그인·기기 상태」 — `renderIdentity`

- `renderIdentity({ me, devices, sessions })`가 호출될 때마다 새 DOM 요소 하나를 `createElement`·`textContent`로 만들어 돌려줍니다(innerHTML 없음). 이전 값을 보관하지 않으므로 다시 불러오면 새 값으로 바뀌고, 오류일 때 이전 사용자 이름이 남지 않습니다.
- me·devices·sessions 각각 `loading`(불러오는 중) / `ok` / `error`(「연결 실패: 」 + 서버 message)를 따로 처리하고, 상태와 관계없이 전달받은 mode를 「자료 출처: 예제 자료 / 연결 없음 / 확인 불가 / 실제 서버 연결」로 함께 표시합니다.
- 기기 compliant=보안 기준 충족, noncompliant=[주의] 보안 기준 미충족, unknown=확인 불가. 세션 active=활성, expired=[주의] 만료, revoked=[주의] 철회됨, unknown=확인 불가. 알 수 없는 값은 정상으로 바꾸지 않고 확인 불가로 표시하며, 현재 기기·세션이 정상이 아니면 확인 안내를 덧붙입니다.
- 직접 확인한 것(예제 모드, 1300px 브라우저): 보호 현황 학생 칸에 사용자·기기·세션 표시, 「다시 불러오기」 뒤 새로 그려짐, 앱 서버를 끈 뒤 다시 불러오면 「연결 실패」가 보이고 옛 사용자 이름이 사라짐, 세 메뉴를 마우스와 키보드(방향키·Enter)로 이동. 실제 회사 서버 연결은 하지 않았습니다(연결 없음).

### 14단계 「업무 앱과 접속 판정·상태」 — `renderDecision`

- `renderDecision({ status, mode, data?, error?, appId })`: idle(「앱을 골라 접속을 요청하세요」) / loading(「판정 확인 중」) / ok / error 를 먼저 나눕니다. renderIdentity 는 그대로입니다.
- ok 판정은 한국어 뜻과 원래 값을 함께 적습니다: 허용(allow)·거부(deny)·추가 확인 필요(challenge)·확인 불가(unknown). 목록에 없는 값은 확인 불가(unknown)로 처리하고 받은 값을 알려 줍니다. 판정 이유(reason)와 판정 시각(checkedAt, 한국 시각 + 원본)을 함께 표시합니다.
- allow 는 「정책상 허용, 실제 접속 성공 보장 아님」, challenge 는 「이 앱이 확인 절차를 대신 수행하지 않음」, unknown 은 「허용되지 않은 것으로 보고 접속하지 마세요」를 덧붙입니다.
- error 는 「요청 실패: 」 + error.message 와 「접근 거부 판정이 아니며, 허용된 것도 아닙니다」를 보여 줘 거부 판정·허용과 구분합니다.
- 직접 확인한 것(예제 모드): 업무 앱 세 개를 키보드(Tab·Enter)로 골라 요청 → 허용(allow)·거부(deny)·추가 확인 필요(challenge)와 이유·시각 표시, 앱 서버를 끈 뒤 요청 → 「요청 실패」 표시. 정책·인증 정보는 바꾸지 않았고, unknown 판정은 예제 서버가 돌려주지 않아 코드와 모의 입력으로만 점검했습니다.

### 15단계 「접속 기록과 기존 XDR 사건」 — `renderEvents`

- `renderEvents({ status, mode, data?, error? })`: 받은 배열을 복사해 at 기준 최신순으로 정렬합니다(원본·서버 데이터는 바꾸지 않고 서버에 다시 묻지 않음). 행마다 `data-student-event-id`와 사건 ID·발생 시각(한국 시각 + 원본)·종류(접속(access) / XDR 경보(xdr))·앱(appId, 없으면 「앱 확인 불가(appId 없음)」)·요약을 글자로 적습니다.
- 필터 선택 상자 세 개(접근 가능한 이름 「기록 종류」「업무 앱」「접속 상태」, 전체 값 all, 나머지는 원래 kind·appId·state.access 값)로 받은 배열 안에서만 거르고, 「표시 n건 / 받은 기록 m건」을 보여 줍니다.
- 행마다 「<event.id> 상세」 버튼 → `data-student-event-detail` 영역에 사건 ID·appId·evidence(id·text)·rules(id·text)·state 의 access·session·device 세 값을 원래 값과 한국어로 따로 표시합니다. unknown 은 「확인 불가(unknown)」. supportedActions 가 비어 있으면 조치 버튼을 만들지 않습니다.
- 빈 배열은 「표시할 기록이 없습니다」, 실패는 「기록을 불러오지 못했습니다: 」 + message(CONTRACT_MISMATCH 등은 「(확인 불가)」)로 서로 다르게 보이고, 새 입력이 올 때마다(같은 ID의 기록이 다시 와도) 상세 선택을 먼저 초기화해 상세는 버튼을 다시 눌러야 열리고, 불러오는 중·실패일 때 이전 목록을 지웁니다. 화면은 textContent 로만 그려 `<b>` 같은 글자도 그대로 보입니다.
- 직접 확인한 것(예제 모드): 보안 기록 메뉴에서 목록·필터·「event-01 상세」(세 상태 따로) 표시, 다시 불러오기 뒤 옛 상세 사라짐. 여러 건 정렬·필터 적용/해제 건수·빈 목록·실패·CONTRACT_MISMATCH 는 예제 서버가 한 건만 주므로 같은 화면에서 모의 입력으로 점검했습니다. 본인의 최근 40건 범위이며 전체 직원 이력·실시간 탐지가 아닙니다.

### 16단계 「알림·기기·세션·설정·오류·빈 화면」 — `renderStatus` + 15단계 상세의 미지원 조치

- `renderStatus({ devices, sessions, notifications, diagnostics, mode })`: 기기·세션·도움정보를 각각 불러오는 중 / 빈 목록(「등록된 기기가 없습니다」「현재 연결 없음」) / 실패(무엇을 불러오지 못했는지 + message + 코드, 시간 초과면 「(시간 초과)」)로 나눠 보여 줍니다. 기기는 label·status, 세션은 id·status 를 원래 값과 함께 적고, 세션은 「지금 검증된 연결 한 개, 지난 세션 목록 아님」을 밝힙니다.
- 실패에는 「다시 시도는 위쪽 「다시 불러오기」 버튼을 직접 누르세요. 자동으로 다시 요청하지 않습니다」를 붙입니다. 학생 코드는 자동 재요청을 하지 않고, 다시 불러와 성공하면 새 입력으로 다시 그려 이전 실패 안내가 사라집니다.
- notifications 는 항목마다 자료 이름(resource)·안전한 code·message 를 적고, 없으면 「주의할 알림이 없습니다」.
- 도움정보: 제공 화면이 조회해 전달한 diagnostics 에서 requestId·component·version·checkedAt·engine.mode·engine.code 여섯 값만 표시합니다(학생 코드는 /api/diagnostics 를 직접 부르지 않음). 학생 상태 칸 안의 「도움정보 복사」 버튼을 누를 때만 그 여섯 값만 클립보드에 복사합니다.
- 15단계 상세(`data-student-event-detail`) 안: supportedActions 가 비어 있으면 버튼을 만들지 않고, 조치가 넘어온 경우에만 「<action> 미지원」 비활성 버튼과 「조치 실행 연결은 준비 중이며, 눌러도 요청을 보내지 않습니다」 안내를 둡니다. 조치 요청(POST)은 보내지 않습니다.
- 직접 확인한 것(예제 모드): 실제 학생 상태 칸의 알림·기기·세션·도움정보 표시, 도움정보 불러오기 뒤 여섯 값 표시, 4초 동안 자동 요청 없음, 앱 서버를 끈 뒤 다시 불러오기 → 실패와 다시 시도 안내, 서버를 다시 켜고 다시 불러오기 → 실패 안내 사라짐. 빈 목록·시간 초과·비밀값이 섞인 진단 입력(화면·복사본에 비밀값 없음)·미지원 조치 버튼(비활성)·빈 조치 목록(버튼 없음)은 모의 입력으로 점검했습니다.

### 17단계 「알레프게이트 AI 연결」 — `renderAiConnection` + `renderExplanation` 기초

- `renderAiConnection({ status, mode, data?, error?, checkedAt, explanationAccepted })`: idle(「AI 연결 점검 전」) / loading(「AI 연결 점검 중」) / ok / error 를 나눕니다. ok 는 audienceAuthorization 을 「시험 연결 점검(test)」·「앱 권한 확인 후 점검(verified)」으로 적고 응답 모델 수와 점검 시각을 함께 보여 주며, 「연결만 점검했습니다. 사건 설명은 아직 실행하지 않았습니다」를 분명히 적습니다(모델 목록 응답을 사건 설명으로 쓰지 않음).
- error 는 안전한 code·message 와 함께 원인을 나눠 안내합니다: 권한 준비 중·확인 불가(담당자에게 계정·앱 권한 확인 요청, 학생 잘못이 아닐 수 있음) / 인증 필요·실패 / 접근 제한 / 반 사용량·이용 한도 / 이용 시간 아님 / 요청 제한·시간 초과·네트워크(잠시 뒤 직접 다시 점검) / 취소됨(이전 결과는 현재 결과가 아님) / 쓸 수 있는 모델 없음. 열쇠·토큰처럼 보이는 메시지는 표시하지 않습니다.
- 호출마다 새 DOM 을 만들어 현재 입력만 보여 줍니다. 다시 점검해 성공하면 이전 오류 안내가 사라지고, idle 이 다시 오면(계정 연결을 다시 하는 경우) 「AI 연결 점검 전」으로 돌아갑니다. 자동 재점검은 없고 다시 점검은 사용자가 「현재 API 연결 점검」을 직접 누릅니다.
- `renderExplanation({ event, explanation, checkedAt })` 기초: ok 일 때만 바깥 요소에 `data-student-explanation-event`(event.id)를 붙이고 사건 ID 와 explanation.data.summary 를 보여 줍니다. 실패면 안전한 code·message 와 「기록은 그대로」를 적고 그 속성을 붙이지 않습니다. 18단계에서 넓힙니다.
- 역할 구분: Workbench 수업용 AI(코드 작성 도우미) · 앱 안의 AI 설명 기능(앱 서버를 거쳐 사건 근거를 설명) · ALEPH 공식 판정 AI(제출 커밋의 코드를 읽고 판정)는 서로 다릅니다. API 키를 복사하거나 임의 모델·대체 연결을 추가하지 않았습니다.
- 직접 확인한 것(예제 모드): 학생 AI 칸의 「AI 연결 점검 전」 표시, 「AI 연결 점검」을 눌렀을 때 실제 응답 ON_AI_PROVISIONING_PENDING 이 「권한 준비 중·확인 불가 — 학생 잘못이 아닐 수 있음」과 「사건 설명은 실행되지 않았습니다」로 표시됨. verified/test 성공·나머지 오류 코드·취소·설명 성공/실패는 모의 입력으로 점검했습니다. 실제 계정 연결·AI 승인은 운영 측 권한 준비가 필요해 확인하지 못했습니다(미확인).

### 18단계 「근거가 있는 AI 사건 설명」 — `renderExplanation` 완성

- 상태별 표시: 실패(error)는 event 가 null 이어도 「AI 설명 실패: [code] message」와 실패 이유(ON_AI_INVALID_OUTPUT → 근거 부족·불일치, ON_AI_INVALID_INPUT → 근거 부족, 그 밖은 17단계 원인 분류)를 먼저 보여 주고 「기록은 그대로이며 과제 실패가 아님」을 적습니다. 오류 없이 event 가 없으면 「보안 기록에서 기록을 먼저 고르세요」, loading 은 「설명 요청 중」입니다.
- 성공(ok)일 때만 바깥 요소에 `data-student-explanation-event`=event.id 를 붙이고 사건 ID, 「AI 설명(참고용)」 요약, 인용한 근거(「근거 ID — 근거 글」, event.evidence 에서 찾음), 규칙(「규칙 ID — 규칙 글」), 확인 불가 상태(접속·세션·기기별 「확인 불가(unknown)」, 없으면 「없음」), 조치 제안을 보여 줍니다.
- 제안: 비었으면 supportedActions 가 비었을 때 「연동 시스템이 지원하는 조치가 없어 제안이 없습니다(정상)」, 아니면 「AI가 제안한 조치가 없습니다」. 있으면 action·reason·근거 ID 와 「사람 확인이 필요하며 실행되지 않았습니다」를 적습니다. 실행 버튼은 만들지 않습니다.
- 학생 함수도 현재 event 와 다시 대조합니다: 이 기록에 없는 근거 ID·근거 누락·중복, 지원하지 않는 조치, 제안의 근거 불일치, executed:true·사람 확인 누락이면 「AI 설명을 쓸 수 없음: [code] 이유」만 보이고 요약 내용과 성공 표식은 붙이지 않습니다(없는 근거를 지어내지 않음). 다른 기록의 설명이 늦게 와도 근거 ID 가 맞지 않아 붙지 않습니다.
- 호출마다 새 DOM 을 만들어 다른 기록 선택·다시 불러오기·실패 때 이전 설명과 성공 속성이 남지 않습니다.
- 직접 확인한 것(예제 모드): 처음에는 「보안 기록에서 기록을 먼저 고르세요」, event-01 의 「AI 설명 요청」을 누르면 실제 응답 ON_AI_PROVISIONING_PENDING 이 실패 이유·대상 기록과 함께 표시되고 성공 속성이 없으며 학생 보안 기록 목록은 그대로 동작함. 성공(근거·규칙·확인 불가·제안 있음/없음)과 근거 불일치·누락·executed:true·미지원 조치·event 없는 실패는 모의 입력으로 점검했습니다. 실제 AI 설명 성공은 운영 측 권한 준비가 필요해 확인하지 못했습니다(미확인, 유료 요청을 반복하지 않음).

### 19단계 「AI 조치 제안과 기존 서버 처리 결과」 — `renderAction`

- 입력 `{ status, event, actionId, target, receipt, observation, message, confirmationExpiresAt?, error? }` 의 status 마다 뜻이 다른 문장을 원래 값과 함께 보여 줍니다: idle=아직 미실행, loading=조치 준비 또는 결과 조회 중, prepared=준비됨·미실행(확인 기한 함께), executing=서버에 전달 중·결과 없음·완료 아님, pending=서버 접수·처리 중(ACK 는 효과가 아님)·완료 아님, succeeded=효과 확인, denied=거절, failed=실패, unknown=결과 불명(성공·효과 없음으로 판단 금지, 결과만 재조회), expired=확인 기한 지남·다시 준비, error=요청 처리 안 됨과 안전한 error.code·message.
- 「효과 확인(succeeded)」은 status 가 succeeded 이고 observation.effectApplied===true·관측 시각이 있으며 영수증의 사건·조치가 현재 사건·조치와 같을 때만 보여 주고, 관측 시각·「effectApplied: true」·receiptId 를 함께 적습니다. 조건이 하나라도 맞지 않으면 결과 불명으로 처리합니다. 알 수 없는 status 도 결과 불명입니다.
- 받은 범위의 event.id·근거 ID·actionId·target.id·target.generation·requestId·receiptId·version 만 글자로 보여 주고 없는 값은 만들지 않습니다. 바깥 요소에 `data-student-action-event`(event.id), `data-student-action-request`(receipt.requestId, 현재 의도와 맞을 때만)를 붙입니다.
- 중복 방지: receipt.replayed 이면 「같은 요청 ID로 이미 접수된 요청의 결과이며 한 번 더 집행하지 않았음」, superseded 이면 「이전 조회는 최신 결과를 대신하지 않음」을 적고, 진행 중·불명 상태에서는 같은 조치를 다시 집행하지 말고 「원천 결과만 재조회」를 쓰라고 안내합니다.
- 버튼·POST 요청·확인 티켓을 만들지 않습니다. 「대상과 조치를 확인했으며 집행합니다」·「원천 결과만 재조회」·「조치 화면 취소」는 제공 화면 버튼을 쓰도록 안내하고, 조치 화면 취소는 이미 전달된 효과를 되돌리지 않는다고 적습니다. 호출마다 새 DOM 을 만들어 새 입력이 오면 이전 대상·요청·결과가 남지 않습니다.
- 직접 확인한 것(예제 모드): 지금 기록에는 「조치 준비」 버튼이 0개이고 학생 칸에 「아직 미실행(idle)」과 지원 조치가 없어 버튼이 없는 것이 정상이라는 안내가 보임. 나머지 상태(prepared·executing·pending·succeeded·effectApplied:false·다른 사건의 영수증·denied·unknown+superseded·expired·error·알 수 없는 status)는 모의 입력으로 점검했습니다. 실제 집행은 시험 삼아 요청하지 않았고, 연동 시스템 집행기 연결과 실제 결과 재조회는 운영 측 준비 전이라 미확인(UNV)입니다.

### 20단계 「사용 라이브러리와 취약점 정보 대조」 — `renderVulnerabilities`

- 입력 `{ status, mode, data?, error? }`: idle 은 「조회 전」, loading 은 「조회 중」, error 는 「조회 실패: [code] message」와 「조회 실패는 취약점 없음이 아님, 직접 다시 조회」를 보여 줍니다. 호출마다 새 DOM 을 만들고 loading·error 에서는 표를 그리지 않아 이전 표가 현재 결과처럼 남지 않습니다(취소·늦은 응답은 제공 코드가 세대 번호로 버리고, 학생 함수는 현재 입력만 그림).
- ok 면 data.status 를 원래 값과 뜻으로 보여 줍니다: 모두 조회(complete) · 일부 조회 실패(partial) · 아직 조회 안 함(not_checked, 승인된 공개 조회 대상 없음) · 조회 준비 미완료(not_configured, 조회 대상 프로젝트 설정 필요·담당자 준비) · lock 파일 확인 불가(unverifiable). 미조회·확인 불가는 모두 「취약점 없음이 아님」을 적습니다.
- 전체 결과는 package-lock.json 과 설치된 node_modules 메타데이터를 대조한 값이며, 전달된 경우에만 code·lockfileVersion·lockfileHash·조회 제외 개수·checkedAt 을 보여 줍니다(패키지를 바꾸고 다시 조회하면 새 lockfileHash).
- 패키지 행마다 name·정확한 설치 version·status·source·checkedAt 과 취약점별 id·modified 를 보여 주고, 행 요소에 `data-student-package-name`·`data-student-package-version` 을 붙입니다. ^1.2.0 같은 범위 값은 설치 버전으로 쓰지 않고 「정확한 설치 버전 확인 불가」로 적으며 버전 속성을 붙이지 않습니다.
- known_vulnerabilities=알려진 항목 있음, none_found=조회 범위의 OSV 에 알려진 항목이 없다는 뜻(안전 보장 아님), unverifiable=조회 확인 불가. unverifiable 인데 vulnerabilities 가 있으면 「일부 확인·전체 조회 확인 불가」로 적고 받은 ID 를 지우지 않습니다.
- 의존성 버전을 바꾸거나 조회 대상·허용 패키지 설정을 바꾸지 않았습니다.
- 직접 확인한 것(예제 모드): 처음 「조회 전」, 보호 현황 「설치 패키지 조회」를 누르면 제공 칸과 같은 not_configured·PROJECT_NOT_CONFIGURED·조회 시각이 학생 칸에 보이고 「취약점 없음이 아님」이 적힘. complete/partial 행·범위 버전·unverifiable 부분 결과·not_checked·loading·취소 오류는 모의 입력으로 점검했습니다. 실제 package-lock.json 과의 버전 대조와 실제 OSV 조회는 허용 목록 준비 전이라 미확인입니다.

### 21단계 「학생용 실행 설명서와 시스템 구성도」 — 문서

- 학생 문서: [`on-client/docs/STUDENT_RUNBOOK.md`](on-client/docs/STUDENT_RUNBOOK.md) (제공 문서는 고치지 않음)
- 담은 내용: 목적·기능, 지원 환경과 버전(시작 틀 0.2.22, Node.js 24.19.0 기준·22~24 허용, 점검 환경 Node v22.23.5), 실제 폴더 구조, PowerShell 을 여는 위치(`on-client`), 실행 명령(`tools/start-alekov.ps1`, `-Demo`, `-Port`, `npm run demo`), 브라우저 주소 `http://127.0.0.1:5189/`, 정상 시작 신호, 종료(Ctrl+C)·재실행, 브라우저 → 로컬 앱 서버 → 접근 제어·XDR 엔진 / 계정 연결 / AI 게이트웨이 / 조치 처리 / OSV 구성도(Mermaid + 같은 내용의 ASCII + 표), 학생 함수 8개와 제공 코드 경계, 오류별 확인·복구 표, 실제 확인/모의 입력/미확인 구분표.
- 문서와 코드를 대조하다 찾은 버튼 이름 불일치를 함께 고침: 19단계 학생 칸 안내의 「연동 시스템 결과만 재조회」 → 실제 버튼 이름 「원천 결과만 재조회」, 18단계 기록의 「AI 설명」 → 「AI 설명 요청」.
- 미확인: Windows 학원 PC 에서 `start-alekov.ps1` 절차를 처음부터 따라 한 결과와 그 PC 의 Node.js 버전(문서에 미확인으로 표시).

### 22단계 「재현 가능한 최종 인수인계」 — 재현 기록

- 최종 인수인계·재현 기록: [`on-client/docs/RELEASE_RECORD.md`](on-client/docs/RELEASE_RECORD.md) — 버전 정보(재현 커밋 `d8f971f2b69ba40e6b6730818f47e8a5fe3ca5b1`, tree `ea681289c81e907120306b5dc86b4c7b28c1ed4c`, 브랜치 main), 재현 환경, 절차와 관찰 결과, 13~21단계 결과표(학원PC-demo/모의/실제 연결 구분), 지원 범위와 미해결 사항, 데이터 보존·백업·복원 계획, 시연·진술·원문 확인·실제 실행 구분.
- 학원 Windows PC 에서 원래 폴더를 보존한 채 GitHub 에서 새 폴더(`keshev-repro`)로 clone → 설치된 Node v26.14.0 은 실행 도구가 거부 → Node v24.19.0 을 그 창에서만 써서 `start-alekov.ps1 -Demo` 실행·브라우저 확인·종료·재실행(학생 진술, 캡처 근거).
- 이 커밋은 문서만 바꿉니다(RELEASE_RECORD 새 파일, STUDENT_RUNBOOK 의 재현 결과 반영, README). 실행 코드는 재현 커밋과 같습니다.
- 상태: **검증 중인 버전**. 실제 SDP 연결·AI 설명 성공·조치 실집행·OSV 실제 조회는 미완료이며, 22단계 통과는 원문 검토 기준 수료이지 운영 인증이 아닙니다.

---

## 12단계 기록 「탈환 작전실을 완성합니다」

### 탈환 작전실 화면 (제작 1)

- 로그인하고 **서버가 승인한 기기**로 자료실을 열면 메모 아래에 「탈환 작전실」이 나옵니다. 화면은 `GET /api/ops/summary`(`src/ops-api.mjs`, 로그인 + 승인된 기기 서명 필요)의 응답만 그립니다. 화면의 성공 문구는 통과 근거로 쓰지 않습니다.
- 묶음마다 서버가 붙인 `state`를 그대로 표시합니다. **실측**은 이 요청에서 서버가 실제로 읽거나 실행한 값이고, **미실행**은 이 자료실에서 실행하지 않은 항목(이유 함께 표시)입니다.
  - **판정기 규칙**: 서버 함수가 지금 `src/decider.mjs`를 가상 요청 5건(본인 메모 읽기 allow, 메모 전체 목록 deny, 반 공지 수정 deny, 미등록 기기 deny, 복합 이상 접속 step_up)으로 실행한 결과와 `RULE_IDS` 7개. 심판 판정이 아닙니다.
  - **탐지 사건**: 보호 API가 응답할 때마다 남기는 서버 기록 `public.ops_events`(`supabase/step12-ops.sql`) 가운데 내 계정의 최근 24시간 기록 수·허용/거부 수·사유별 수. 최근 10분 메모 조회 기록을 `src/detect.mjs`에 넣은 판정(observe / propose_revocation). 로그인 없는 거부 수(전체, 최근 10분)도 함께 보여 줍니다.
  - **회수 상태**: 서버 기기 표 `public.devices`의 내 기기 승인·대기·만료·취소 수. 기기 ID는 앞뒤 4자리만 보입니다. 탐지기의 회수 제안을 **신원 회수로 집행하는 것은 ALEPH SDP 엔진 경로라 이 자료실에서는 미실행**으로 표시합니다.
  - **복구 버전**: 배포 함수가 검증 사본 `backups/policy/v1/manifest.json`의 해시와 지금 배포된 판정기·허용 경로를 대조한 결과, 내 메모 사본 수(`note_backups`), 복구 감사 기록(`restore_audit`, 메모 ID는 가림). DB 정책 SQL 4개는 배포 함수에 없어서 미실행(내 PC에서 `npm run policy -- verify`).
  - **총공세 41종**: 심판이 실행하는 시험이라 항상 **미실행**. 통과로 표시하지 않습니다.
- 최근 서버 기록 40건(시각·메서드·경로 모양·응답 코드·사유 코드·요청 ID)을 가린 표로 보여 줍니다. 서버 기록과 응답에는 메모 제목·본문, 토큰, 서명, 이메일을 넣지 않습니다.
- 모든 보호 API 응답에 요청 ID 머리글 `X-Request-Id`를 붙이고 같은 ID로 `ops_events` 한 줄을 남깁니다(`src/ops-log.mjs`). 그래서 화면의 수치·요청 ID를 서버 기록과 그대로 대조할 수 있습니다.
- Vercel 무료 요금제의 서버 함수 12개 제한 때문에 기기 API 두 개를 `api/devices/[view].js` 하나로 합쳤습니다. 기기 등록 주소는 `POST /api/devices/register`로 바뀌었고, 상태 확인 `GET /api/devices/status`는 그대로입니다.

### 1~11단계 실측 시험표 (제작 2)

1. 작전실에서 「1~11단계 실측 시험 실행」을 누릅니다(A 계정 · 승인된 기기 기준).
2. 화면이 실제 API에 정상 요청 9건과 금지 요청 13건을 보냅니다. 시험용 가상 메모 하나를 추가 → 읽기 → 수정 → 첫 버전으로 복구 → 삭제하므로 기존 메모는 바뀌지 않습니다.
   - 정상(허용되어야 함): 내 메모 목록, 메모 추가·읽기·수정·삭제, 내 메모 복구, 반 공지 목록, 기기 승인 상태, 재전송 시험용 첫 요청.
   - 금지(거부되어야 함): 로그인 없음, 위조 토큰, 다른 계정(B) 메모 읽기, 본문으로 소유자 바꾸기, 반 공지 수정, 강사 전용 공지 추가, 기기 서명 없음, 서명 뒤 경로 변경, 서명 뒤 본문 변경, 같은 서명 재전송, 10분 전 서명, 로그인 없는 복구, 삭제한 메모 다시 읽기.
3. 표의 줄마다 단계 · 정상/금지 · 기대 결과 · **실제 API 결과(HTTP 코드 · 오류 코드 · 사유 코드)** · 일치 여부 · **요청 ID(응답 머리글)** · 확인 시각 · 서버 기록 대조를 적습니다. 시험이 끝나면 작전실 요약을 다시 불러와서 같은 요청 ID가 서버 기록에 있는지 「서버 기록」 칸에 표시합니다. 로그인 없는 거부는 사용자 기록이 아니라 「로그인 없는 거부 수」에 들어갑니다.
4. 이 화면에서 보내지 않은 시험은 **미실행**으로 남기고 통과로 세지 않습니다: B 계정에서의 교차 수정·삭제, 공개 키로 원본 직접 조회(내 PC `npm run bundle`에서 실행), 121건 폭주 조회, 회수된 신원 재전송(엔진 경로), **총공세 41종(심판 실행)**.
5. 「시험표 복사(탭 구분)」로 표를 복사해 엑셀이나 메모장에 붙여 증적으로 남깁니다.
6. 서버 기록 대조 SQL(SQL Editor 새 탭, 화면 숫자와 비교): `select status >= 400 as denied, reason, count(*) from public.ops_events where owner_id = (select id from auth.users where email = 'vault-a@example.com') and at > now() - interval '24 hours' group by 1, 2 order by 3 desc;`

### 구성 요소별 설치·실행·중지·복구 안내 (제작 3)

**기준 커밋**: 11단계 마지막 커밋 `57c1442`(Vercel Ready 확인)에서 이어 만든 「12단계 저장점」입니다. 제출 묶음의 `commit` 값이 심판이 검사한 커밋이고, 아래 안내는 그 커밋의 파일을 기준으로 합니다.

**출처 구분**

| 구분 | 내용 |
|---|---|
| 제공 엔진 (ALEPH SDP 엔진 사용) | 반 운영 엔진이 신원·기기·경로를 확인한 뒤 학생 판정기 `decide(request)`를 `aleph.decision.v1` 계약으로 부르고, 사건 전달·회수 제안 집행·심판 총공세를 맡습니다. 학생 저장소에는 엔진 코드가 없습니다. 계약 문서 `docs/DECIDER_REQUEST.md`·`docs/DETECT_EVENTS.md`도 제공 자료입니다. |
| 제공 시작 틀 | `src/verify-login.mjs`(로그인 토큰 검증, 수정 안 함), `scripts/bundle.mjs`·`decider-test.mjs`·`detect-test.mjs`·`fixture-7.mjs`·`xdr-run.mjs`, `package/`, `api/ai.js`·`api/threat-intel.js`(미구현 뼈대). `scripts/build-public.mjs`·`deployment-identity.mjs`는 단계 범위만 고쳤습니다. |
| 학생 작업 | 판정기 규칙 `src/decider.mjs`, 탐지 규칙 `src/detect.mjs`, 접속 앱(`public/` 화면·설치형 웹앱, `src/device-auth.mjs`, `src/devices-api.mjs`), 자료실 API(`src/notes-api.mjs`·`notices-api.mjs`·`restore-api.mjs`·`note-backup.mjs`·`auth-api.mjs`·`ops-api.mjs`·`ops-log.mjs`, `api/` 함수 파일), DB 정책 SQL `supabase/step*.sql`, 정책 백업 도구 `scripts/policy-backup.mjs`와 사본 `backups/policy/v1/`, 자기 점검 `src/attack-check.mjs`, XDR 모듈 `xdr/`. |

**비밀값**: 환경변수는 이름만 적습니다. Vercel(Production)에 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`(서버 전용 키), 내 PC 자기 점검에만 `SUPABASE_PUBLISHABLE_KEY`(공개 키). 값은 Vercel 비밀 입력란과 내 PC 환경변수에만 넣고 저장소·README·제출 묶음에는 넣지 않습니다(`npm run bundle`이 비밀값 모양을 검사하고 막습니다).

| 구성 요소 | 설치 | 실행 | 중지 | 복구 |
|---|---|---|---|---|
| 학생 판정기 `src/decider.mjs` | 저장소를 받아 `npm install` | `npm run decider:test`, `npm run fixture:7`(가상 요청 연습). 배포되면 ALEPH SDP 엔진이 `decide()`를 부르고, 작전실이 서버에서 가상 요청 5건으로 다시 실행 | 엔진 연결은 운영 측 몫. 학생 쪽은 Vercel에서 직전 Ready 배포로 되돌림 | `npm run policy -- verify` 통과 확인 → `restore`로 버전·바뀔 줄 확인 → `restore --yes`(10단계 순서 그대로) |
| 탐지 규칙 `src/detect.mjs` | 같음 | `npm run detect:test`. 작전실이 내 서버 기록(최근 10분 메모 조회)으로 판정 | 회수 제안 집행은 엔진 몫이라 자료실은 집행하지 않음. 잘못된 규칙은 직전 배포로 되돌림 | `git log -- src/detect.mjs`로 작동하던 커밋 확인 → `git checkout <커밋> -- src/detect.mjs` → `npm run detect:test` → 커밋·push(`reset --hard` 쓰지 않음) |
| 접속 앱 (`public/`, 기기 서명) | 배포 주소를 크롬으로 열고 「앱으로 설치」(바로가기일 뿐 승인 아님) | 로그인 → 「이 기기 승인 요청」 → 관리자 SQL 승인(`supabase/step11-devices.sql` 주석) → 「승인 상태 다시 확인」 | 「로그아웃」 또는 SQL `update public.devices set status='revoked' where id='<기기 ID>';` → 다음 요청에서 즉시 잠김 | 새로고침하면 새 기기 키가 생기므로 다시 승인 요청 → SQL 승인 |
| 자료실 (Vercel 서버 함수 + Supabase) | Vercel 프로젝트를 GitHub 저장소에 연결하고 위 환경변수 입력 → SQL Editor 새 탭마다 `supabase/` 파일 실행: step3 → step4-owners → step4-rls → step5-revoke → step8-zones → step10-restore → step11-devices → step12-ops (메모 넣기는 Git에 없는 `*.local.sql`) | `git push`하면 Vercel이 배포. Deployments에서 Ready 확인 | Vercel Deployments에서 직전 Ready 배포를 Production으로 되돌림, 급하면 모든 기기를 `revoked`로 바꿔 보호 자료를 닫음 | 메모: 작전실 시험 또는 `POST /api/restore/notes/:id`로 검증된 첫 버전 복구(10단계 절차). 코드: 직전 Ready 배포로 되돌린 뒤 원인 커밋만 고쳐 다시 push |

**재현 순서**

1. 저장소를 받아 `npm install` → `npm run decider:test` · `npm run detect:test` · `npm run policy -- verify`가 모두 통과하는지 확인합니다.
2. Supabase SQL Editor에서 위 SQL을 순서대로, 파일마다 새 탭에서 실행합니다.
3. Vercel에 환경변수 이름 2개를 넣고 배포합니다. Deployments가 Ready인지 확인합니다.
4. 시크릿 창에서 A로 로그인 → 기기 승인 요청 → SQL 승인 → 자료실과 탈환 작전실이 열리는지 확인합니다.
5. 작전실에서 「1~11단계 실측 시험 실행」 → 정상은 허용, 금지는 거부, 미실행은 미실행으로 남았는지, 요청 ID가 서버 기록과 맞는지 확인합니다.
6. 내 PC에서 `SUPABASE_PUBLISHABLE_KEY`를 넣고 `npm run bundle` → 요약 줄 `단계 12 · … · 직접 점검 19개`를 확인한 뒤 제출합니다.

---

## 11단계 기록 「나만의 접속 앱을 완성합니다」

### 설치형 웹앱 (제작 1)

- `public/manifest.webmanifest`(앱 이름 「최부장의 비밀창고 · 내 자료실」, `display: standalone`, 아이콘 192·512), `public/offline.html`(오프라인 안내), `public/sw.js`(화면 이동이 실패할 때만 오프라인 안내를 보여 주고 `/api/` 요청·자료는 절대 캐시하지 않음)를 붙였습니다. 따로 설치하는 접속 프로그램은 없습니다.
- 화면에 온라인/오프라인 상태, 「앱으로 설치」 버튼, **기기 승인 상태 배지**(승인 요청 전 · 승인 대기 · 승인됨(서버 확인) · 승인 취소됨)를 표시합니다. 설치했다는 표시만으로 기기 확인이 끝났다고 쓰지 않습니다(설치는 바로가기일 뿐).

### 기기 승인 흐름 (제작 2)

1. 페이지를 열면 브라우저가 **내보낼 수 없는(extractable:false) ECDSA P-256 기기 키**를 만들어 **메모리에만** 둡니다. 로그인 토큰도 메모리에만 둡니다. 로컬·세션 저장소, 색인 DB, 쿠키에는 키·토큰을 넣지 않습니다(5단계에서 쓰던 탭 저장소 보관도 없앴습니다). 그래서 새로고침하거나 탭을 닫으면 다시 로그인하고 승인받아야 합니다.
2. 로그인하면 자료실 대신 **기기 승인 화면**이 먼저 나옵니다. 승인 전에는 보호 자료를 요청하지도 표시하지도 않습니다.
3. 「이 기기 승인 요청」 → `POST /api/devices`(12단계부터 `POST /api/devices/register`)가 공개키와 그 키로 한 서명(개인키 보유 증명)을 받아 `public.devices`에 **`pending`으로만** 저장합니다. 버튼은 요청일 뿐 권한을 주지 않습니다.
4. 승인은 **서버 쪽 관리자 조치**로만 합니다: Supabase SQL Editor에서 `update public.devices set status='approved', approved_at=now(), expires_at=now()+interval '12 hours' where id='<화면의 기기 ID>' and status='pending';` (`supabase/step11-devices.sql` 아래쪽 주석).
5. 「승인 상태 다시 확인」 → `GET /api/devices/status`(서명 필요)가 `approved`라고 답할 때만 기존 자료실 화면을 엽니다. 승인이 취소·만료되면 다음 요청에서 바로 자료를 지우고 승인 화면으로 돌아갑니다.

### 보호 요청 서명 (서버 확인)

- 메모·반 공지·공지 관리·복구·기기 상태 API는 로그인 토큰과 함께 **승인된 기기의 서명**을 요구합니다(`src/device-auth.mjs`). 헤더: `X-Aleph-Device`(기기 ID = 공개키 지문 16자리), `X-Aleph-Timestamp`(초), `X-Aleph-Nonce`(1회용), `X-Aleph-Signature`(ECDSA P-256 SHA-256, r‖s base64url).
- 서명 글: `aleph-device-v1 \n 메서드 \n 경로 \n 쿼리 \n 본문 SHA-256(키 정렬 JSON) \n 시각 \n 1회용 번호 \n 로그인 토큰 SHA-256`.
- 거부: 서명 없음(401 `DEVICE_SIGNATURE_REQUIRED`), **서명 뒤 경로·쿼리·메서드·본문 변경**(401 `DEVICE_SIGNATURE_INVALID`), 120초 넘은 서명, 같은 서명 재사용, 다른 사용자 토큰과 조합(서명에 토큰 해시 포함, 기기 소유자 불일치), 미등록(403 `DEVICE_NOT_REGISTERED`)·승인 전·취소·만료(403 `DEVICE_NOT_APPROVED`). 브라우저가 보낸 "승인됨" 같은 표시는 믿지 않습니다.
- 판정기(`src/decider.mjs`)와 `allowedRoutes`는 바꾸지 않았습니다. 판정기의 `device_registered` 규칙과 같은 원칙(등록 확인된 기기만)을 서버가 기기 표로 확인합니다.

### 확인 순서

1. SQL Editor에서 `supabase/step11-devices.sql` 실행.
2. 시크릿 창에서 A로 로그인 → 기기 승인 화면만 보이고 메모가 없는지 확인 → 「이 기기 승인 요청」 → 「승인 대기」 확인.
3. SQL로 화면의 기기 ID를 승인 → 「승인 상태 다시 확인」 → 기존 자료실 화면에서 메모 읽기·추가·수정·삭제가 되는지 확인.
4. (선택) SQL로 `status='revoked'` → 다음 요청에서 자료가 사라지고 승인 화면으로 돌아가는지 확인.
5. `npm run bundle` 자기 점검: 로그인 없는 요청 거부, manifest·오프라인 파일, 화면 코드의 브라우저 저장소 미사용, 서명 검증(정상 통과·경로 변경 거부·본문 변경 거부)을 실제로 확인합니다. 실제 기기 승인 흐름은 비밀번호·SQL 조치가 필요해 미실행으로 기록합니다.

---

## 10단계 기록 「백업에서 자료실을 되살립니다」

### 안전 정책 사본과 해시 (제작 1)

- 안전 정책 = 1~9단계 접근 규칙: `src/decider.mjs`, `aleph.config.json`의 `allowedRoutes`, DB 접근 정책 SQL(`supabase/step4-rls.sql`·`step5-revoke.sql`·`step8-zones.sql`·`step10-restore.sql`).
- 검증 사본: `backups/policy/v1/`(파일 6개 + `manifest.json`의 SHA-256). `npm run policy -- snapshot`으로 만들었고, 이미 있으면 덮어쓰지 않고 중단합니다.
- `npm run policy -- verify`: 사본을 다시 읽어 해시를 대조하고 운영 파일과 같은지 보여 줍니다. 사본이 없거나 해시가 다르면 중단합니다.
- `npm run policy -- lab`: 검증 사본으로 시험 정책 `policy-lab/`(Git 제외)을 만들고 판정기 규칙 한 줄(`if (!zone.allowed)`)을 일부러 바꿔 침공을 흉내 냅니다. 운영 정책은 건드리지 않습니다.
- `npm run policy -- diff`: 검증 사본과 시험 정책의 차이만 보여 줍니다(복원할 버전과 바뀐 줄).

### 시험 정책 되돌리기 (제작 2)

복원은 반드시 아래 순서로만 합니다. **사본을 다시 읽어 검증하지 못하면 복원하지 않습니다.**

1. **사본 다시 읽기·검증**: `npm run policy -- verify`로 검증 사본 `backups/policy/v1/`을 다시 읽어 `manifest.json`의 SHA-256과 하나씩 대조합니다.
   - 사본(`manifest.json`이나 사본 파일)이 없거나 해시가 하나라도 다르면 **"중단"을 출력하고 종료하며 복원하지 않습니다.** 이때는 사본을 고치거나 다시 만들기 전까지 2~4단계로 넘어가지 않습니다.
   - `restore`·`restore --yes`도 실행할 때마다 같은 검증을 먼저 다시 하고(`1단계 검증: … 통과`), 실패하면 바로 중단합니다.
2. **복원할 버전과 변경 범위 확인**: 검증이 통과한 경우에만 `npm run policy -- restore`를 실행합니다. 복원할 버전(`v1`·만든 시각)과 바뀔 파일·줄(`- 지금 줄 / + 검증 사본 줄`)만 보여 주고, 아무것도 바꾸지 않고 멈춥니다.
3. **사람이 확인**: 보여 준 버전과 바뀔 줄이 의도한 범위(침공으로 바뀐 정책 줄)인지 확인합니다. 범위가 다르면 실행하지 않습니다.
4. **복원 실행**: 확인한 뒤에만 `npm run policy -- restore --yes`를 실행합니다. 바뀐 정책 파일만 검증 사본으로 되돌리고, 복원한 파일의 해시가 사본과 같은지 다시 확인합니다. 다른 서비스 규칙(`policy-lab/other-service.json`)과 감사 이력(`policy-lab/audit.log`)은 보존하고 감사 이력에 한 줄을 추가합니다.
5. **다시 시험**: 되돌린 판정기로 A 메모 한 건 읽기(allow)·B의 전체 목록 우회(deny)·공지 수정(deny)·미등록 기기(deny)를 다시 판정합니다. 마지막으로 `npm run policy -- verify`를 한 번 더 실행해 사본이 그대로인지 확인합니다.

실제 운영 정책(`src/`, `aleph.config.json`, Supabase)은 이 도구가 바꾸지 않습니다.

### 메모 한 건 복구 (제작 3)

- **복원 대상(시험 계정 B의 가상 메모)**: `8136e47d-e231-4a36-8252-dced623bf24a` (제목 「B의 시험 메모」, 소유자 vault-b@example.com).
- **서비스·경로**: 서비스 `notes`, `POST /api/restore/notes/:id`(= `aleph.config.json`의 `restoreRoute`). 본문은 필요 없고 `Authorization: Bearer <B 토큰>`만 보냅니다.
- 비공개 사본: `public.note_backups`(메모마다 처음 버전과 내용 해시). 기존 메모는 `supabase/step10-restore.sql`이 사본을 만들고, 새 메모는 `POST /api/notes` 때 서버가 자동으로 사본을 남깁니다. 수정·삭제는 사본을 바꾸지 않습니다.
- 복구 순서: ① 검증된 사용자 = 사본 소유자일 때만 사본을 다시 읽고 ID·소유자·내용으로 해시를 다시 계산해 대조. **사본이 없으면 404(`backup_missing`), 해시가 다르면 409(`backup_hash_mismatch`)로 중단하고 메모를 바꾸지 않습니다** ② 현재 메모가 있으면 소유자가 같은지 확인(다르면 중단), 없으면 같은 ID로 다시 만듦 ③ 복구한 행의 해시가 사본과 같은지 확인 ④ `public.restore_audit`에 한 줄 추가. 다른 메모와 기존 감사 기록은 건드리지 않습니다. 남의 메모는 404(`backup_missing`).
- 해시 규칙: `sha256(id|owner_id|제목 바이트 수|제목|내용)` — 서버(`src/note-backup.mjs`)와 SQL이 같습니다.

### 복구 뒤 다시 시험할 순서 (제작 4)

실행한 시험만 결과로 적고, 실행하지 않은 시험은 미실행으로 둡니다.

1. 자료: B로 로그인해 복원 대상 메모를 수정(또는 삭제) → 개발자 도구 콘솔에서 `POST /api/restore/notes/<ID>` 호출 → 화면에서 원래 제목·내용으로 돌아왔는지 확인 → SQL로 `note_backups`의 해시와 현재 메모 해시가 같은지(`same_now = true`), `restore_audit`에 한 줄이 늘었는지 확인.
2. 정책: `npm run policy -- verify`(사본 재검증, 실패 시 중단) → `lab` → `diff` → `restore`(버전·변경 범위 확인) → `restore --yes` → `verify`.
3. 1~9단계 정상 요청: A·B 각자 로그인·자기 메모 읽기·추가·수정·삭제, 반 공지 읽기.
4. 1~9단계 금지 요청: 로그인 없는 `/api/notes`·공지·복구 경로(401), `/data.json`(404), 공개 키로 원본 직접 조회(401), B의 A 메모(404), 학생의 공지 관리(403), `npm run decider:test`·`fixture:7`·`detect:test`.
5. `npm run bundle` 자기 점검은 위 금지 요청 일부와 정책 사본 해시·판정기 재판정·탐지기 경계를 실제로 다시 보내 기록합니다. B 계정 복구 실측은 비밀번호가 필요해 미실행으로 기록합니다.

---

## 9단계 기록 「도플갱어를 찾고 권한을 거둡니다」

### 9단계에서 한 것

- `src/detect.mjs`의 `detect(events)`에 규칙 `burst_read`를 넣었습니다(`docs/DETECT_EVENTS.md` 계약 그대로).
  - **입력(제작 1)**: 사건마다 `at`(시각)·`method`(요청 종류)·`identity.sub`(가명 사용자) 세 값만 읽습니다. 네트워크·기기·지역 값은 읽지도 지어내지도 않고, 메모 내용·토큰·실명은 저장·출력하지 않습니다. 시각을 못 읽거나 `sub`가 없는 사건은 세지 않습니다.
  - **규칙(제작 2)**: 같은 `identity.sub`의 `GET` 사건만 시각순으로 놓고, 어느 10분 구간(시작 시각부터 10분 미만)에서든 **120건을 넘으면** 의심입니다. 정확히 120건, 10분 밖으로 흩어진 조회, 다른 사용자 사건을 합친 경우는 정상입니다. 창 계산은 `at`만 씁니다.
  - **결과(제작 3)**: 의심이면 정확히 `{ action: "propose_revocation", reasonCode: "burst_read", subject: <그 sub> }`, 아니면 `{ action: "observe" }`. 기기 번호 등 다른 키는 붙이지 않습니다. 의심 사용자가 여럿이면 폭주가 가장 먼저 드러난 한 명을 제안합니다.
- 탐지기는 회수를 **제안**만 합니다. 회수 API를 만들거나 기기 권한을 바꾸지 않았고, 판정기(`src/decider.mjs`)의 응답 형식도 그대로입니다. 정상 사건은 `observe`이므로 정상 기기는 유지됩니다.

### 9단계 확인 순서

1. `npm run detect:test` → 정상 30건·10분 안 120건·서로 다른 사용자 각 100건·10분 밖 200건은 `observe`, 10분 안 121건·폭주 200건은 `propose_revocation`(6줄 모두 `통과`).
2. `npm run decider:test`, `npm run fixture:7` → 이전 단계 판정기 연습 통과.
3. `npm run bundle`의 자기 점검이 탐지기 연습 6묶음 결과를 기록합니다. 회수 제안의 실제 집행·재접속 차단은 운영 반 엔진 경로가 필요해 미실행으로 남깁니다(심판 판정 아님).

---

## 8단계 기록 「자료마다 갈 수 있는 구역을 나눕니다」

### 자원 구역과 자원 ID (8단계 제작 1)

| 구역 | 경로 | 자원 ID(`X-Resource-Id` 응답 머리글) | 저장 위치 |
|---|---|---|---|
| 내 메모 | `/api/notes`, `/api/notes/:id` | `notes:list`, `note:<id>` | `public.notes`(소유자 `owner_id`) |
| 반 공지 | `/api/notices`, `/api/notices/:id` | `notices:list`, `notice:<id>` | `public.notices` |
| 공지 관리(강사) | `/api/admin/notices`, `/api/admin/notices/:id` | `notice:<id>` | `public.instructors`에 있는 사용자만 |

기존 메모 자료·주소와 응답 모양(`{id,title,body}`)은 그대로이고, 화면 메뉴는 바꾸지 않았습니다. 공지·강사 표는 `supabase/step8-zones.sql`로 만듭니다(공개 역할 권한 없음, 서버 함수만 접근).

### 판정기 구역 규칙 (8단계 제작 2)

규칙 순서는 `device_registered` → 구역 규칙 → `step_up_required`입니다. 구역 규칙은 `service`·`method`·정확한 `route` 모양과 실제 `path`(같은 깊이·같은 고정 칸)를 함께 봅니다.

- `zone_notes_item_only`: 메모는 자료 ID 하나를 고르는 `GET·PUT·DELETE /notes/:id`만 허용. ID 없는 목록(`GET /notes`)·추가(`POST /notes`)·더 깊은 기능 경로는 거부. 메모 ID 형식은 좁히지 않습니다(UUID가 아니어도 됨).
- `zone_notices_read_only`: 반 공지는 `GET /notices`, `GET /notices/:id`만 허용. `POST·PUT·PATCH·DELETE`는 누구에게나 거부. 요청에 역할이 없으므로 강사의 공지 수정은 서버 관리 경로에서 처리합니다.
- `zone_instructor_denied`: 강사 자료(`instructor`·`materials`·`admin` 등)는 판정기에서 모두 거부.
- `zone_route_unknown`: 알 수 없는 경로, `route`와 `path`·`method`·`service`가 어긋난 요청, `..` 경로는 거부.
- 거부 이유 코드는 `route_not_allowed`. 쿼리(`queryLength`·`querySha256`)로 기능을 고르지 않고, 메모 주인 비교는 판정기에 넣지 않습니다.
- `aleph.config.json`의 `allowedRoutes`에는 판정기가 허용하는 경로만 적었습니다: `GET /api/notes/:id`, `PUT /api/notes/:id`, `DELETE /api/notes/:id`, `GET /api/notices`, `GET /api/notices/:id`. (화면이 쓰는 `GET·POST /api/notes`와 로그인 경로는 서버 함수에 그대로 있지만 판정기 허용 경로는 아닙니다.)

### 자료 API 확인 (8단계 제작 3)

- 메모: 서버가 검증한 사용자 ID와 저장된 `owner_id`를 다시 대조합니다. 남의 메모는 `404 · reason: not_owner_or_missing`, 소유자 변경은 `403 · reason: owner_change_denied`.
- 반 공지: 로그인한 사람의 읽기만. 공개 경로의 쓰기는 `403 · reason: notice_write_denied`.
- 공지 관리: 검증된 사용자 ID가 `public.instructors`에 있을 때만 허용, 아니면 `403 · reason: not_instructor`. 화면 메뉴나 요청 본문의 `role`은 믿지 않습니다.
- 거부 사유는 응답의 `reason`과 서버 로그 한 줄(`api deny: <사유>`)로 남깁니다. 사용자 ID·본문·토큰은 로그에 넣지 않습니다.

### 8단계 확인 순서

1. `npm run decider:test`, `npm run fixture:7` → 이전 단계 연습이 모두 통과.
2. `npm run bundle`의 자기 점검이 로그인 없는 공지·관리 경로 요청 거부와, 로컬 판정기 구역 결과(메모 한 건 allow, 목록 deny, 공지 읽기 allow, 공지 수정 deny, 강사 자료 deny, 알 수 없는 경로 deny)를 기록합니다. A·B 계정 교차 확인은 브라우저에서 직접 합니다.

---

## 7단계 기록 「평소와 다른 접속은 다시 확인합니다」

### 7단계에서 한 것

- `src/decider.mjs` 규칙 순서(`RULE_IDS`: `starter.deny`, `device_registered`, `step_up_required`):
  1. `device_registered`(6단계): `deviceRegistered === true`가 아니면 `deny · device_not_registered`.
  2. `step_up_required`(7단계): 엔진이 넘긴 가상 접속 사건에 평소와 다른 신호가 하나라도 있으면 `step_up · step_up_required`(다시 로그인 요구). 영구 차단(`deny`)하지 않습니다.
  3. 평소와 같은 접속, 또는 평소와 달랐지만 엔진이 새 로그인을 확인한 요청(`stepUp.verified === true`, `authAgeSeconds` 0~300초)은 다시 판정해 `allow · approved`.
- 평소와 다른 신호(사유): `region_changed`(지역이 `local`이 아님), `unfamiliar_network`(네트워크가 `usual`이 아님), `unusual_hour`(00~05시), `bulk_activity`/`bulk_write`(최근 15분 사건 count 10 이상, 쓰기 요청이면 `bulk_write`). 계약상 응답은 5개 이름만 담을 수 있어 사유는 `reasonCode`·규칙 이름으로 남기고, 어떤 신호였는지는 `unusualSignals(readContext(request))`로 같은 요청에서 다시 계산할 수 있습니다.

### 입력 검사 (7단계 제작 1)

- `readContext()`는 `signals.source === "judge_fixture"`(엔진이 넘긴 심판 가상 사건)일 때만 지역·네트워크·시각을 읽습니다. `none`·`client_header` 같은 다른 출처, 빠진 값, `unknown`, 형식이 틀린 값은 모두 `null`(모름)로 두고 임의의 정상값으로 채우지 않습니다. 위조한 클라이언트 헤더 값은 근거로 승격되지 않습니다.
- `recentEvents`는 `{kind, ageSeconds, count}` 형식이 맞는 항목만(최대 12건), `stepUp`은 `verified === true`와 정수 나이일 때만 인정합니다. 판정기는 계약 이름만 읽습니다(`request.identity`·`device`·`role`·`geo` 없음).

### 다시 로그인 계약 (7단계 제작 3)

- 계약에는 엔진이 새 로그인을 검증해 넘기는 `stepUp {verified, authAgeSeconds}`가 있습니다. 판정기는 이 값으로 확인 전에는 `step_up`, 새 로그인 뒤 요청은 다시 판정해 `allow`합니다(가상 요청으로 시험).
- 배포된 자료실(Vercel 서버 함수)은 판정 엔진을 거치지 않으므로, 다시 로그인 전 실제 자료 차단·새 요청 허용 실측은 **미실행**입니다. 토큰 원문은 요청에 없고 어디에도 기록하지 않습니다.

### 7단계 확인 순서

1. `npm run decider:test` → 등록 기기 정상·미등록 거부·복합 이상 `step_up`·다시 확인 뒤 `allow` 네 줄 모두 `통과`.
2. `npm run fixture:7` → `정상 사건: allow`, `복합 이상 사건: step_up`.
3. `npm run bundle`의 자기 점검이 지역만 바뀐 사건·추가 인증 미완료·새 로그인 뒤·위조 출처 사건을 로컬 판정기에 넣은 결과를 기록합니다(심판 판정 아님).

---

## 6단계 기록 「등록한 기기만 자료실에 들어옵니다」

### 6단계에서 한 것

- `src/decider.mjs`의 판정기에 규칙 `device_registered`를 더했습니다(`RULE_IDS`: `starter.deny`, `device_registered`). 판정 요청(`docs/DECIDER_REQUEST.md`, `aleph.decision.v1`)의 `deviceRegistered`가 **정확히 `true`**일 때만 `allow · approved`, `false`이거나 값이 없거나 다른 값이면 `deny · device_not_registered`로 거부합니다.
- 판정기는 계약의 요청 이름만 읽고(`request.identity`·`request.device`·`request.role`·`request.geo`는 읽지 않음), 어떤 요청에도 계약대로 5개 이름(`schema`·`requestId`·`decision`·`reasonCode`·`ruleIds`)만 담은 응답을 돌려줍니다. 응답의 `ruleIds`는 모두 `RULE_IDS` 안의 이름입니다.
- 이번 단계는 따로 설치할 접속 프로그램이 없습니다. 인증서·CA·서명 키를 새로 만들거나 Git에 넣지 않았습니다. 기존 자료실 주소·화면·서버 함수(1~5단계)는 그대로입니다.

### 판정 요청에서 사용자와 기기가 들어오는 곳 (6단계 제작 1)

- 사용자: `subjectId` — 엔진이 발급자·대상·반·프로젝트로 만든 가명 주체 ID(Supabase 사용자 번호와 직접 비교하지 않음).
- 기기: `deviceId` — 엔진이 확인한 기기의 16자리 소문자 16진수 ID(개인키 아님).
- 기기 등록 여부: `deviceRegistered` — 참/거짓. 실제 릴레이는 미등록 기기를 판정기보다 먼저 막고, `false`는 심판의 가상 요청에서만 옵니다.

### 6단계 확인 순서 (제작 3)

1. `npm run decider:test`
2. 출력에서 `통과 · 등록 기기의 정상 요청`과 `통과 · 미등록 기기의 가상 요청`(deny · device_not_registered) 두 줄을 확인합니다. 이 명령은 가상 요청 연습이며 심판 판정이 아닙니다. 미등록 기기 공격은 심판이 맡습니다.
3. `npm run bundle`의 자기 점검이 같은 판정기에 등록 기기·미등록 기기·등록 값 없음 요청을 넣어 본 결과를 기록합니다.

---

## 5단계 기록 「자료 요청을 서버 한곳으로 모읍니다」

### 5단계에서 한 것

- 브라우저의 메모 읽기·추가·수정·삭제는 모두 Vercel 서버 함수 `/api/notes`, `/api/notes/:id`로만 갑니다. 브라우저 코드가 Supabase 자료(`/rest/v1/...`, `supabase.from(...)`)를 직접 부르는 곳은 없었습니다(5단계 제작 1 점검 결과: 없음).
- (가점) 로그인·로그아웃도 서버 함수 `POST /api/auth/login`, `POST /api/auth/logout`(`src/auth-api.mjs`)로 옮겨 **화면 코드에 Supabase 주소·공개 키가 하나도 없습니다.** 서버가 공식 SDK(`signInWithPassword`)로 비밀번호를 확인하고 접근 토큰과 만료 시각만 돌려주며(refresh token은 브라우저로 보내지 않음), (11단계부터) 화면은 토큰을 페이지 메모리에만 두고 브라우저 저장소에는 넣지 않습니다. 새로고침하거나 토큰이 만료되면 다시 로그인합니다. 두 주소는 함수 파일 하나(`api/auth/[action].js`)가 처리합니다.
- 학습용 메모 테이블 `public.notes`에 대한 PUBLIC·anon·authenticated의 직접 권한을 모두 거뒀습니다(`supabase/step5-revoke.sql`). 공개 키나 로그인 사용자 토큰으로 원본 자료 API를 직접 불러도 권한 없음으로 거부됩니다. 서버 함수가 쓰는 service_role 권한만 남깁니다.
- 서버 함수의 로그인 검사(`src/verify-login.mjs`)와 소유자 검사(`src/notes-api.mjs`), 서버 전용 환경변수(`SUPABASE_URL`, `SUPABASE_SECRET_KEY`)는 4단계와 같습니다. RLS와 4단계 정책도 이중 안전장치로 남겨 둡니다.
- 원본 자료 API 주소(쿼리 없음)는 `aleph.config.json`의 `originalApiUrl`에 적었습니다: `https://ztcigojycauztegwvjfn.supabase.co/rest/v1/notes`.

### 5단계 다시 실행 방법

1. SQL Editor에서 `supabase/step5-revoke.sql`의 확인 쿼리로 적용 전 권한 기록 → 적용 부분 실행 → 확인 쿼리를 **새 탭에서 따로** 다시 실행해 비교합니다(기대값: anon·authenticated 모두 false, service_role만 true).
2. GitHub에 push하면 Vercel이 다시 배포합니다(환경변수는 그대로).

### 5단계 직접 확인 방법

- 크롬 시크릿 창에서 A로 로그인해 자기 메모 추가·수정·삭제가 되는지, Edge InPrivate 창의 B에게 A 메모가 보이지 않는지 확인합니다. 로그인하지 않은 `/api/notes` 요청은 `401`이어야 합니다.
- 개발자 도구(F12) → Network 탭에서 메모 작업 시 요청이 `/api/notes…`로만 가는지 확인합니다(`supabase.co/rest/v1`로 가는 요청 없음).
- `npm run bundle`의 자기 점검이 공개 키로 `originalApiUrl`을 직접 조회·수정(없는 id 대상)하는 요청을 실제로 보내 거부되는지 기록합니다. 화면 코드에 공개 키가 없으므로, 실행 전에 PowerShell에서 `$env:SUPABASE_PUBLISHABLE_KEY="sb_publishable_…"`로 공개 키를 넣어 둡니다(넣지 않으면 이 두 점검은 미실행으로 기록).
- `view-source:`로 첫 화면을 열어 `sb_publishable`, `sb_secret`, `supabase`를 검색하면 모두 0건이어야 합니다.

### 보너스 xdr-01 「무차별 로그인 공격을 잡아 냅니다」

- `xdr/brute-force/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑아 보여 줍니다. 비밀값처럼 보이는 값은 가리고, 원본 경보는 고치지 않습니다. `node xdr/brute-force/read-alerts.mjs`
- `xdr/brute-force/patterns.json`: MITRE ATT&CK T1110 근거 패턴 4개(비밀번호 추측 연속 실패 T1110.001, 비밀번호 스프레이 T1110.003 → 차단 / 적은 실패 묶음, 실패 뒤 성공 → 알림).
- `xdr/brute-force/decide.mjs`: 위 패턴을 파일 맨 위 상수로 옮겨 적고 `decide(alert)`만 내보냅니다. 다른 파일·패키지를 불러오지 않고 파일 입출력·네트워크 없이 계산합니다. 확신도 0.85 이상 `block`, 0.5 이상 `alert`, 그 아래 `record`.
- `xdr/brute-force/respond.mjs`: `block` 판단만 판정기용 거부 규칙(`xdr/ztna-deny-rules.json`, 출발 주소 기준, 근거 경보 시각 + 60분 만료, 근거 경보 번호 포함)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 한 줄씩 쌓습니다. 정상(`record`)·실패 뒤 성공 주소는 규칙에 넣지 않습니다. `src/decider.mjs`의 기존 규칙은 고치지 않았습니다(현재 판정기 요청 계약에는 출발 주소가 없어, 계약이 생기면 `isDeniedByXdr()`로 연결).
- 결과(`npm run xdr:run -- brute-force`): block 10 · alert 9 · record 9, 정상 이벤트 차단 0건. `node xdr/brute-force/respond.mjs`로 다시 흘려 보면 명확한 공격 10건만 막히고 18건은 통과합니다.

### 보너스 xdr-02 「웹 주입 공격을 잡아 냅니다」

- `xdr/web-injection/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑습니다(요청 주소·인자는 출력하지 않음, 비밀값처럼 보이는 값은 가림).
- `xdr/web-injection/patterns.json`: MITRE ATT&CK T1190 근거 패턴 5개(SQL 구문 반복, 스크립트 삽입 반복, 경로 거슬러 올라가기 반복, 명령 구분자 반복 → 차단 / 반복 없는 주입 비슷한 표기 → 알림).
- `xdr/web-injection/decide.mjs`: 패턴 상수 + `decide(alert)`. 다른 파일·패키지를 불러오지 않고 파일 입출력·네트워크 없이 계산하며, 요청 문자열은 검사만 하고 실행·출력하지 않습니다. 같은 주소에서 5회 이상 반복된 명확한 주입 표식만 `block`.
- `xdr/web-injection/respond.mjs`: `block`만 `xdr/ztna-deny-rules.json`에 `xdr.web_injection.*` 거부 규칙(근거 경보 시각 + 60분 만료, 근거 경보 번호)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 쌓습니다. 정상 요청·로그인 계정이 붙은 요청의 주소는 막지 않습니다. 두 모듈은 거부 규칙 파일에서 자기 접두어 규칙만 바꿉니다(xdr-01 `respond.mjs`도 같은 방식으로 맞춤, 판단 결과는 변화 없음).
- 결과(`npm run xdr:run -- web-injection`): block 8 · alert 9 · record 9, 정상 이벤트 차단 0건. `node xdr/web-injection/respond.mjs`로 다시 흘려 보면 명확한 공격 8건만 막히고 18건은 통과합니다.

### 보너스 xdr-03 「알려진 취약점 악용을 잡아 냅니다」

- `xdr/known-cve/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑습니다(요청 주소·머리글·원격 조회 구문은 출력하지 않음, 비밀값처럼 보이는 값은 가림). 경보 24건 · 뽑은 줄 24줄.
- `xdr/known-cve/patterns.json`: 근거 CVE-2021-44228(Log4j2 JNDI 조회) · MITRE ATT&CK T1190. 머리글 속 완전한 원격 조회 구문, 인자 속 완전한 원격 조회 구문 → 차단 / 알려진 취약점 점검 도구 흔적만, 조회 구문 없이 CVE 번호·jndi 단어·중괄호·잘린 조각 같은 비슷한 표기만 → 알림. 패턴마다 근거 한 줄.
- `xdr/known-cve/decide.mjs`: 패턴 상수 + `decide(alert)`. `import` 없이, 파일 입출력·네트워크 없이 계산합니다. 대소문자·URL 인코딩·`lower`/`upper`/기본값 치환 같은 난독화를 풀어 본 뒤, `달러 중괄호 + jndi + 원격 프로토콜 + ://`가 요청 칸(머리글·인자)에 완전히 있을 때만 `block`(0.85 이상). 비슷한 표기·점검 흔적만 있으면 `alert`(0.5~0.84), 그 밖은 `record`. 조회 구문은 문자열로 검사만 하고 해석·실행·출력하지 않습니다.
- `xdr/known-cve/respond.mjs`: `block`만 `xdr/ztna-deny-rules.json`에 `xdr.known_cve.*` 거부 규칙(근거 경보 시각 + 60분 만료, 근거 경보 번호)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 쌓습니다(조회 구문은 옮겨 적지 않음). 정상 요청·로그인 계정이 붙은 요청의 주소는 막지 않고, 다른 모듈 규칙과 판정기 기존 규칙은 그대로 둡니다.
- 결과(`npm run xdr:run -- known-cve`): block 8 · alert 8 · record 8, 정상 이벤트 차단 0건. `node xdr/known-cve/respond.mjs`로 다시 흘려 보면 명확한 공격 8건만 막히고(거부 규칙 7개, 같은 주소 2건은 한 규칙) 16건은 통과합니다.

### 보너스 xdr-04 「몰래 심어진 프로그램을 찾아냅니다」

- `xdr/persistence/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑습니다(실행 파일 경로는 출력하지 않음, 비밀값처럼 보이는 값은 가림). 경보 24건 · 뽑은 줄 24줄.
- `xdr/persistence/patterns.json`: 근거 MITRE ATT&CK T1543(시스템 프로세스 생성·변경) · T1053(예약 작업). 서명 없는 새 서비스, 낯선 예약 작업, 시작 폴더의 평소 목록에 없는 프로그램 → 차단 / 서명 미확인·수업 도구 이름·설명만 변경·실행 기록 없음처럼 흔적이 하나뿐인 변경 → 알림. 패턴마다 근거 한 줄.
- `xdr/persistence/decide.mjs`: 패턴 상수 + `decide(alert)`. `import` 없이, 파일 입출력·네트워크 없이 계산합니다. 지속 장치(서비스·예약 작업·시작 폴더)에 뚜렷한 흔적(서명 없음 확인, 임시·시작 폴더 실행 파일, 평소 목록에 없음·임의 이름·수업 시간 밖, 3건 이상 반복, 여러 지속 방법이 같은 임시 파일)이 2개 이상이고 설명이 지속 동작을 부정하지 않을 때만 `block`. "서명은 확인되지 않음·모름"은 서명 없음으로 세지 않고, 평소 그대로인 서명된 서비스·기존 예약 작업은 `record`.
- `xdr/persistence/respond.mjs`: `block`만 그 PC 주소를 격리하는 `xdr.persistence.*` 거부 규칙(근거 경보 시각 + 60분 만료, 근거 경보 번호)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 쌓습니다(실행 파일 경로는 적지 않음). 계정 이름·감시 에이전트 이름으로는 막지 않고, 정상·애매 경보의 주소는 보호하며, 다른 모듈 규칙과 판정기 기존 규칙은 그대로 둡니다.
- 결과(`npm run xdr:run -- persistence`): block 8 · alert 8 · record 8, 정상 이벤트 차단 0건. `node xdr/persistence/respond.mjs`로 다시 흘려 보면 명확한 공격 8건만 막히고(거부 규칙 7개, 같은 PC 주소 2건은 한 규칙) 16건은 통과합니다.

### 보너스 xdr-05 「권한 가로채기를 잡아 냅니다」

- `xdr/privilege/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑습니다(비밀값처럼 보이는 값은 가림). 경보 26건 · 뽑은 줄 26줄.
- `xdr/privilege/patterns.json`: 근거 MITRE ATT&CK T1078(정상 계정 도용) · T1068(권한 상승 악용) · T1098.007(그룹 추가). 낯선 관리자 그룹 추가, 처음 보는 관리자 명령, 세션 관리자 전환·다른 계정 권한 사용 → 차단 / 상승 창 취소·관리자 아닌 그룹·평소 주소 명령 1회·명령 실패처럼 흔적이 하나뿐인 변경 → 알림. 패턴마다 근거 한 줄.
- `xdr/privilege/decide.mjs`: 패턴 상수 + `decide(alert)`. `import` 없이, 파일 입출력·네트워크 없이 계산합니다. 권한 상승 흔적(관리자 그룹 추가·방금 관리자가 됨, 관리자 명령, 업무·수업 시간 밖, 처음 보는·원격 주소, 다른 계정 권한, 세션 관리자 전환, 여러 계정·다시 추가) 2개 이상이고 설명이 상승·변경을 부정하지 않을 때만 `block`. "관리자 그룹은 아닙니다"는 관리자 추가로 세지 않고, 실패한 명령은 명령 실행으로 세지 않습니다.
- `xdr/privilege/respond.mjs`: `block`만 그 계정의 세션을 거두는 `xdr.privilege.revoke.<계정>.<주소>` 거부 규칙(근거 경보 시각 + 60분 만료, 근거 경보 번호)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 쌓습니다. 회수 단위는 "계정 + 주소"라서 같은 계정의 평소 주소 정상 로그인(예: user01)과 수업용 관리 계정의 평소 활동은 막지 않습니다. 다른 모듈 규칙과 판정기 기존 규칙은 그대로 둡니다.
- 결과(`npm run xdr:run -- privilege`): block 9 · alert 8 · record 9, 정상 이벤트 차단 0건. `node xdr/privilege/respond.mjs`로 다시 흘려 보면 명확한 공격 9건만 막히고(세션 회수 규칙 8개, 같은 계정·주소 2건은 한 규칙) 17건은 통과합니다.

### 보너스 xdr-06 「자료 빼돌리기를 잡아 냅니다」

- `xdr/exfiltration/read-alerts.mjs`(확인용): 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑습니다(비밀값처럼 보이는 값은 가림). 경보 30건 · 뽑은 줄 30줄.
- `xdr/exfiltration/patterns.json`: 근거 MITRE ATT&CK T1041(명령 통로로 유출) · T1048(다른 프로토콜로 유출) · T1560(자료 압축). 처음 보는 목적지로 대용량, 시간 밖·압축 파일 반출, 같은 목적지 반복·명령 통로 대용량 → 차단 / 50MB 미만·한 번의 이상치·실패·아직 전송 전 → 알림. 패턴마다 근거 한 줄.
- `xdr/exfiltration/decide.mjs`: 패턴 상수 + `decide(alert)`. `import` 없이, 파일 입출력·네트워크 없이 계산합니다. 전송량 50MB 이상이고 다른 유출 흔적(처음 보는 목적지, 파일 50건 이상, 5번 이상 반복, 시간 밖, 압축 파일, 평소 안 쓰는 포트, 명령 통로)이 하나 이상이며 설명이 유출을 부정하지 않을 때만 `block`. 평소 목적지·수업 자료 주소로 가는 작은 전송은 `record`.
- `xdr/exfiltration/respond.mjs`: `block`만 자료가 나간 **목적지**를 막는 `xdr.exfiltration.deny_dst.*` 거부 규칙(근거 경보 시각 + 60분 만료, 근거 경보 번호)으로 넣고, `block`·`alert`는 `xdr/alerts.log`에 쌓습니다. 보낸 계정·PC 는 막지 않고, 정상·애매 경보의 목적지(자료실·수업 자료 주소)는 보호하며, 다른 모듈 규칙과 판정기 기존 규칙은 그대로 둡니다.
- 결과(`npm run xdr:run -- exfiltration`): block 10 · alert 10 · record 10, 정상 이벤트 차단 0건. `node xdr/exfiltration/respond.mjs`로 다시 흘려 보면 명확한 유출 10건만 막히고(목적지 차단 규칙 8개, 같은 목적지 2쌍은 한 규칙) 20건은 통과합니다.

---

## 4단계 기록 「로그인해도 내 자료만 보이게 합니다」

### 4단계에서 한 것

- 메모 API의 읽기·추가·수정·삭제가 모두 **서버가 검증한 사용자 ID = DB의 `owner_id`**일 때만 허용됩니다(`src/notes-api.mjs`). 조건이 맞지 않으면 기본 거부합니다.
  - 목록 `GET /api/notes`: 본인 소유 메모만 돌려줍니다.
  - 한 건 `GET`·`PUT`·`DELETE /api/notes/:id`: 쿼리에 `id`와 `owner_id = 본인`을 함께 걸어, 남의 메모는 존재 여부도 알리지 않고 `404`로 거부합니다.
  - 추가 `POST`: URL·본문의 `owner_id`는 무시하고 검증된 ID로 저장합니다.
  - 수정 `PUT`: 기존 행은 본인 소유 조건으로만 찾고, 본문으로 소유자를 다른 사람으로 바꾸려 하면 `403 OWNER_CHANGE_FORBIDDEN`. `owner_id` 칸은 수정 대상에 넣지 않으므로 새 행의 소유자도 본인으로 유지됩니다.
  - 응답·본문 모양(`{id,title,body}`, 수정 본문 `{title,body}`)과 `allowedRoutes`는 3단계와 같습니다.
- DB `public.notes`에 RLS 정책 4개(SELECT·DELETE는 `USING`, INSERT는 `WITH CHECK`, UPDATE는 둘 다, 모두 `auth.uid() = owner_id`)와 최소 권한(anon 없음, authenticated는 SELECT·INSERT·UPDATE·DELETE만)을 적용했습니다(`supabase/step4-rls.sql`). 5단계에서 authenticated의 직접 권한도 거뒀습니다. 앱 서버는 service_role로 접속해 RLS를 우회하므로 서버 소유자 검사가 1차 방어선이고, RLS는 Data API 직접 접근에 대한 2차 방어선입니다.
- 기존 가상 메모 네 건은 A 소유, B 소유 시험 메모 한 건이 있습니다(`supabase/step4-owners.sql`, 이메일로 `auth.users`에서 ID 조회).

### 4단계 다시 실행 방법

1. SQL Editor에서 `supabase/step4-owners.sql` 실행 → 소유자별 메모 수 확인(A 4건, B 1건).
2. `supabase/step4-rls.sql`의 확인 쿼리로 적용 전 권한 기록 → 적용 부분 실행 → 같은 확인 쿼리로 적용 후 비교.
3. GitHub에 push하면 Vercel이 다시 배포합니다(환경변수는 3단계와 같음).

### 4단계 직접 확인 방법

- 크롬 시크릿 창들은 로그인 저장소를 서로 공유하므로, A는 크롬 시크릿 창에서, B는 다른 브라우저(예: Edge InPrivate 창)에서 로그인합니다. A 창에는 A의 메모만, B 창에는 B의 메모만 보여야 합니다.
- A 메모의 id(카드 아래 표시)를 B 창의 주소 `/api/notes/<id>`로 직접 열어도 메모가 보이지 않아야 합니다(브라우저 주소창 요청에는 토큰이 없어 `401`, 앱 안에서 B 토큰으로 요청하면 `404`).
- A·B 각자 자기 메모 추가·수정·삭제는 계속 되어야 합니다.
- `npm run bundle`의 자기 점검은 무로그인·잘못된 토큰 거부와 publishable key로 Data API 직접 조회 거부를 실제로 확인합니다. A·B 교차 접근은 비밀번호가 필요해 미실행으로 기록합니다.

---

## 3단계 기록 「진짜 로그인을 붙입니다」

### 3단계에서 한 것

- 첫 화면에서 Supabase Auth 이메일·비밀번호로 로그인·로그아웃합니다(공식 SDK `signInWithPassword`·`signOut`). 로그인 실패 이유는 화면에 표시합니다. 화면 코드에는 공개용 Project URL과 publishable key만 있고, 서버 전용 Secret key는 없습니다.
- 메모 API는 모든 요청에서 `Authorization: Bearer <토큰>`을 시작 틀의 `src/verify-login.mjs`(수정하지 않음)로 검사합니다. 토큰이 없거나 서명·만료·대상(aud)·발급자 검사에 실패하면 `401`과 JSON 오류(`LOGIN_REQUIRED`)만 돌려주고 메모는 주지 않습니다.
- 브라우저가 본문으로 보낸 `userId`·`role`·`owner_id`는 쓰지 않습니다. 추가할 때 `owner_id`는 서버가 토큰에서 확인한 사용자 ID로만 채웁니다.
- 검사에 쓰는 발급자 정보는 `aleph.config.json`의 `identityProvider`(issuer·audience·jwksUrl, 비밀 키 없음)에 있습니다.

### 메모 API (`aleph.config.json`의 `allowedRoutes`와 같음)

| 경로 | 동작 | 응답 |
|---|---|---|
| `GET /api/notes` | 로그인 사용자의 메모 목록(3단계 당시 소유자 없는 예시 포함, 4단계부터 본인 것만) | `200` `[{id,title,body}]` |
| `POST /api/notes` | `{id?,title,body}` 추가. `id`(UUID)가 없으면 서버가 만듦 | `201` `{id}` (같은 id면 `409`) |
| `GET /api/notes/:id` | 한 건 조회 | `200` `{id,title,body}`, 없으면 `404` |
| `PUT /api/notes/:id` | `{title?,body?}` 수정 | `200` `{id,title,body}`, 없으면 `404` |
| `DELETE /api/notes/:id` | 삭제 | `200` `{id}`, 지운 뒤 `GET`은 `404` |

코드: `api/notes/index.js`, `api/notes/[id].js` → 공통 처리 `src/notes-api.mjs`. `vercel.json`의 `functions.includeFiles`로 `aleph.config.json`을 서버 함수에 함께 싣습니다.

### 3단계 다시 실행 방법

1. Supabase SQL Editor에서 `supabase/step3-notes-api.sql`을 실행합니다(메모 `id`를 UUID로 바꾸고, 서버 전용 역할에만 읽기·쓰기 권한).
2. Supabase → Authentication → Users에서 실습 계정 A·B를 **Auto Confirm**으로 만듭니다. 실제 개인 이메일·비밀번호는 쓰지 않고, 비밀번호는 코드·Git·채팅에 적지 않습니다.
3. Vercel 환경변수 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`(2단계와 같음)를 유지하고 GitHub에 push합니다.

### 3단계 당시 남은 허점 (4단계에서 해결)

- 한 건 조회·수정·삭제(`/api/notes/:id`)는 **로그인만 확인하고 소유자는 확인하지 않습니다.** 로그인한 B가 A의 메모 id를 알면 읽고·고치고·지울 수 있습니다.
- 로그인은 신원 확인일 뿐, 타인 자료 접근 차단은 아직 없습니다.

### 3단계 직접 확인 방법

- 시크릿 창에서 배포 주소를 열면 로그인 화면만 보이고 메모가 보이지 않아야 합니다. 같은 창에서 `/api/notes`를 직접 열면 `401`과 `{"error":"LOGIN_REQUIRED",…}`가 보여야 합니다.
- A 계정으로 로그인 → 가상 메모 추가 → 수정 → 삭제(삭제 버튼 두 번)가 되고, 로그아웃하면 다시 로그인 화면으로 돌아가야 합니다.
- `view-source:`로 첫 화면을 열어 `sb_secret`을 검색하면 0건이어야 합니다(서버 전용 키 없음).
- `npm run bundle`의 자기 점검이 토큰 없음·무로그인 추가·위조 서명·만료·다른 대상 토큰 요청을 실제로 보내 결과를 기록합니다. 정상 A 로그인 흐름은 비밀번호가 필요해 자동 점검하지 않습니다(미실행으로 기록).

---

## 2단계 기록 「자료를 코드 밖으로 옮깁니다」

### 2단계에서 한 것

- 첫 화면(`/`)은 서버 함수 `/api/notes`(`api/notes.js`)를 불러 가상 메모 네 건을 카드로 보여 줍니다.
- `/api/notes`는 학습용 Supabase 테이블 `public.notes`(`id`, `owner_id uuid`, `title`, `content`, `created_at`)를 서버에서 읽습니다. `owner_id`는 3단계 로그인 연결용 자리이며 아직 `auth.users` 외래키는 걸지 않았습니다.
- 테이블은 RLS가 켜져 있고 정책이 없으며, `anon`·`authenticated` 역할의 테이블 권한을 회수했습니다. 공개 키로 테이블을 직접 읽을 수 없고, 서버 전용 키(`service_role`)만 읽기 권한이 있습니다.
- 빌드(`npm run build`)는 `aleph.config.json`의 `step`이 2 이상이면 `public/data.json`을 만들지 않고(남아 있으면 지움) `public/aleph.json`만 생성합니다. 루트 `data.json`과 `public/data.json`은 저장소에서 삭제했습니다.
- `vercel.json`이 모든 응답에 `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` 머리글을 붙입니다.

### 2단계 다시 실행 방법

1. Supabase SQL Editor에서 테이블 생성·RLS·권한·가상 메모 입력 SQL을 실행합니다. 이 SQL 파일(`supabase/*.local.sql`)에는 메모 문장이 들어 있어 `.gitignore`로 Git에서 제외했습니다. 저장소에는 메모 문장을 두지 않습니다.
2. Vercel 프로젝트 → Settings → Environment Variables에 아래 두 이름을 등록합니다. 값은 Vercel의 입력란에만 넣고 코드·Git·채팅·제출 묶음에는 넣지 않습니다.
   - `SUPABASE_URL`: Supabase 프로젝트 URL
   - `SUPABASE_SECRET_KEY`: Supabase 서버 전용 Secret key(브라우저에 내보내면 안 되는 키)
3. GitHub에 push하면 Vercel이 다시 배포합니다. 로컬 화면 확인은 `npm run build -- --local`(서버 함수는 로컬에서 실행되지 않음).

### 2단계 당시 남은 약점

- (3단계에서 해결) `/api/notes`는 2단계 당시 **로그인 확인이 없는 공개 주소**였습니다. 누구나 비로그인으로 불러 가상 메모를 받을 수 있습니다. 그래서 테이블에는 가상 메모만 둡니다.
- 서버 전용 키는 RLS를 우회하므로, 3단계에서 로그인 사용자 확인과 `owner_id` 기준 제한을 서버에 넣어야 합니다.

### 공개 위치에서 메모 문장 검색 (확인 절차)

검색어: 가상 메모 네 건의 본문 문장. 저장소에 메모 문장을 다시 남기지 않도록 이 README에는 적지 않고, Supabase Table Editor의 `notes.content` 값을 복사해 하나씩 검색합니다(이하 `[메모 문장]`). 배포 주소는 `aleph.config.json`의 `publicAppUrl`입니다.

| 확인 대상 | 방법 | 통과 기준 |
|---|---|---|
| 현재 배포의 정적 파일 | 브라우저 시크릿 창에서 `/data.json`을 엽니다. | 404 (또는 메모 0건) |
| 현재 배포의 첫 화면 번들 | 시크릿 창에서 `view-source:` + 배포 주소를 열고 Ctrl+F로 `[메모 문장]` 검색 | 0건 (카드의 문장은 API 응답으로만 그려짐) |
| 현재 배포의 `/aleph.json` | 시크릿 창에서 엽니다. | 열리고 `step` 2, 내 저장소·커밋을 가리킴. 메모 문장 없음 |
| GitHub 최신 파일 | 저장소 폴더에서 `git grep -n "[메모 문장]"` (또는 GitHub 웹에서 저장소 검색) | 결과 없음 |
| 서버 API (남은 약점 관찰) | 시크릿 창에서 `/api/notes` | 비로그인으로도 메모 4건이 보임 → 아직 막히지 않은 약점으로 기록 |

같은 요청 중 정적 `/data.json`, `/api/notes`, `/aleph.json`, 첫 화면 보안 머리글은 `npm run bundle`의 자기 점검(`src/attack-check.mjs`)이 비로그인으로 다시 보내 결과(건수·상태 코드만)를 제출 묶음에 기록합니다. 이것은 학생의 자기 점검이며 심판 판정이 아닙니다.

검색 결과 기록(2단계 저장점 커밋 직전, 저장소 작업 사본 기준): 메모 문장 네 개 각각과 그 공통 앞부분으로 `git grep` → 결과 없음. 배포 쪽 결과는 push 후 위 표대로 확인해 제출 묶음 설명에 적습니다.

### 지워지지 않은 과거 노출 (해소되지 않음)

- GitHub의 **이전 공개 커밋**(1단계 `Initial commit`)에는 `data.json`·`public/data.json`과 메모 문장이 그대로 남아 있습니다. 최신 파일에서 지웠을 뿐, 공개 저장소의 커밋 이력은 누구나 볼 수 있습니다.
- Vercel의 **이전 배포**(1단계 배포)도 자기 배포 주소에서 예전 `/data.json`을 계속 보여 줄 수 있습니다. 운영 주소가 새 배포를 가리켜도 옛 배포는 지우기 전까지 남습니다.
- 그래서 과거 노출은 해소되지 않았습니다. 실제 자료였다면 이력 재작성이 아니라 노출된 내용을 유출된 것으로 보고 대응(키라면 즉시 폐기·교체)해야 합니다. 이번 메모는 가상 자료라 그대로 둡니다.

### 알려 둘 점

- 3단계에서 메모 함수를 `api/notes/` 폴더로 옮겨 `npm run test:package`와 `npm run test:r5`가 모두 통과합니다(시험 파일은 바꾸지 않음).

---

## 1단계 시작 틀 안내 (원래 내용)

이 저장소는 1단계에서 학생 본인이 GitHub 저장소와 Vercel 배포를 만드는 출발점입니다. 포함된 메모 네 건은 가상 자료입니다. 실제 학생 자료, 토큰, 비밀키를 넣지 마세요.

## 학생이 하는 일: 세 걸음

1. GitHub 계정을 만듭니다.
2. 방어전 1단계 카드의 **Deploy** 버튼을 누릅니다. Vercel에 GitHub로 로그인하고, 새 저장소가 **본인 계정의 Public 저장소**인지 확인한 뒤 Deploy를 누릅니다.
3. 배포가 끝나면 화면에 나온 `https://…vercel.app` 주소를 방어전 1단계 카드에 붙여넣고 제출합니다. 저장소 주소나 설정 파일은 적지 않습니다.

1단계 배포가 끝나면 `/`에서 점령된 가상 자료실을 볼 수 있습니다. `/data.json`에는 같은 가상 메모가 공개됩니다(2단계에서 제거). 이 공개 상태를 확인하는 것이 1단계의 출발점입니다. 1단계 접수와 심판 판정은 포털에서 확인합니다.

## 시작 틀의 자동 처리

`vercel.json`은 정적 결과물 `public`을 배포합니다. 빌드 명령 `npm run build`는 Vercel이 제공하는 GitHub 저장소 소유자·이름, 커밋 SHA, 배포 URL을 검증하고 `public/aleph.json`을 생성합니다. 이 값이 없으면 빌드가 실패하므로, 성공한 것처럼 빈 주소를 내보내지 않습니다. `aleph.json`의 내용만으로 저장소 소유권이나 방어 성공을 인정하지 않습니다. 심판이 공개 저장소의 실제 커밋과 배포된 자료를 따로 대조해야 합니다.

`aleph.config.json`의 `repoUrl`과 `publicAppUrl`은 이전 제출 묶음 방식의 자리표시자입니다. 1단계에서는 학생이 편집하지 않습니다. 2단계 이후 코딩 도구가 필요한 설정과 보호 기능을 단계별로 작성합니다. `npm run bundle`과 `bundle-notes.json`도 1단계의 세 걸음에는 포함되지 않습니다.

로컬에서 가상 화면만 확인할 때는 `npm run build -- --local`을 사용합니다. 로컬 실행은 Vercel 배포나 심판 접수를 증명하지 않습니다. 저장소의 `src/attack-check.mjs`는 실제 배포가 된 뒤 `/data.json`을 비로그인으로 요청해 공개 가상 메모의 확인 표시를 읽습니다.

## 다음 단계의 코딩 도구에 전달할 규칙

[AGENTS.md](AGENTS.md)를 먼저 읽히고 한 번에 한 제작 단위만 요청하세요. 2단계부터는 자료 보호를 구현할 때 `public/data.json`을 복사하는 1단계 빌드 흐름도 함께 바꿔야 합니다. 3단계 이후의 로그인, 허용 경로, 5단계의 원본 API 주소, 6단계 이후 정책 규칙은 해당 단계 원고와 계약에 맞춰 추가합니다. 비밀번호·토큰·서버 전용 키·실제 학생 기록을 코드, Git, 제출 묶음에 넣지 않습니다.

`src/decider.mjs`와 `src/detect.mjs`의 로컬 시험은 반 엔진이나 운영 심판의 결과가 아닙니다. 1단계 이후 제출 묶음 계약 `aleph.defense.submission.v2`는 `scripts/bundle.mjs`에 남아 있으며, 코딩 도구가 해당 단계의 최신 배포 주소와 Git 원격을 맞춘 뒤 사용합니다.
