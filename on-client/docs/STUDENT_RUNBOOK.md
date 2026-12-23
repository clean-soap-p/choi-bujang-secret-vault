# 케셰브 학생 실행 설명서 (STUDENT_RUNBOOK)

이 문서는 4차 방어전 「케셰브」 보안 Agent(13~20단계 학생 구현)를 다른 사람이 같은 순서로 실행·확인할 수 있게 정리한 학생 문서입니다. 제공 문서(`on-client/docs/` 의 다른 파일)는 고치지 않았습니다.

표기 규칙
- **실제 확인**: 직접 실행해 결과를 본 것(어디서 실행했는지 함께 적음)
- **모의 입력**: 브라우저에서 `renderXxx()` 에 가짜 입력을 넣어 화면만 점검한 것
- **코드 읽음**: 파일을 읽어서만 확인하고 실행하지 않은 것
- **미확인**: 확인하지 못한 것. 성공했다고 쓰지 않습니다.

---

## 1. 목적과 기능

- 목적: 직원(학생 본인)이 업무 앱에 접속할 때 로그인·기기·세션 상태, 접속 판정, 보안 기록, AI 사건 설명, 보안 조치 상태, 설치 패키지 취약점 정보를 **확인 불가·실패를 정상처럼 보이지 않게** 보여 주는 로컬 보안 Agent 화면입니다.
- 화면 메뉴(실제 버튼 이름): 「보호 현황」 · 「업무 앱」 · 「보안 기록」
- 학생이 만든 것: `on-client/student/extension.mjs` 의 `createStudentView()` 가 돌려주는 표시 함수 8개(아래 4장 표). 모든 화면은 `document.createElement` 와 `textContent` 로만 만듭니다(innerHTML 사용 안 함).

## 2. 지원 환경과 버전

| 항목 | 값 | 근거 |
|---|---|---|
| 시작 틀 | alekov-client-starter **0.2.22** | `on-client/package.json` 의 `version` (코드 읽음) |
| Node.js 수업 기준 | **24.19.0** | `package.json` 의 `engines.node` (코드 읽음) |
| Node.js 실행 허용 범위 | 22~24 (24.19.0 이 아니면 참고 문구만 출력) | `tools/start-alekov.ps1` 2) Node.js 확인 (코드 읽음) |
| 추가 패키지 설치 | 없음. `package.json` 에 dependencies 가 없어 `npm install` 이 필요 없습니다 | `package.json` (코드 읽음) |
| 운영체제 | Windows + Windows PowerShell 5.1 (실행 도구가 `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe` 를 사용) | `tools/start-alekov.ps1` (코드 읽음) |
| 브라우저 | Chrome 계열 | 점검에 사용 |
| 실제로 점검한 환경 | Linux 점검 환경, Node.js **v22.23.5**, `node src/server.mjs --demo`, Chrome(헤드리스) | **실제 확인** (예제 모드만) |
| 학원 Windows PC 재현 (22단계) | 설치된 Node **v26.14.0** 은 실행 도구가 거부 → Node **v24.19.0** 을 그 창에서만 써서 `-Demo` 실행·종료·재실행 성공 | **실제 확인** — [`RELEASE_RECORD.md`](RELEASE_RECORD.md) 3장 |

지원하지 않거나 확인하지 않은 것
- macOS·Linux 에서 `start-alekov.ps1` 실행: 지원하지 않음(PowerShell 5.1 용 도구).
- 설치형 전체 앱(바탕화면 바로가기): 이 문서 범위 밖. `start-alekov.ps1` 은 설치형 앱을 켜지 않습니다.
- 실제 SDP 연결·실제 AI 설명 성공·실제 조치 집행·실제 OSV 조회: **미확인**(운영 측 준비 전).

## 3. 폴더 구조 (실제 경로)

