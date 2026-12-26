import { hydrateRoot } from 'react-dom/client';
import UTCTimeVisualizer from '@/components/time-conversion-visualizer';
import { island, startReading } from './shared';

startReading();
hydrateRoot(island('time'), <UTCTimeVisualizer />);
