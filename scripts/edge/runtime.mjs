// Deno supplies secrets at runtime. Never inline environment values in a bundle.
export { Buffer } from 'node:buffer';
export const process = {
  env: {
    MACHINE_HEALTH_INGEST_SECRET: Deno.env.get('MACHINE_HEALTH_INGEST_SECRET'),
    PROXY_HEALTH_INGEST_SECRET: Deno.env.get('PROXY_HEALTH_INGEST_SECRET'),
  },
};
