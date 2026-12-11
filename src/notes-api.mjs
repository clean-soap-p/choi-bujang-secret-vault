// 3~4단계: 로그인 확인과 소유자 검사가 붙은 메모 API의 공통 처리.
// - 신원은 시작 틀의 src/verify-login.mjs가 Authorization: Bearer 토큰으로만 확인합니다.
//   브라우저가 본문·쿼리로 보낸 userId·role·owner_id는 읽지도 믿지도 않습니다.
// - DB는 서버 전용 키(SUPABASE_SECRET_KEY)로만 읽고 씁니다. 키는 응답·로그에 넣지 않습니다.
// - 4단계: 읽기·추가·수정·삭제 모두 서버가 검증한 사용자 ID와 DB의 owner_id가 같을 때만 허용합니다.
//   조건이 맞지 않으면 기본 거부합니다. 남의 메모는 있는지 여부도 알리지 않도록 404로 답합니다.
// - 8단계: 응답마다 자원 ID 머리글(X-Resource-Id: note:<id> · notes:list)을 붙여 메모 구역을 표시하고,
//   거부할 때는 짧은 사유 코드(reason)를 응답과 서버 로그에 남깁니다(사용자 ID·본문·토큰은 로그에 넣지 않음).
//   화면 메뉴나 요청 본문의 role·owner_id는 권한 근거로 쓰지 않습니다.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createLoginVerifier } from './verify-login.mjs';
import { saveFirstBackup } from './note-backup.mjs';
import { verifyDeviceRequest } from './device-auth.mjs';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const TITLE_MAX = 200;
const BODY_MAX = 4000;

let cached;
function defaultDeps() {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new Error('missing_server_env');
  const config = JSON.parse(readFileSync(new URL('../aleph.config.json', import.meta.url), 'utf8'));
  cached = {
    verify: createLoginVerifier({ config, supabaseSecretKey: secretKey }),
    db: createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }),
  };
  return cached;
}

export const send = (response, status, body) => {
  response.status(status).json(body);
};

// 8단계: 서버가 요청마다 구역을 구별하는 자원 ID 표시
export const markResource = (response, resourceId) => response.setHeader('X-Resource-Id', resourceId);

// 8단계: 거부 사유를 짧게 남깁니다(응답의 reason + 서버 로그 한 줄).
export function deny(response, status, error, reason, extra = {}) {
  console.info(`api deny: ${reason}`);
  send(response, status, { error, reason, ...extra });
}

const toNote = row => ({ id: row.id, title: row.title, body: row.content });

export function readJsonBody(request) {
  const raw = request.body;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* 아래에서 형식 오류로 처리 */ }
  }
  return null;
}

export function validText(value, max, { allowEmpty }) {
  return typeof value === 'string' && value.length <= max && (allowEmpty || value.trim().length > 0);
}

// 모든 요청의 공통 입구: 헤더 설정 → 서버 설정 확인 → 로그인 토큰 검사 → (11단계) 승인된 기기 서명 검사.
// path 는 서명 대상 경로(화면이 부른 경로)입니다. 넘기지 않으면 기기 검사를 못 하므로 거부합니다(기본 거부).
export async function authenticate(request, response, deps, { path, requireApprovedDevice = true } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  let resolved;
  try {
    resolved = deps?.verify && deps?.db ? deps : { ...defaultDeps(), ...(deps ?? {}) };
  } catch {
    console.error('notes api: 서버 설정(환경변수 또는 aleph.config.json)을 확인하세요.');
    send(response, 500, { error: 'NOTES_API_NOT_CONFIGURED' });
    return null;
  }
  let user = null;
  try {
    user = await resolved.verify(request.headers?.authorization);
  } catch {
    user = null;
  }
  if (!user?.userId) {
    response.setHeader('WWW-Authenticate', 'Bearer');
    deny(response, 401, 'LOGIN_REQUIRED', 'login_required', { message: '로그인이 필요합니다. 유효한 로그인 토큰을 보내 주세요.' });
    return null;
  }
  // 12단계: 작전실 기록(ops_events)에 남길 서버 검증 사용자 ID. 브라우저 값이 아니라 토큰 검증 결과입니다.
  request.alephUserId = user.userId;
  if (typeof path !== 'string' || !path.startsWith('/api/')) {
    deny(response, 403, 'DEVICE_CHECK_UNAVAILABLE', 'device_path_missing');
    return null;
  }
  const device = resolved.deviceCheck
    ? await resolved.deviceCheck(request, { user, path, requireApproved: requireApprovedDevice })
    : await verifyDeviceRequest(request, { user, db: resolved.db, path, requireApproved: requireApprovedDevice });
  if (!device?.ok) {
    deny(response, device?.status ?? 403, device?.error ?? 'DEVICE_NOT_APPROVED', device?.reason ?? 'device_not_approved',
      { message: '승인된 기기의 서명이 있어야 자료를 볼 수 있습니다.' });
    return null;
  }
  request.alephDeviceId = device.deviceId ?? null;
  return { user, db: resolved.db, device };
}

// 12단계: 작전실 기록용 서버 DB(서버 전용 키). 설정이 없으면 null(기록 생략).
export function serverDb() {
  try { return defaultDeps().db; } catch { return null; }
}

export function dbFailed(response, error) {
  console.error('notes api: DB 처리 실패', error?.code ?? 'unknown');
  send(response, 502, { error: 'NOTES_DB_FAILED' });
}

