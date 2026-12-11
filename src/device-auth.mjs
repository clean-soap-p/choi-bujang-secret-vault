// 11단계: 기기 승인과 요청 서명 확인.
// - 기기 키: 브라우저가 WebCrypto로 만든 ECDSA P-256 키. 개인키는 내보낼 수 없게(extractable:false) 만들고
//   메모리에만 둡니다(localStorage·sessionStorage·IndexedDB에 넣지 않음). 서버에는 공개키만 등록합니다.
// - 승인: 등록 요청은 public.devices 에 'pending'으로만 남습니다. 승인은 서버 쪽 관리자 조치(status='approved')로만 되며,
//   화면의 버튼이나 앱 설치 여부로 승인되지 않습니다.
// - 보호 요청: 모든 자료 API는 로그인 토큰 + 승인된 기기의 서명을 함께 요구합니다.
//   서명 대상(서명 뒤 하나라도 바뀌면 거부): 메서드 · 경로 · 쿼리 · 본문 해시 · 시각 · 1회용 번호 · 로그인 토큰 해시.
// - 토큰 원문·본문·개인키는 저장하거나 로그에 남기지 않습니다.
import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto';

export const DEVICE_HEADERS = Object.freeze({
  id: 'x-aleph-device',
  timestamp: 'x-aleph-timestamp',
  nonce: 'x-aleph-nonce',
  signature: 'x-aleph-signature',
});
const SIGNATURE_VERSION = 'aleph-device-v1';
const MAX_SKEW_SECONDS = 120;
const DEVICE_ID = /^[0-9a-f]{16}$/u;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/u;
const B64URL = /^[A-Za-z0-9_-]+$/u;

const sha256Hex = text => createHash('sha256').update(text, 'utf8').digest('hex');

// 본문을 키 순서와 상관없이 같은 글로 만듭니다(브라우저와 서버가 같은 규칙).
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

export function bodyDigest(method, body) {
  if (!['POST', 'PUT', 'PATCH'].includes(method)) return sha256Hex('');
  if (body === undefined || body === null || body === '') return sha256Hex('');
  if (typeof body === 'object' && !Array.isArray(body) && !Object.keys(body).length) return sha256Hex('');
  let value = body;
  if (typeof body === 'string') {
    try { value = JSON.parse(body); } catch { return sha256Hex(`raw:${body}`); }
  }
  return sha256Hex(canonicalJson(value));
}

// 경로 매개변수(id)를 뺀 나머지 쿼리를 이름순으로 붙입니다. 화면은 쿼리를 보내지 않으므로 보통 빈 글입니다.
export function canonicalQuery(query = {}, routeParams = ['id', 'view']) {
  const entries = [];
  for (const [key, value] of Object.entries(query ?? {})) {
    if (routeParams.includes(key)) continue;
    for (const item of Array.isArray(value) ? value : [value]) entries.push([key, String(item)]);
  }
  entries.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  return entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
}

export function signingText({ method, path, query, bodySha256, timestamp, nonce, tokenSha256 }) {
  return [SIGNATURE_VERSION, method, path, query, bodySha256, timestamp, nonce, tokenSha256].join('\n');
}

// 공개키 JWK(EC P-256)만 받고, 기기 ID는 공개키 지문 앞 16자리로 정합니다.
export function devicePublicKey(jwk) {
  if (!jwk || typeof jwk !== 'object' || jwk.kty !== 'EC' || jwk.crv !== 'P-256'
      || typeof jwk.x !== 'string' || typeof jwk.y !== 'string' || !B64URL.test(jwk.x) || !B64URL.test(jwk.y)
      || jwk.x.length !== 43 || jwk.y.length !== 43 || 'd' in jwk) return null;
  const clean = { crv: 'P-256', kty: 'EC', x: jwk.x, y: jwk.y };
  try { createPublicKey({ key: clean, format: 'jwk' }); } catch { return null; }
  return { jwk: clean, deviceId: sha256Hex(canonicalJson(clean)).slice(0, 16) };
}

export function checkSignature(jwk, text, signatureB64url) {
  if (typeof signatureB64url !== 'string' || !B64URL.test(signatureB64url)) return false;
  const signature = Buffer.from(signatureB64url, 'base64url');
  if (signature.length !== 64) return false;
  try {
    return verifySignature('sha256', Buffer.from(text, 'utf8'),
      { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, signature);
  } catch { return false; }
}

const header = (request, name) => {
  const value = request.headers?.[name];
  return Array.isArray(value) ? value[0] : value;
};

// 보호 요청 확인. 통과하면 { ok: true, deviceId }, 아니면 { ok: false, status, error, reason }.
// requireApproved=false 는 "승인 상태 확인" 요청에만 씁니다(서명은 여전히 필요).
export async function verifyDeviceRequest(request, { user, db, path, requireApproved = true, now = Date.now() }) {
  const deny = (status, error, reason) => ({ ok: false, status, error, reason });
  const deviceId = header(request, DEVICE_HEADERS.id);
  const timestamp = header(request, DEVICE_HEADERS.timestamp);
  const nonce = header(request, DEVICE_HEADERS.nonce);
  const signature = header(request, DEVICE_HEADERS.signature);
  if (!deviceId || !timestamp || !nonce || !signature) return deny(401, 'DEVICE_SIGNATURE_REQUIRED', 'device_signature_missing');
  if (!DEVICE_ID.test(deviceId) || !/^\d{9,11}$/u.test(timestamp) || !NONCE.test(nonce)) {
    return deny(401, 'DEVICE_SIGNATURE_INVALID', 'device_signature_malformed');
  }
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > MAX_SKEW_SECONDS) {
    return deny(401, 'DEVICE_SIGNATURE_EXPIRED', 'device_signature_expired');
  }

  const { data: device, error } = await db.from('devices')
    .select('id, owner_id, public_jwk, status, expires_at').eq('id', deviceId).eq('owner_id', user.userId).maybeSingle();
  if (error) return deny(502, 'DEVICE_CHECK_FAILED', 'device_lookup_failed');
  if (!device) return deny(403, 'DEVICE_NOT_REGISTERED', 'device_not_registered');

  const authorization = header(request, 'authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const method = String(request.method ?? '').toUpperCase();
  const text = signingText({
    method, path, query: canonicalQuery(request.query), bodySha256: bodyDigest(method, request.body),
    timestamp, nonce, tokenSha256: sha256Hex(token),
  });
  if (!checkSignature(device.public_jwk, text, signature)) return deny(401, 'DEVICE_SIGNATURE_INVALID', 'device_signature_mismatch');

  // 같은 서명 요청을 다시 보내는 재사용을 막습니다(기기·1회용 번호 짝은 한 번만).
  const { error: replayError } = await db.from('device_nonces').insert({ device_id: deviceId, nonce });
  if (replayError) {
    return replayError.code === '23505'
      ? deny(401, 'DEVICE_SIGNATURE_REPLAYED', 'device_signature_replayed')
      : deny(502, 'DEVICE_CHECK_FAILED', 'device_nonce_failed');
  }

  if (requireApproved) {
    const approved = device.status === 'approved' && (!device.expires_at || Date.parse(device.expires_at) > now);
    if (!approved) return deny(403, 'DEVICE_NOT_APPROVED', device.status === 'revoked' ? 'device_revoked' : 'device_not_approved');
  }
  return { ok: true, deviceId, status: device.status, expiresAt: device.expires_at ?? null };
}
