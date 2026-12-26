import type { Metadata } from 'next';
import Link from 'next/link';
import { CensorReveal } from '@/components/ui/censor-reveal';
import ViewportPageShell from '@/components/viewport-page-shell';
import { botDeskEntries } from '@/lib/bot-desk';
import { getBotDeskDisplayCopy } from '@/lib/bot-desk-display';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Writing · Scrapbook',
  description: 'Essays, notes and dispatches, newest first.',
  alternates: { canonical: '/' },
};

const month = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function Page() {
  const months = new Map<string, typeof botDeskEntries[number][]>();
  for (const entry of botDeskEntries) {
    if (entry.publicationState !== 'Published') continue;
    const label = month.format(new Date(entry.date));
    if (!months.has(label)) months.set(label, []);
    months.get(label)!.push(entry);
  }

  return (
    <ViewportPageShell className="bg-background text-foreground">
      <div className={styles.writing} data-writing-index>
        <h1 className="sr-only">Writing</h1>
        {Array.from(months, ([label, entries]) => (
          <section key={label}>
            <h2>{label}</h2>
            <ul>
              {entries.map(entry => (
                <li key={entry.slug}>
                  <Link href={`/desk/${entry.slug}`} prefetch={false}>
                    <time dateTime={entry.date}>{entry.date.slice(-2)}</time>
                    <span><CensorReveal text={getBotDeskDisplayCopy(entry).title} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </ViewportPageShell>
  );
}
