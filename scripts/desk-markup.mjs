import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';

function hash(input) {
  return createHash('sha256').update(input).digest('hex');
}

// Only public, repository-owned Workbench Markdown. Keep React and the
// Markdown pipeline out of the wrapper process on warm builds.
export async function prepareDeskMarkup(root) {
  const version = hash(
    (await readFile(new URL(import.meta.url))) +
      (await readFile(path.join(root, 'pnpm-lock.yaml'))) +
      process.versions.node
  );
  const directory = path.join(root, '.next/cache/desk', version);
  const source = path.join(root, 'public/desk');
  await mkdir(directory, { recursive: true });
  let rendered = 0;
  const files = (await readdir(source)).filter((file) => file.endsWith('.md'));
  for (const file of files) {
    const raw = await readFile(path.join(source, file), 'utf8');
    const content = matter(raw)
      .content.trim()
      .replace(/^#\s+.+\n+/, '');
    const target = path.join(directory, hash(content) + '.json');
    try {
      const { html, checksum } = JSON.parse(await readFile(target, 'utf8'));
      if (typeof html === 'string' && hash(html) === checksum) continue;
    } catch {
      // A missing or incomplete entry is a cache miss.
    }
    const [{ createElement }, { renderToStaticMarkup }, { default: Markdown }] =
      await Promise.all([
        import('react'),
        import('react-dom/server'),
        import('react-markdown'),
      ]);
    const html = renderToStaticMarkup(createElement(Markdown, null, content));
    // Let Next handle resource hints for Markdown with embedded images.
    if (html.includes('<link ')) continue;
    const tmp = target + '.' + process.pid;
    await writeFile(tmp, JSON.stringify({ html, checksum: hash(html) }));
    await rename(tmp, target);
    rendered++;
  }
  console.log(
    `Workbench rendered ${rendered} of ${files.length} Markdown files in the build cache`
  );
  return directory;
}
