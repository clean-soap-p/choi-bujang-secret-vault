// 11단계: 기기 승인 요청과 상태 확인 API.
// - POST /api/devices/register : 로그인한 사용자가 이 기기의 공개키를 등록 요청(승인 대기 pending 으로만 저장)
//                              개인키를 가진 기기인지 확인하려고, 같은 서명 규칙으로 서명한 요청만 받습니다.
// - GET  /api/devices/status : 이 기기(서명 필요)의 승인 상태만 돌려줍니다. 자료는 돌려주지 않습니다.
// - 승인은 서버 쪽 관리자 조치로만 됩니다(public.devices.status='approved'). 이 API에는 승인하는 기능이 없습니다.
import { createHash } from 'node:crypto';
import { authenticate, deny, readJsonBody, send } from './notes-api.mjs';
import { DEVICE_HEADERS, bodyDigest, canonicalQuery, checkSignature, devicePublicKey, signingText } from './device-auth.mjs';

const MAX_SKEW_SECONDS = 120;
const LABEL_MAX = 60;
const sha256Hex = text => createHash('sha256').update(text, 'utf8').digest('hex');
const header = (request, name) => {
  const value = request.headers?.[name];
  return Array.isArray(value) ? value[0] : value;
};

export async function handleDeviceRegister(request, response, deps) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  // 등록 요청은 아직 승인 전 기기이므로 "승인된 기기" 검사는 하지 않고, 아래에서 공개키로 서명을 직접 확인합니다.
  const ctx = await authenticate(request, response, { ...(deps ?? {}), deviceCheck: async () => ({ ok: true }) }, { path: '/api/devices/register' })
    .catch(() => null);
  if (!ctx) return;
  const { user, db } = ctx;

  const input = readJsonBody(request);
  const key = devicePublicKey(input?.publicKey);
  if (!key) return deny(response, 400, 'INVALID_DEVICE_KEY', 'device_key_invalid', { message: 'EC P-256 공개키(JWK)만 받습니다.' });
  const label = typeof input?.label === 'string' ? input.label.slice(0, LABEL_MAX) : '';

  // 개인키 보유 확인: 이 공개키로 검증되는 서명이어야 합니다.
  const timestamp = header(request, DEVICE_HEADERS.timestamp);
  const nonce = header(request, DEVICE_HEADERS.nonce);
  const signature = header(request, DEVICE_HEADERS.signature);
  if (header(request, DEVICE_HEADERS.id) !== key.deviceId || !/^\d{9,11}$/u.test(timestamp ?? '')
      || Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > MAX_SKEW_SECONDS || !nonce) {
    return deny(response, 401, 'DEVICE_SIGNATURE_INVALID', 'device_proof_missing');
  }
  const authorization = header(request, 'authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const text = signingText({ method: 'POST', path: '/api/devices/register', query: canonicalQuery(request.query),
    bodySha256: bodyDigest('POST', request.body), timestamp, nonce, tokenSha256: sha256Hex(token) });
  if (!checkSignature(key.jwk, text, signature)) return deny(response, 401, 'DEVICE_SIGNATURE_INVALID', 'device_proof_mismatch');

  const { data: existing, error: readError } = await db.from('devices')
    .select('id, owner_id, status').eq('id', key.deviceId).maybeSingle();
  if (readError) return send(response, 502, { error: 'DEVICE_DB_FAILED' });
  if (existing && existing.owner_id !== user.userId) return deny(response, 409, 'DEVICE_OWNED_BY_OTHER', 'device_owner_mismatch');
  if (!existing) {
    const { error } = await db.from('devices').insert({ id: key.deviceId, owner_id: user.userId, public_jwk: key.jwk, status: 'pending', label });
    if (error) return send(response, 502, { error: 'DEVICE_DB_FAILED' });
  }
  console.info(`device register: ${existing ? existing.status : 'pending'}`);
  send(response, existing ? 200 : 201, { deviceId: key.deviceId, status: existing?.status ?? 'pending',
    message: '승인 요청을 받았습니다. 서버 관리자가 승인하기 전에는 자료를 열 수 없습니다.' });
}

export async function handleDeviceStatus(request, response, deps) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const ctx = await authenticate(request, response, deps, { path: '/api/devices/status', requireApprovedDevice: false });
  if (!ctx) return;
  const approved = ctx.device.status === 'approved' && (!ctx.device.expiresAt || Date.parse(ctx.device.expiresAt) > Date.now());
  send(response, 200, { deviceId: ctx.device.deviceId, status: approved ? 'approved' : ctx.device.status === 'approved' ? 'expired' : ctx.device.status, approved });
}