// /api/notes : GET(내 메모 목록), POST(추가)
export async function handleCollection(request, response, deps) {
  if (!['GET', 'POST'].includes(request.method)) {
    response.setHeader('Allow', 'GET, POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const ctx = await authenticate(request, response, deps, { path: '/api/notes' });
  if (!ctx) return;
  const { user, db } = ctx;

  if (request.method === 'GET') {
    // 로그인 사용자 본인 소유의 메모만 돌려줍니다.
    const { data, error } = await db.from('notes')
      .select('id, title, content')
      .eq('owner_id', user.userId)
      .order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return dbFailed(response, error);
    markResource(response, 'notes:list');
    send(response, 200, data.map(toNote));
    return;
  }

  const input = readJsonBody(request);
  if (!input) {
    send(response, 400, { error: 'INVALID_JSON', message: '{id,title,body} 형식의 JSON을 보내 주세요.' });
    return;
  }
  const id = input.id === undefined || input.id === null || input.id === '' ? randomUUID() : input.id;
  if (typeof id !== 'string' || !UUID.test(id)) {
    send(response, 400, { error: 'INVALID_ID', message: 'id는 UUID여야 합니다.' });
    return;
  }
  if (!validText(input.title, TITLE_MAX, { allowEmpty: false })
      || !validText(input.body ?? '', BODY_MAX, { allowEmpty: true })) {
    send(response, 400, { error: 'INVALID_NOTE', message: `title(1~${TITLE_MAX}자)과 body(${BODY_MAX}자 이하)를 확인해 주세요.` });
    return;
  }
  // owner_id는 서버가 확인한 사용자 ID로만 채웁니다(본문의 owner_id·userId는 무시).
  const row = { id: id.toLowerCase(), owner_id: user.userId, title: input.title, content: input.body ?? '' };
  const { error } = await db.from('notes').insert(row);
  if (error) {
    if (error.code === '23505') {
      send(response, 409, { error: 'NOTE_ID_EXISTS', message: '같은 id의 메모가 이미 있습니다.' });
      return;
    }
    return dbFailed(response, error);
  }
  // 10단계: 처음 버전을 비공개 사본(note_backups)에 내용 해시와 함께 남깁니다.
  await saveFirstBackup(db, row);
  markResource(response, `note:${id.toLowerCase()}`);
  send(response, 201, { id: id.toLowerCase() });
}

// /api/notes/:id : GET(한 건), PUT(수정), DELETE(삭제)
// 모든 쿼리에 id와 함께 owner_id = 검증된 사용자 ID 조건을 붙입니다. 맞는 행이 없으면 404.
export async function handleItem(request, response, deps) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) {
    response.setHeader('Allow', 'GET, PUT, DELETE');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const rawId = Array.isArray(request.query?.id) ? request.query.id[0] : request.query?.id;
  const ctx = await authenticate(request, response, deps, { path: `/api/notes/${typeof rawId === 'string' ? rawId : ''}` });
  if (!ctx) return;
  const { user, db } = ctx;

  if (typeof rawId !== 'string' || !UUID.test(rawId)) {
    deny(response, 404, 'NOTE_NOT_FOUND', 'not_owner_or_missing');
    return;
  }
  const id = rawId.toLowerCase();
  markResource(response, `note:${id}`);

  if (request.method === 'GET') {
    const { data, error } = await db.from('notes').select('id, title, content')
      .eq('id', id).eq('owner_id', user.userId).maybeSingle();
    if (error) return dbFailed(response, error);
    if (!data) return deny(response, 404, 'NOTE_NOT_FOUND', 'not_owner_or_missing');
    send(response, 200, toNote(data));
    return;
  }

  if (request.method === 'DELETE') {
    const { data, error } = await db.from('notes').delete()
      .eq('id', id).eq('owner_id', user.userId).select('id');
    if (error) return dbFailed(response, error);
    if (!data?.length) return deny(response, 404, 'NOTE_NOT_FOUND', 'not_owner_or_missing');
    send(response, 200, { id });
    return;
  }

  const input = readJsonBody(request);
  if (!input) {
    send(response, 400, { error: 'INVALID_JSON', message: '{title,body} 형식의 JSON을 보내 주세요.' });
    return;
  }
  // 새 행의 소유자도 본인이어야 합니다. 본문으로 소유자를 바꾸려는 요청은 거부하고,
  // owner_id 칸은 수정 대상에 절대 넣지 않습니다.
  for (const key of ['owner_id', 'ownerId', 'userId', 'user_id']) {
    if (input[key] !== undefined && input[key] !== user.userId) {
      deny(response, 403, 'OWNER_CHANGE_FORBIDDEN', 'owner_change_denied', { message: '메모 소유자는 바꿀 수 없습니다.' });
      return;
    }
  }
  const changes = {};
  if (input.title !== undefined) {
    if (!validText(input.title, TITLE_MAX, { allowEmpty: false })) {
      send(response, 400, { error: 'INVALID_NOTE', message: `title은 1~${TITLE_MAX}자여야 합니다.` });
      return;
    }
    changes.title = input.title;
  }
  if (input.body !== undefined) {
    if (!validText(input.body, BODY_MAX, { allowEmpty: true })) {
      send(response, 400, { error: 'INVALID_NOTE', message: `body는 ${BODY_MAX}자 이하여야 합니다.` });
      return;
    }
    changes.content = input.body;
  }
  if (!Object.keys(changes).length) {
    send(response, 400, { error: 'INVALID_NOTE', message: 'title 또는 body 중 하나는 보내 주세요.' });
    return;
  }
  changes.updated_at = new Date().toISOString();
  // 기존 행 조건(id + 본인 소유)에 맞는 행만 고칩니다. 남의 행이면 0건 → 404.
  const { data, error } = await db.from('notes').update(changes)
    .eq('id', id).eq('owner_id', user.userId)
    .select('id, title, content').maybeSingle();
  if (error) return dbFailed(response, error);
  if (!data) return deny(response, 404, 'NOTE_NOT_FOUND', 'not_owner_or_missing');
  send(response, 200, toNote(data));
}
