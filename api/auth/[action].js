// POST /api/auth/login · POST /api/auth/logout 를 함수 하나로 처리합니다.
// (Vercel 무료 요금제의 배포당 서버 함수 12개 제한 때문에 두 파일을 합쳤습니다. 주소는 그대로입니다.)
import { handleLogin, handleLogout } from '../../src/auth-api.mjs';

const actions = { login: handleLogin, logout: handleLogout };

export default function handler(request, response) {
  const raw = Array.isArray(request.query?.action) ? request.query.action[0] : request.query?.action;
  const run = Object.hasOwn(actions, raw ?? '') ? actions[raw] : null;
  if (!run) {
    response.setHeader('Cache-Control', 'no-store');
    response.statusCode = 404;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: 'NOT_FOUND' }));
    return;
  }
  return run(request, response);
}
