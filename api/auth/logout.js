// POST /api/auth/logout : 서버 쪽 세션 종료를 시도하고, 화면은 저장한 토큰을 지웁니다.
import { handleLogout } from '../../src/auth-api.mjs';

export default function handler(request, response) {
  return handleLogout(request, response);
}
