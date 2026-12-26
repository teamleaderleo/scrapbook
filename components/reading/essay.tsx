import { createRoot } from 'react-dom/client';
import { RememberVisit } from '@/components/discovery/recent-items';
import { island, startReading } from './shared';

startReading('/desk/[slug]');
createRoot(island('visit')).render(<RememberVisit href={location.pathname} />);
