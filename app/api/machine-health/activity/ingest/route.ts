import { NextRequest, NextResponse } from 'next/server';
import { activitySnapshotSchema } from '@/app/lib/machine-activity';
import { saveMachineActivity } from '@/app/lib/machine-activity-store';
import { readBoundedText } from '@/app/lib/server/read-bounded-body';
import { timingSafeTokenEqual } from '@/app/lib/server/token-auth';

export async function POST(request: NextRequest) {
  const expected =
    process.env.MACHINE_HEALTH_INGEST_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'local-test' : null);
  const supplied =
    request.headers.get('authorization')?.replace(/^Bearer /, '') ??
    request.headers.get('x-machine-health-token') ??
    '';
  if (!expected || !timingSafeTokenEqual(supplied, expected))
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const pair = request.headers.get('x-activity-batch') === '2';
  const body = await readBoundedText(request, (pair ? 64 : 32) * 1024);
  if (!body.ok)
    return NextResponse.json({ error: body.error }, { status: 413 });
  let value: unknown;
  try {
    value = JSON.parse(body.value);
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }
  if (
    pair &&
    (!Array.isArray(value) ||
      value.length !== 2 ||
      value.some(row => Buffer.byteLength(JSON.stringify(row)) > 32 * 1024))
  )
    return NextResponse.json(
      { error: 'invalid activity pair' },
      { status: 400 }
    );
  const [prior, current] = pair ? (value as unknown[]) : [undefined, value];
  const parsed = activitySnapshotSchema.safeParse(current);
  if (!parsed.success)
    return NextResponse.json(
      { error: 'invalid activity snapshot' },
      { status: 400 }
    );
  const age = Date.now() - Date.parse(parsed.data.checked_at);
  if (age > 5 * 60000 || age < -60000)
    return NextResponse.json(
      { error: 'snapshot is outside the accepted window' },
      { status: 400 }
    );
  const previous = pair ? activitySnapshotSchema.safeParse(prior) : undefined;
  if (previous) {
    const time = previous.success ? Date.parse(previous.data.checked_at) : NaN;
    if (
      !previous.success ||
      previous.data.host !== parsed.data.host ||
      previous.data.processes !== null ||
      Date.now() - time > 300000 ||
      Math.floor(time / 60000) >=
        Math.floor(Date.parse(parsed.data.checked_at) / 60000)
    )
      return NextResponse.json(
        { error: 'invalid prior observation' },
        { status: 400 }
      );
  }
  try {
    const idle = await saveMachineActivity(parsed.data, previous?.data);
    return NextResponse.json(
      {
        ok: true,
        host: parsed.data.host,
        checked_at: parsed.data.checked_at,
      },
      {
        headers: {
          'X-Activity-Batch': idle ? '2' : '1',
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Activity snapshot could not be stored' },
      { status: 503 }
    );
  }
}
