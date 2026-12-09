// POST /api/auth/login : 서버가 Supabase Auth로 로그인하고 접근 토큰만 돌려줍니다(화면에 공개 키 없음).
import { handleLogin } from '../../src/auth-api.mjs';

export default function handler(request, response) {
  return handleLogin(request, response);
}