```
choi-bujang-secret-vault\              ← Git 최상위 폴더(1~12단계 자료실 + 4차 on-client)
├─ README.md                           ← 단계별 기록(4차 13~21단계 포함)
└─ on-client\                          ← 케셰브 앱 폴더(PowerShell 을 여기서 엽니다)
   ├─ package.json                     ← 이름·버전·실행 스크립트(start / demo / check)
   ├─ .env.example                     ← 비밀 없는 설정 견본(ON_PORT=5189 등)
   ├─ src\server.mjs                   ← [제공] 로컬 앱 서버(127.0.0.1 에서만 대기)
   ├─ src\engine.mjs, src\engine\      ← [제공] 접근 제어·XDR 연결 엔진(예제/연결/연결 없음)
   ├─ src\ai\                          ← [제공] AI 게이트웨이 연결·앱 권한·사건 설명 검사
   ├─ src\connection\                  ← [제공] 계정 연결(확인 번호 로그인) 호스트
   ├─ src\actions\                     ← [제공] 조치 준비·집행·결과 재조회
   ├─ src\vulnerabilities\             ← [제공] package-lock 대조·OSV 조회
   ├─ public\index.html, app.js 등     ← [제공] 화면·요청·검사·세대 관리
   ├─ student\extension.mjs            ← [학생] 표시 함수 8개 (이 프로젝트에서 학생이 고친 유일한 코드)
   ├─ student\engine-adapter.mjs       ← [제공 견본] 기존 서버 연결 어댑터(수정 안 함)
   ├─ tools\start-alekov.ps1           ← [제공] Windows 실행 도구
   └─ docs\STUDENT_RUNBOOK.md          ← [학생] 이 문서
```

비밀 값(열쇠·토큰·비밀번호)은 이 저장소에 없습니다. `.env` 같은 파일은 `.gitignore` 로 제출에서 빠지며, `.env.example` 만 견본으로 들어 있습니다. 계정 연결 정보는 실행 도구가 사용자 폴더의 `.aleph-keshev-<해시>` 폴더에 따로 준비합니다(저장소 밖).

## 4. 학생 작성 부분과 제공 부분의 경계

| 단계 | 학생 함수 (`student/extension.mjs`) | 제공 코드가 하는 일 (수정 안 함) | 학생 칸 위치 |
|---|---|---|---|
| 13 | `renderIdentity({me,devices,sessions})` | `/api/me`·`/api/devices`·`/api/sessions` 요청·응답 형식 검사 | 보호 현황 「현재 로그인」 아래 「학생 구현 표시」 |
| 14 | `renderDecision({status,mode,data?,error?,appId})` | `/api/access` 요청, 판정 형식 검사 | 업무 앱 「판정 결과」 아래 |
| 15·16 | `renderEvents(...)` (필터·상세·미지원 조치 안내) | `/api/events` 요청·형식 검사 | 보안 기록 「접속·XDR 기록」 아래 |
| 16 | `renderStatus(...)` (알림·기기·세션·도움정보 6개 값) | `/api/diagnostics` 등 요청 | 보호 현황 「학생 상태·알림 표시」 |
| 17 | `renderAiConnection(...)` | AI 연결 점검 요청·응답 검사 | 「학생 AI 연결 표시」 |
| 17·18 | `renderExplanation({event,explanation,checkedAt})` | `/api/ai/explain` 요청, 근거 ID·조치·executed 검사, 늦은 응답 버림 | 「학생 AI 사건 설명」 |
| 19 | `renderAction(...)` | 「조치 준비」·「대상과 조치를 확인했으며 집행합니다」·「원천 결과만 재조회」·「조치 화면 취소」 버튼, 확인 티켓 보관, POST 요청 | 「학생 조치 상태 표시」 |
| 20 | `renderVulnerabilities({status,mode,data?,error?})` | `/api/vulnerabilities` 요청, 결과 정규화, 취소·늦은 응답 버림 | 「학생 패키지 조회 표시」 |

경계 원칙
- 학생 함수는 **받은 입력을 그리기만** 합니다. 요청·자동 재시도·버튼(16단계 복사 버튼과 15단계 상세 버튼 제외)·POST·티켓 저장을 하지 않습니다.
- 호출마다 새 DOM 을 만들어 다시 불러오기·새 입력 때 이전 값이 남지 않습니다.
- 제공 코드(`public/app.js`, `src/`)와 판정·인증 설정은 수정하지 않았습니다.

## 5. 구성도

### 5-1. Mermaid

