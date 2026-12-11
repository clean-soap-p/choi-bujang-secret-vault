// GET /api/devices/status : 서명한 이 기기의 승인 상태(자료는 돌려주지 않음)
import { handleDeviceStatus } from '../../src/devices-api.mjs';

export default function handler(request, response) {
  return handleDeviceStatus(request, response);
}
