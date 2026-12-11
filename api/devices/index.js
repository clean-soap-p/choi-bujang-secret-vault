// POST /api/devices : 이 기기의 공개키를 승인 대기(pending)로 등록 요청(승인은 서버 관리자만)
import { handleDeviceRegister } from '../../src/devices-api.mjs';

export default function handler(request, response) {
  return handleDeviceRegister(request, response);
}
