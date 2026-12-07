// 2단계: 가상 메모를 정적 파일이 아니라 학습용 Supabase 테이블에서 서버가 읽어 돌려줍니다.
// 서버 전용 키(SUPABASE_SECRET_KEY)는 Vercel 환경변수에서만 읽고, 응답·로그·브라우저 파일에 넣지 않습니다.
// 남은 약점: 3단계 전까지 이 함수는 로그인 확인이 없는 공개 주소입니다. 누구나 /api/notes를 부를 수 있습니다.
import { createClient } from '@supabase/supabase-js';

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    // 어떤 값이 없는지만 남기고 값 자체는 출력하지 않습니다.
    console.error('notes api: SUPABASE_URL 또는 SUPABASE_SECRET_KEY 환경변수가 없습니다.');
    response.status(500).json({ error: 'NOTES_API_NOT_CONFIGURED' });
    return;
  }

  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase
    .from('notes')
    .select('title, content')
    .order('id', { ascending: true });

  if (error || !Array.isArray(data)) {
    // 오류 코드만 남깁니다. 키나 요청 머리글은 기록하지 않습니다.
    console.error('notes api: 메모 조회 실패', error?.code ?? 'unknown');
    response.status(502).json({ error: 'NOTES_READ_FAILED' });
    return;
  }

  response.status(200).json({
    notes: data.map(({ title, content }) => ({ title, content })),
  });
}
