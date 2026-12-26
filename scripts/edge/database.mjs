import postgres from 'postgres';

export function connect(key) {
  const url = Deno.env.get(key);
  if (!url) throw new Error('Missing database configuration');
  return postgres(url, { prepare: false, max: 1, idle_timeout: 10, connect_timeout: 5 });
}

export const client = connect('SCRAPBOOK_INGEST_DB_URL');
