import { CensorReveal } from '@/components/ui/censor-reveal';
import { botDeskEntries } from '@/lib/bot-desk';
import { getBotDeskDisplayCopy } from '@/lib/bot-desk-display';
import { publicLearningRecords } from '@/lib/learning-records';
import { getKnowledgeIndex } from '@/lib/knowledge';
import { workRecordUpdatedAt, workRecords } from '@/lib/work-records';
import Link from 'next/link';
import styles from '@/app/page.module.css';

export async function HomeNowShelf() {
  const index = await getKnowledgeIndex();
  const workbench = botDeskEntries.find(
    entry => entry.publicationState === 'Published'
  );
  const learning = [...publicLearningRecords].sort((a, b) =>
    (b.revisions.at(-1)?.createdAt ?? '').localeCompare(
      a.revisions.at(-1)?.createdAt ?? ''
    )
  )[0];
  const concept = [...index.concepts].sort(
    (a, b) =>
      (b.updated ?? b.created ?? '').localeCompare(
        a.updated ?? a.created ?? ''
      ) || (b.created ?? '').localeCompare(a.created ?? '')
  )[0];
  const items = [
    ...(workbench
      ? [
          {
            href: `/desk/${workbench.slug}`,
            title: getBotDeskDisplayCopy(workbench).title,
            note: getBotDeskDisplayCopy(workbench).blurb,
            kind: 'Writing',
            date: workbench.date,
          },
        ]
      : []),
    ...(learning
      ? [
          {
            href: learning.canonicalUrl,
            title: learning.title,
            note: learning.spark,
            kind: 'Study',
            date: learning.revisions.at(-1)?.createdAt.slice(0, 10) ?? '',
          },
        ]
      : []),
    ...(concept
      ? [
          {
            href: `/knowledge/${concept.slug}`,
            title: concept.title,
            note: concept.summary ?? '',
            kind: 'Knowledge',
            date: concept.updated ?? concept.created ?? '',
          },
        ]
      : []),
    {
      href: '/work',
      title: workRecords[0].title,
      note: workRecords[0].status,
      kind: 'Work record',
      date: workRecordUpdatedAt,
    },
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section
      aria-labelledby="home-now-title"
      className={styles.now}
      data-home-now-shelf
    >
      <h2 id="home-now-title">Latest changes</h2>
      <ul>
        {items.map(item => (
          <li key={item.href} className={item.kind === 'Writing' ? styles.lead : undefined}>
            <Link href={item.href} prefetch={false} data-home-now-kind={item.kind}>
              <span className={styles.label}>
                {item.kind}
                <time dateTime={item.date}>{item.date}</time>
              </span>
              <span className={styles.title}><CensorReveal text={item.title} /></span>
              <span className={styles.note}><CensorReveal text={item.note} /></span>
              {item.kind === 'Writing' && <span className={styles.read}>Read the piece →</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
