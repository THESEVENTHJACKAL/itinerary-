import { apiOk } from '@/lib/api/response';

export async function GET() {
  return apiOk({
    status: 'ok',
    service: 'personal-itinerary',
    timestamp: new Date().toISOString(),
  });
}