```mermaid
flowchart LR
  B["브라우저<br/>http://127.0.0.1:5189/<br/>public/index.html + app.js<br/>+ student/extension.mjs(학생 표시)"]
  S["로컬 앱 서버<br/>on-client/src/server.mjs<br/>127.0.0.1:5189 에서만 대기"]
  E["접근 제어·XDR 연결 엔진<br/>src/engine.mjs → student/engine-adapter.mjs<br/>→ src/engine/sdp-host.mjs (개인 SDP 호스트)"]
  D["예제 자료<br/>demoEngine() (--demo 일 때)"]
  N["계정 연결 호스트<br/>src/connection/ (확인 번호 로그인)"]
  A["AI 게이트웨이(수업용)<br/>src/ai/connection.mjs 에 지정된 주소"]
  X["조치 처리<br/>src/actions/ → 연동 시스템(SDP) 집행기"]
  O["OSV 공개 DB<br/>https://api.osv.dev/v1/querybatch"]
  B -- "GET /api/me·apps·events·devices·sessions·diagnostics<br/>POST /api/access" --> S
  B -- "POST /api/ai/check·/api/ai/explain" --> S
  B -- "POST /api/actions/prepare·execute·result" --> S
  B -- "GET /api/vulnerabilities" --> S
  S --> E
  S -.-> D
  S --> N
  N --> A
  S --> A
  S --> X
  S -- "허용 목록의 공개 패키지만" --> O
```

### 5-2. 같은 내용을 글(ASCII)로

```
[브라우저 http://127.0.0.1:5189/]
   │  public/app.js 가 요청·검사, student/extension.mjs 가 학생 칸 표시
   ▼
[로컬 앱 서버 src/server.mjs  (127.0.0.1:5189)]
   ├─▶ 접근 제어·XDR 엔진 (src/engine.mjs → student/engine-adapter.mjs → 개인 SDP 호스트)
   │      · --demo 면 예제 자료(demoEngine)를 씀
   │      · SDP 설정 없이 실행하면 「연결 없음」(ENGINE_NOT_CONNECTED) — 학생 정상 상태
   ├─▶ 계정 연결 호스트 (src/connection/) ─▶ AI 게이트웨이 (src/ai/)
   ├─▶ AI 게이트웨이 (AI 연결 점검·사건 설명)
   ├─▶ 조치 처리 (src/actions/ → 연동 시스템 집행기, 운영 측 준비 전)
   └─▶ OSV 공개 DB (src/vulnerabilities/osv.mjs, 허용된 공개 패키지만)
```

### 5-3. 표로

| 화면 기능 | 브라우저 → 서버 요청 | 서버가 연결하는 곳 | 학생 함수 |
|---|---|---|---|
| 로그인·기기·세션 | GET `/api/me` `/api/devices` `/api/sessions` | 접근 제어 엔진 | `renderIdentity`, `renderStatus` |
| 업무 앱 판정 | GET `/api/apps`, POST `/api/access` | 접근 제어 엔진 | `renderDecision` |
| 보안 기록 | GET `/api/events` | 접근 제어·XDR 엔진 | `renderEvents` |
| 도움정보 | GET `/api/diagnostics` | 서버 자체 | `renderStatus` |
| AI 연결 점검 | `/api/ai/check` | 계정 연결 호스트 → AI 게이트웨이 | `renderAiConnection` |
| AI 사건 설명 | `/api/ai/explain` | AI 게이트웨이 | `renderExplanation` |
| 보안 조치 | `/api/actions/prepare` `execute` `result` | 연동 시스템 집행기 | `renderAction` |
| 패키지 취약점 | GET `/api/vulnerabilities` | package-lock 대조 → OSV | `renderVulnerabilities` |

## 6. 실행 절차 (Windows)

### 6-1. PowerShell 을 여는 위치
1. 파일 탐색기에서 `문서\choi-bujang-secret-vault\on-client` 폴더를 엽니다.
2. 또는 PowerShell 에서 이동합니다:
   ```powershell
   cd $HOME\Documents\choi-bujang-secret-vault\on-client
   ```

### 6-2. 실행 명령 (택1)

| 목적 | 명령 (on-client 에서) | 무엇이 켜지나 |
|---|---|---|
| **수업 기준 실행** (계정 연결·AI 점검 가능) | `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1` | 실제 연결 모드. 계정 연결 보관소를 준비한 뒤 서버 실행 |
| 예제 자료로 화면만 보기 | `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1 -Demo` | 예제 모드(AI·SDP 연결 안 함) |
| 포트 5189 가 사용 중일 때 | `... start-alekov.ps1 -Port 5190` | 다른 포트로 실행 |
| (참고) 예제 모드 직접 실행 | `npm run demo` (= `node src/server.mjs --demo`) | 예제 모드 |

