// 12단계: 보호 API 응답마다 서버 기록(public.ops_events) 한 줄과 요청 ID 머리글(X-Request-Id)을 남깁니다.
// - 기록 항목: 요청 ID · 시각 · 메서드 · 경로 모양(route) · 응답 코드 · 사유 코드 · 서버가 검증한 사용자 ID · 기기 ID
// - 토큰 · 서명 · 메모 제목/본문 · 이메일은 기록하지 않습니다.
// - 기록은 응답을 보내기 직전에 씁니다(서버 함수가 응답 뒤 멈춰도 기록이 빠지지 않게). 기록이 실패해도 응답은 그대로 갑니다.
import { randomUUID } from 'node:crypto';
import { serverDb } from './notes-api.mjs';

const LOG_TIMEOUT_MS = 1500;
const REASON = /^[a-z0-9_.-]{1,60}$/u;

export function outcomeReason(status, body) {
  if (status < 400) return 'ok';
  const raw = typeof body?.reason === 'string' ? body.reason : typeof body?.error === 'string' ? body.error.toLowerCase() : '';
  return REASON.test(raw) ? raw : 'error';
}

export function withOpsLog(route, handler, { getDb = serverDb } = {}) {
  return async function loggedHandler(request, response) {
    const requestId = randomUUID();
    request.alephRequestId = requestId;
    response.setHeader('X-Request-Id', requestId);
    const originalJson = typeof response.json === 'function' ? response.json.bind(response) : null;
    let pending = null;
    if (originalJson) {
      response.json = body => {
        const status = Number(response.statusCode) || 200;
        const row = {
          request_id: requestId, at: new Date().toISOString(),
          owner_id: request.alephUserId ?? null, device_id: request.alephDeviceId ?? null,
          method: String(request.method ?? 'GET').toUpperCase().slice(0, 10),
          route: typeof route === 'function' ? route(request) : route, status,
          reason: outcomeReason(status, body),
        };
        pending = record(getDb, row).then(() => originalJson(body));
        return response;
      };
    }
    await handler(request, response);
    if (pending) await pending;
  };
}

async function record(getDb, row) {
  let db = null;
  try { db = getDb(); } catch { db = null; }
  if (!db) return;
  let timer;
  try {
    await Promise.race([
      db.from('ops_events').insert(row).then(({ error }) => {
        if (error) console.error('ops log: 기록 실패', error.code ?? 'unknown');
      }),
      new Promise(resolve => { timer = setTimeout(resolve, LOG_TIMEOUT_MS); }),
    ]);
  } catch {
    console.error('ops log: 기록 실패');
  } finally {
    clearTimeout(timer);
  }
}
