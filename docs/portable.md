# Portable Scrapbook

Run `pnpm build`, then `pnpm portable` with Node 22. Copy both files in
`out/portable` to a machine with Node. Start `node serve.mjs` there and open
http://127.0.0.1:4173/ in a browser. An optional numeric argument selects
another port. Stop with Ctrl+C.

The reader uses the production island allowlist and a single Brotli stream
across HTML, scripts, CSS, fonts, favicon, the search index, RSS feed and
operator text. The first line after decompression lists paths, content types
and byte lengths. Binary payloads follow in order. The exporter checks every
byte after decoding. The reported size includes the server and excludes Node.
The server keeps the decoded snapshot in memory and binds only to loopback.

Local search, themes, history, drafts and pet interactions work in this
separate browser origin. Analytics scripts are inert and pet counts stay local.
Visits to other rooms and linked resources open the live site and require
connectivity. The snapshot contains no accounts, API credentials, private
records or database. Treat it as a copy of public content at build time.
Export from a clean build before sharing.

## Writing loop

Run `pnpm portable:preview` after building. Reload an existing Workbench
article to pick up body edits. This process reads its Markdown on demand,
keeping the rendered article in memory. A unique plain paragraph identified
by the previous Markdown parse can be replaced directly. Syntax changes and
uncertain matches render the entire article again. The surrounding page,
metadata, search summaries and lists come from the build. After edits run
`pnpm build` and `pnpm portable` to publish a fresh snapshot. Neither preview
nor export changes Vercel deployments.

Run `pnpm portable:bench` or pass a Workbench slug as an argument. It edits a
temporary copy, checks each revision in the response, discards five warmups,
and reports 30 samples. The interval covers writing the file, requesting the
page over loopback, and receiving the complete HTML. Browser layout, the
initial build and compressing the distribution are separate operations.