- `-ExecutionPolicy Bypass` 는 이 한 번의 실행에만 적용되며 컴퓨터 설정을 바꾸지 않습니다(도구 머리말).
- `npm start` 로 켜면 계정 연결 호스트 없이 떠서 AI 연결이 **`NATIVE_HOST_DISABLED`** 로 막힙니다. AI 를 쓰려면 실행 도구로 켭니다.

### 6-3. 브라우저 주소
- `http://127.0.0.1:5189/` (포트를 바꿨으면 그 번호). 서버는 `127.0.0.1` 에서만 대기하며 다른 PC 에서는 접속되지 않습니다.

### 6-4. 정상 시작 신호 (실행 도구가 출력하는 문구)
1. (실제 연결 모드) `계정 연결 준비가 끝났습니다. 앱에서 확인 번호로 로그인·승인을 진행하세요.`
2. `케셰브가 켜졌습니다. 브라우저에서 http://127.0.0.1:5189/ 을 여세요.`
3. `서버가 응답한 것만 확인했습니다. AI 연결 상태는 화면에서 따로 확인해 주세요.`
4. `끄려면 이 창에서 Ctrl+C 를 누르세요.`

- 직접 `node src/server.mjs --demo` 로 켜면 `케셰브 예제: http://127.0.0.1:5189` 가 출력됩니다(**실제 확인**, Linux 점검 환경).
- 신호 2·3 은 "서버가 응답했다"는 뜻일 뿐 AI 연결 성공이 아닙니다.

### 6-5. 종료와 재실행
1. 서버를 켠 PowerShell 창에서 **Ctrl+C**. (`-Background` 로 켰다면 안내된 프로세스 번호의 node 를 작업 관리자에서 종료)
2. 다시 켤 때는 같은 폴더에서 6-2 의 명령을 다시 실행합니다.
3. 브라우저는 새로고침하거나 위쪽 「다시 불러오기」를 누릅니다. 학생 칸은 새 입력으로 통째로 다시 그려집니다.

### 6-6. 화면에서 확인하는 순서
1. 「보호 현황」: 현재 로그인 → 「학생 구현 표시」에 이름·기기·세션 상태
2. 「업무 앱」: 앱을 골라 접속 요청 → 「판정 결과」와 학생 칸에 허용/거부/추가 확인 필요/확인 불가
3. 「보안 기록」: 학생 칸의 필터(기록 종류·업무 앱·접속 상태)와 「<기록 ID> 상세」
4. 「AI 연결」(실제 연결 모드): 「계정 연결 시작」 → 포털에서 확인 번호 입력 → 「로그인 확인 완료」 → 「AI 연결 시작」 → 승인 → 「승인했으며 연결 확인」 → 「현재 API 연결 점검」
5. 「AI 연결 점검」 카드의 「AI 연결 점검」, 보안 기록의 「AI 설명 요청」
6. 「설치 패키지와 취약점 정보」의 「설치 패키지 조회」

## 7. 오류별 확인·복구 순서

