// 5단계 가점: 로그인·로그아웃을 서버 함수로 옮겨 화면 코드에 Supabase 공개 키를 두지 않습니다.
// - 서버가 Supabase Auth(공식 SDK signInWithPassword)로 비밀번호를 확인하고 접근 토큰만 돌려줍니다.
//   비밀번호·JWT를 서버가 직접 만들지 않으며, 비밀번호는 저장하거나 기록하지 않습니다.
// - 서버 전용 키는 환경변수에서만 읽고 응답·로그에 넣지 않습니다.
// - 메모 API의 토큰 검사(src/verify-login.mjs)와 소유자 검사(src/notes-api.mjs)는 그대로입니다.
import { createClient } from '@supabase/supabase-js';

const reasons = {
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
  email_not_confirmed: '이메일 인증이 끝나지 않은 계정입니다.',
  user_banned: '사용이 정지된 계정입니다.',
  over_request_rate_limit: '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도하세요.',
};

// 요청마다 새 클라이언트를 만들어 사용자 사이에 세션이 섞이지 않게 합니다.
function newAuthClient() {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new Error('missing_server_env');
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

const send = (response, status, body) => response.status(status).json(body);

function readJsonBody(request) {
  const raw = request.body;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* 아래에서 형식 오류 처리 */ }
  }
  return null;
}

// POST /api/auth/login  {email, password} → 200 {access_token, expires_at, email}
export async function handleLogin(request, response, makeClient = newAuthClient) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const input = readJsonBody(request);
  const email = typeof input?.email === 'string' ? input.email.trim() : '';
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!email || email.length > 320 || !email.includes('@') || !password || password.length > 200) {
    send(response, 400, { error: 'INVALID_LOGIN_REQUEST', message: '이메일과 비밀번호를 확인해 주세요.' });
    return;
  }
  let client;
  try {
    client = makeClient();
  } catch {
    console.error('auth api: 서버 환경변수를 확인하세요.');
    send(response, 500, { error: 'AUTH_API_NOT_CONFIGURED', message: '서버 설정 오류로 로그인할 수 없습니다.' });
    return;
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data?.session?.access_token) {
    send(response, 401, {
      error: 'LOGIN_FAILED',
      message: reasons[error?.code] ?? '로그인할 수 없습니다. 이메일과 비밀번호를 확인해 주세요.',
    });
    return;
  }
  send(response, 200, {
    access_token: data.session.access_token,
    expires_at: data.session.expires_at,
    email: data.user?.email ?? email,
  });
}

// POST /api/auth/logout  (Authorization: Bearer <토큰>) → 서버 쪽 세션 종료 시도 후 200
export async function handleLogout(request, response, makeClient = newAuthClient) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    send(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const header = request.headers?.authorization;
  const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) {
    try {
      await makeClient().auth.admin.signOut(token, 'local');
    } catch {
      /* 이미 만료된 토큰 등은 무시하고 화면에서 토큰을 지웁니다. */
    }
  }
  send(response, 200, { ok: true });
}
