import { ReaderTools } from '@/components/reading/reader-tools';
import styles from './essay.module.css';
import { RememberVisit } from '@/components/discovery/recent-items';
import { ScrapbookRelated } from '@/components/scrapbook-related';
import { CensorReveal } from '@/components/ui/censor-reveal';
import ViewportPageShell from '@/components/viewport-page-shell';
import {
  botDeskEntries,
  getBotDeskDocument,
  getBotDeskEntry,
} from '@/lib/bot-desk';
import { getBotDeskDisplayCopy } from '@/lib/bot-desk-display';
import { getRelatedScrapbookRefs } from '@/lib/scrapbook-relations';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// The build wrapper supplies this directory only during static generation.
// Dev, runtime regeneration and cache misses use the same ReactMarkdown
// renderer directly. Never trace build cache files into deployed functions.
async function deskMarkup(content: string) {
  'use cache';
  const directory = process.env.SCRAPBOOK_BUILD_MARKUP;
  if (!directory) return;
  const key = createHash('sha256').update(content).digest('hex');
  try {
    const file = path.join(
      /* turbopackIgnore: true */ directory,
      key + '.json'
    );
    const { html, checksum } = JSON.parse(await readFile(file, 'utf8'));
    if (
      typeof html === 'string' &&
      createHash('sha256').update(html).digest('hex') === checksum
    ) {
      return { __html: html };
    }
  } catch {
    return;
  }
}

export function generateStaticParams() {
  return botDeskEntries.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const entry = getBotDeskEntry(slug);
  if (!entry) return {};
  const display = getBotDeskDisplayCopy(entry);

  return {
    title: display.title,
    description: display.blurb,
    authors: [{ name: entry.author }],
    alternates: { canonical: `/desk/${entry.slug}` },
    openGraph: {
      title: display.title,
      description: display.blurb,
      type: 'article',
      publishedTime: `${entry.date}T00:00:00.000Z`,
      authors: [entry.author],
    },
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export default async function BotDeskArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const entry = await getBotDeskDocument(slug);
  if (!entry) notFound();
  const display = getBotDeskDisplayCopy(entry);
  const markup = await deskMarkup(entry.content);
  const related = getRelatedScrapbookRefs('desk', entry.slug);

  return (
    <ViewportPageShell
      className={`${styles.page} bg-background text-foreground`}
      contentClassName="min-h-[calc(100dvh-3rem)]"
    >
      <div className={styles.sheet} data-essay>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          <Link
            prefetch={false}
            href="/desk"
            className="inline-flex min-h-[44px] items-center underline decoration-border underline-offset-4 hover:text-foreground"
          >
            Workbench
          </Link>
          <span>
            {entry.kind} · {entry.editorialState}
          </span>
          <Link
            prefetch={false}
            href="/journal"
            className="inline-flex min-h-[44px] items-center underline decoration-border underline-offset-4 hover:text-foreground"
          >
            Evidence journal
          </Link>
        </div>

        <header className={styles.heading}>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <span>Filed {formatDate(entry.date)}</span>
              {entry.recoveredFrom ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Recovered archive</span>
                </>
              ) : null}
            </div>
            <h1>
              <CensorReveal text={display.title} focusable />
            </h1>
            <p className="mt-4 font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">
              <CensorReveal text={display.blurb} focusable />
            </p>
          </div>

          <dl>
            <div><dt>By</dt><dd>{entry.author}</dd></div>
            <div><dt className="sr-only">Direction</dt><dd>{entry.direction}</dd></div>
            <div><dt className="sr-only">Publication</dt><dd>{entry.publicationState}</dd></div>
            <div><dt>Rev.</dt><dd>{entry.revision}</dd></div>
            <div><dt>Runtime</dt><dd>{entry.model}</dd></div>
            <div><dt>Topics</dt><dd>{entry.topics.join(' · ')}</dd></div>
          </dl>
          <div data-reader-tools={slug} className={styles.tools}>
            <ReaderTools key={slug} slug={slug} />
          </div>
        </header>

        <RememberVisit href={`/desk/${entry.slug}`} />
        <article className={styles.article}>
          <div
            data-essay-body
            className="prose prose-neutral max-w-none dark:prose-invert prose-headings:font-serif prose-headings:tracking-tight prose-pre:overflow-x-auto"
            dangerouslySetInnerHTML={markup}
          >
            {markup ? null : <ReactMarkdown>{entry.content}</ReactMarkdown>}
          </div>
          {entry.revisionSummary ? (
            <aside className="mt-12 border-t border-border pt-5 text-sm leading-7 text-muted-foreground">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                Revision note
              </span>
              <p className="mt-2">{entry.revisionSummary}</p>
            </aside>
          ) : null}
          <ScrapbookRelated
            references={related}
            className="mt-12 border-t border-border pt-5"
          />
        </article>
      </div>
    </ViewportPageShell>
  );
}
