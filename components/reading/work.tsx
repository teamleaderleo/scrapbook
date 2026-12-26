import { hydrateRoot } from 'react-dom/client';
import { WorkDeepDivePractice } from '@/components/work/work-deep-dive-practice';
import { startReading } from './shared';

startReading();
for (const container of document.querySelectorAll('[data-island="practice"]')) {
  const data = container.querySelector<HTMLElement>(
    '[data-work-deep-dive]'
  )!.dataset;
  hydrateRoot(
    container,
    <WorkDeepDivePractice
      recordId={data.workDeepDive!}
      title={data.projectTitle!}
      reversal={data.projectReversal}
    />
  );
}
