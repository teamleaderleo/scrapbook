// Keep the install offline when the pnpm store already contains the lockfile.
if (!process.env.npm_config_user_agent?.startsWith('pnpm/')) {
  console.error('Install Scrapbook dependencies with pnpm.');
  process.exitCode = 1;
}
