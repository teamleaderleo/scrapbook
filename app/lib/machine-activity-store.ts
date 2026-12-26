import { client } from '@/app/lib/db/db';
import {
  activitySnapshotSchema,
  publicActivitySnapshot,
  type ActivitySnapshot,
  type ActivityMonitorData,
} from './machine-activity';

// One statement keeps status, minute history and retention atomic. Only the
// latest sample may contain private process detail. The two cleanup operations
// target disjoint rows from the upserts.
export async function saveMachineActivity(
  snapshot: ActivitySnapshot,
  previous?: ActivitySnapshot
) {
  const samples = previous ? [previous, snapshot] : [snapshot];
  const [result] = await client<{ idle: boolean }[]>`
    WITH latest AS (
      INSERT INTO machine_activity_status (host, checked_at, payload)
      VALUES (${snapshot.host}, ${snapshot.checked_at}, ${client.json(snapshot)}::jsonb)
      ON CONFLICT (host) DO UPDATE SET checked_at = EXCLUDED.checked_at,
        payload = EXCLUDED.payload || jsonb_build_object('_viewed', machine_activity_status.payload->'_viewed')
      WHERE machine_activity_status.checked_at <= EXCLUDED.checked_at
      RETURNING COALESCE((payload->>'_viewed')::timestamptz < now() - interval '3 minutes', true) AS idle
    ), history AS (
      INSERT INTO machine_activity_samples (host, minute, checked_at, payload)
      SELECT sample->>'host', date_trunc('minute', (sample->>'checked_at')::timestamptz),
        (sample->>'checked_at')::timestamptz, sample
      FROM jsonb_array_elements(${client.json(samples.map(publicActivitySnapshot))}::jsonb) AS sample
      ON CONFLICT (host, minute) DO UPDATE SET checked_at = EXCLUDED.checked_at, payload = EXCLUDED.payload
      WHERE machine_activity_samples.checked_at <= EXCLUDED.checked_at
    ), expired AS (
      DELETE FROM machine_activity_samples WHERE minute < now() - interval '2 hours'
    ), redacted AS (
      UPDATE machine_activity_status SET payload = payload - 'processes'
      WHERE host IN (
        SELECT host FROM machine_activity_status
        WHERE host <> ${snapshot.host} AND checked_at < now() - interval '15 minutes' AND payload ? 'processes'
        FOR UPDATE SKIP LOCKED
      )
    )
    SELECT idle FROM latest
  `;
  return result?.idle === true;
}

export async function readMachineActivity(
  privateAccess: boolean
): Promise<ActivityMonitorData> {
  const [latest, history] = await Promise.all([
    // Share a short activity hint across function instances. Store no viewer
    // identity. Zod strips the hint from both public and owner responses.
    client<{ payload: unknown }[]>`WITH viewed AS (
      UPDATE machine_activity_status
      SET payload = payload || jsonb_build_object('_viewed', now())
      WHERE host IN (
        SELECT host FROM machine_activity_status
        WHERE payload->>'_viewed' IS NULL OR (payload->>'_viewed')::timestamptz < now() - interval '60 seconds'
        FOR UPDATE SKIP LOCKED
      )
    )
    SELECT payload FROM machine_activity_status ORDER BY host`,
    client<
      { payload: unknown }[]
    >`SELECT payload FROM machine_activity_samples WHERE minute >= now() - interval '61 minutes' ORDER BY minute, host LIMIT 124`,
  ]);
  const now = Date.now();
  const parse = (payload: unknown) =>
    activitySnapshotSchema.parse({
      ...(payload as object),
      processes: (payload as ActivitySnapshot).processes ?? null,
    });
  return {
    observedAt: new Date(now).toISOString(),
    privateAccess,
    latest: latest.map(row => {
      const value = parse(row.payload);
      return privateAccess && now - Date.parse(value.checked_at) < 15 * 60000
        ? value
        : publicActivitySnapshot(value);
    }),
    history: history.map(row => publicActivitySnapshot(parse(row.payload))),
  };
}