| 화면·창에 보이는 것 | 뜻 | 확인 방법 | 복구 방법 | 관련 코드 |
|---|---|---|---|---|
| `Node.js 가 없습니다…` / `앱은 Node.js 22~24 에서 실행합니다` | Node 미설치·버전 범위 밖(학원 PC 는 v26.14.0 이라 실제로 이 문구가 나옴) | `node --version` | Node.js 24.19.0 설치 뒤 **새** PowerShell 창. 설치할 수 없는 공용 PC 면 공식 zip(`node-v24.19.0-win-x64.zip`)을 프로젝트 밖에 풀고 그 창에서만 `$env:Path = "<푼 폴더>;" + $env:Path` (RELEASE_RECORD 3장 5번) | `tools/start-alekov.ps1` |
| `포트 5189 를 다른 프로그램이 쓰고 있습니다` | 포트 사용 중 | 이미 켠 케셰브 창이 있는지 확인 | 기존 창 Ctrl+C 또는 `-Port 5190` | `tools/start-alekov.ps1` |
| `앱 폴더가 아닙니다…` | 다른 폴더에서 실행 | `Get-Location` 이 `...\on-client` 인지 | 6-1 위치로 이동 | `tools/start-alekov.ps1` |
| 학생 칸 `연결 실패: …` / `요청 실패: …` (TIMEOUT·NETWORK_ERROR) | 서버가 꺼졌거나 응답 없음 | PowerShell 창의 서버가 살아 있는지 | 서버 재실행 후 「다시 불러오기」(자동 재시도 없음) | `public/app.js` 요청 오류 → 학생 함수 |
| `자료 출처: 연결 없음` / ENGINE_NOT_CONNECTED | SDP 설정 없이 실행 | 도움정보의 engine.code | 학생 정상 상태(SDP 연결은 학생 몫 아님) | `src/server.mjs` diagnostics |
| AI 칸 `NATIVE_HOST_DISABLED` | `npm start`·직접 node 로 켬 | 실행 명령 확인 | 실행 도구(`start-alekov.ps1`)로 다시 켬, 그래도면 시작 틀 0.2.22 확인 | `src/server.mjs` |
| AI 칸 `권한 준비 중·확인 불가 [ON_AI_PROVISIONING_PENDING]` | 앱 전용 권한 준비 전 | 계정 연결·AI 승인 진행 여부 | 담당자에게 계정·앱 권한 확인 요청 | `student/extension.mjs` `AI_ERROR_GROUPS` |
| AI 칸 `인증 필요·실패` / `반 사용량·이용 한도` / `이용 시간 아님` | 로그인·한도·시간 문제 | 표시된 code | 안내대로 다시 로그인 또는 담당자 확인 | 같은 표 |
| 설명 칸 `근거 부족·불일치 [ON_AI_INVALID_OUTPUT]` / `AI 설명을 쓸 수 없음` | AI 응답 근거가 기록과 맞지 않음 | 근거 ID 목록 | 기록은 그대로, 필요하면 다시 요청(유료 요청 반복 금지) | `renderExplanationView` |
| 조치 칸 `결과 불명(unknown)` | 집행 결과를 확인 못 함 | requestId·receiptId | 「원천 결과만 재조회」만 사용, 다시 집행 금지 | `renderActionView` |
| 패키지 칸 `조회 준비 미완료(not_configured)` / `아직 조회 안 함(not_checked)` | 조회 대상·허용 목록 미준비 | 코드 PROJECT_NOT_CONFIGURED / NO_APPROVED_PACKAGES | 담당자 준비 사항. 「취약점 없음」이 아님 | `renderVulnerabilitiesView` |
| 패키지 칸 `조회 실패: [CANCELLED]` 등 | 취소·시간 초과 | 표시 code | 「설치 패키지 조회」를 직접 다시 누름 | 같은 함수 |

## 8. 확인 결과 정리

| 기능 | 실제 확인 (Linux 점검 환경, 예제 모드) | 모의 입력 | 미확인 |
|---|---|---|---|
| 13 신원 표시 | 이름·기기·세션 표시, 서버 끔 → 연결 실패·이전 이름 사라짐 | — | Windows 실제 연결 모드 |
| 14 접속 판정 | 예제 앱 3개 허용/거부/추가 확인 필요 | unknown·이상값 | 실제 SDP 판정 |
| 15 보안 기록 | event-01 목록·상세, 다시 불러오기 시 상세 닫힘 | 정렬·필터·빈 목록·오류 | 실제 XDR 기록 |
| 16 상태·알림 | 도움정보 6개 값, 자동 요청 없음, 서버 끔 → 실패 안내 | 시간 초과·빈 값·비밀 비표시 | — |
| 17 AI 연결 | 「AI 연결 점검」 → ON_AI_PROVISIONING_PENDING 원인 안내 | test/verified 성공·오류 9종 | 실제 계정 연결·AI 승인 |
| 18 AI 설명 | 「AI 설명 요청」 → 실패 이유 표시, 성공 표식 없음 | 성공·근거 불일치·executed:true | 실제 AI 설명 성공 |
| 19 조치 상태 | 조치 준비 버튼 0개 + 정상 안내 | 13가지 상태 | 실제 집행·결과 재조회 (UNV) |
| 20 패키지 | 「설치 패키지 조회」 → not_configured 표시 | complete·partial·범위 버전 | 실제 package-lock 대조·OSV 조회 |
| 실행 도구 `start-alekov.ps1` | 학원 Windows PC 에서 `-Demo` 실행·종료·재실행 확인, Node 26 거부 확인 (22단계 재현) | — | `-Demo` 없는 실제 연결 모드 |

AI 나 문서가 추측한 명령·연결 성공은 "실제 확인" 칸에 넣지 않았습니다. 위 표의 "실제 확인" 칸은 개발 중 Linux 점검 환경 결과이고, 학원 Windows PC 에서 새 폴더로 재현한 결과는 [`RELEASE_RECORD.md`](RELEASE_RECORD.md)에 따로 적었습니다.
