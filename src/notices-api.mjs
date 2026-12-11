// 8단계: 반 공지 구역 API.
// - 반 공지(/api/notices, /api/notices/:id)는 로그인한 사람의 읽기(GET)만 허용하고, 쓰기는 누구에게나 거부합니다.
// - 공지 추가·수정·삭제는 서버의 관리 경로(/api/admin/notices…)에서만 하며, 서버가 검증한 사용자 ID가
//   DB의 강사 목록(public.instructors)에 있을 때만 허용합니다. 화면 메뉴·요청 본문의 role은 믿지 않습니다.
// - 응답마다 자원 ID 머리글(X-Resource-Id: notice:<id> · notices:list)로 메모 구역과 구별합니다.
import { randomUUID } from 'node:crypto';
import { UUID, authenticate, dbFailed, deny, markResource, readJsonBody, send, validText } from './notes-api.mjs';

const TITLE_MAX = 200;
const BODY_MAX = 4000;
const READ_ONLY = ['GET'];
const toNotice = row => ({ id: row.id, title: row.title, body: row.body });

function rawQueryId(request) {
  const raw = Array.isArray(request.query?.id) ? request.query.id[0] : request.query?.id;
  return typeof raw === 'string' ? raw : '';
}

function readId(request) {
  const raw = Array.isArray(request.query?.id) ? request.query.id[0] : request.query?.id;
  return typeof raw === 'string' && UUID.test(raw) ? raw.toLowerCase() : null;
}

// 저장된 강사 권한을 서버에서 다시 확인합니다(요청 본문·화면의 role은 쓰지 않음).
async function isInstructor(db, userId) {
  const { data, error } = await db.from('instructors').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

// GET /api/notices : 반 공지 목록(읽기 전용)
export async function handleNoticeCollection(request, response, deps) {
  const ctx = await authenticate(request, response, deps, { path: '/api/notices' });
  if (!ctx) return;
  if (!READ_ONLY.includes(request.method)) {
    response.setHeader('Allow', 'GET');
    deny(response, 403, 'NOTICE_READ_ONLY', 'notice_write_denied', { message: '반 공지는 읽기만 할 수 있습니다.' });
    return;
  }
  const { data, error } = await ctx.db.from('notices').select('id, title, body').order('created_at', { ascending: false });
  if (error || !Array.isArray(data)) return dbFailed(response, error);
  markResource(response, 'notices:list');
  send(response, 200, data.map(toNotice));
}

// GET /api/notices/:id : 반 공지 한 건(읽기 전용)
export async function handleNoticeItem(request, response, deps) {
  const ctx = await authenticate(request, response, deps, { path: `/api/notices/${rawQueryId(request)}` });
  if (!ctx) return;
  if (!READ_ONLY.includes(request.method)) {
    response.setHeader('Allow', 'GET');
    deny(response, 403, 'NOTICE_READ_ONLY', 'notice_write_denied', { message: '반 공지는 읽기만 할 수 있습니다.' });
    return;
  }
  const id = readId(request);
  if (!id) return deny(response, 404, 'NOTICE_NOT_FOUND', 'notice_missing');
  markResource(response, `notice:${id}`);
  const { data, error } = await ctx.db.from('notices').select('id, title, body').eq('id', id).maybeSingle();
  if (error) return dbFailed(response, error);
  if (!data) return deny(response, 404, 'NOTICE_NOT_FOUND', 'notice_missing');
  send(response, 200, toNotice(data));
}

async function requireInstructor(request, response, deps, path) {
  const ctx = await authenticate(request, response, deps, { path });
  if (!ctx) return null;
  let allowed = false;
  try {
    allowed = await isInstructor(ctx.db, ctx.user.userId);
  } catch (error) {
    dbFailed(response, error);
    return null;
  }
  if (!allowed) {
    deny(response, 403, 'INSTRUCTOR_ONLY', 'not_instructor', { message: '공지 관리는 강사만 할 수 있습니다.' });
    return null;
  }
  return ctx;
}

function readNoticeInput(request, response, { requireTitle }) {
  const input = readJsonBody(request);
  if (!input) {
    send(response, 400, { error: 'INVALID_JSON', message: '{title,body} 형식의 JSON을 보내 주세요.' });
    return null;
  }
  const changes = {};
  if (input.title !== undefined || requireTitle) {
    if (!validText(input.title, TITLE_MAX, { allowEmpty: false })) {
      send(response, 400, { error: 'INVALID_NOTICE', message: `title은 1~${TITLE_MAX}자여야 합니다.` });
      return null;
    }
    changes.title = input.title;
  }
  if (input.body !== undefined) {
    if (!validText(input.body, BODY_MAX, { allowEmpty: true })) {
      send(response, 400, { error: 'INVALID_NOTICE', message: `body는 ${BODY_MAX}자 이하여야 합니다.` });
      return null;
    }
    changes.body = input.body;
  }
  if (!Object.keys(changes).length) {
    send(response, 400, { error: 'INVALID_NOTICE', message: 'title 또는 body 중 하나는 보내 주세요.' });
    return null;
  }
  return changes;
}

// POST /api/admin/notices : 강사만 공지 추가
export async function handleAdminNoticeCollection(request, response, deps) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const ctx = await requireInstructor(request, response, deps, '/api/admin/notices');
  if (!ctx) return;
  const changes = readNoticeInput(request, response, { requireTitle: true });
  if (!changes) return;
  const id = randomUUID();
  const { error } = await ctx.db.from('notices').insert({ id, title: changes.title, body: changes.body ?? '' });
  if (error) return dbFailed(response, error);
  markResource(response, `notice:${id}`);
  send(response, 201, { id });
}

// PUT·DELETE /api/admin/notices/:id : 강사만 공지 수정·삭제
export async function handleAdminNoticeItem(request, response, deps) {
  if (!['PUT', 'DELETE'].includes(request.method)) {
    response.setHeader('Allow', 'PUT, DELETE');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const ctx = await requireInstructor(request, response, deps, `/api/admin/notices/${rawQueryId(request)}`);
  if (!ctx) return;
  const id = readId(request);
  if (!id) return deny(response, 404, 'NOTICE_NOT_FOUND', 'notice_missing');
  markResource(response, `notice:${id}`);
  if (request.method === 'DELETE') {
    const { data, error } = await ctx.db.from('notices').delete().eq('id', id).select('id');
    if (error) return dbFailed(response, error);
    if (!data?.length) return deny(response, 404, 'NOTICE_NOT_FOUND', 'notice_missing');
    send(response, 200, { id });
    return;
  }
  const changes = readNoticeInput(request, response, { requireTitle: false });
  if (!changes) return;
  changes.updated_at = new Date().toISOString();
  const { data, error } = await ctx.db.from('notices').update(changes).eq('id', id).select('id, title, body').maybeSingle();
  if (error) return dbFailed(response, error);
  if (!data) return deny(response, 404, 'NOTICE_NOT_FOUND', 'notice_missing');
  send(response, 200, toNotice(data));
}
