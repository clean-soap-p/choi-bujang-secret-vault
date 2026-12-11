// 11단계 기기 API(12단계에서 함수 하나로 합침 — Vercel 무료 요금제 서버 함수 12개 제한)
// - POST /api/devices/register : 이 기기의 공개키를 승인 대기(pending)로 등록 요청(승인은 서버 관리자만)
// - GET  /api/devices/status   : 서명한 이 기기의 승인 상태(자료는 돌려주지 않음)
import { handleDeviceRegister, handleDeviceStatus } from '../../src/devices-api.mjs';
import { withOpsLog } from '../../src/ops-log.mjs';

const views = { register: handleDeviceRegister, status: handleDeviceStatus };
const viewOf = request => {
  const raw = Array.isArray(request.query?.view) ? request.query.view[0] : request.query?.view;
  return Object.hasOwn(views, raw ?? '') ? raw : null;
};

export default withOpsLog(request => `/api/devices/${viewOf(request) ?? 'unknown'}`, (request, response) => {
  const view = viewOf(request);
  if (!view) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(404).json({ error: 'NOT_FOUND' });
    return undefined;
  }
  return views[view](request, response);
});
