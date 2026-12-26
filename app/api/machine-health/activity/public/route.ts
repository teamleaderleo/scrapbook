import { connection } from 'next/server';
import { readMachineActivity } from '@/app/lib/machine-activity-store';
import { publicActivitySnapshot, type ActivitySnapshotView } from '@/app/lib/machine-activity';

// This URL never varies by cookie. Project again at the shared-cache boundary.
function project(row: ActivitySnapshotView) {
  return publicActivitySnapshot({ ...row, processes: null });
}

export async function GET() {
  await connection();
  try {
    const data = await readMachineActivity(false);
    if (data.privateAccess) throw new Error('Unexpected private snapshot');
    return Response.json({
      observedAt: data.observedAt,
      privateAccess: false,
      latest: data.latest.map(project),
      history: data.history.map(project),
    }, {
      headers: {
        'Cache-Control': 'public, max-age=5, must-revalidate',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=10, must-revalidate',
      },
    });
  } catch {
    return Response.json({ error: 'Activity monitor is waiting for reports' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    });
  }
}
