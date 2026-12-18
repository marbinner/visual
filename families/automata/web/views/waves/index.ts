import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'waves',
  width: 184,
  rate: 48,
  start: 122,
  last: 1200,
  starts: ['Twin sources', 'Single source', 'Double slit', 'Still water'],
  args: ['speed', 'damping', 'period'],
  tools: ['Clear', 'Crest', 'Trough', 'Wall'],
  brush: 1,
  presets: {
    Twins: { initial: 0, period: 18 },
    Slits: { initial: 2, period: 14, step: 236 },
    'Long waves': { period: 34 },
  },
  key: [
    ['#ffab78', 'Trough'],
    ['#69ebfe', 'Crest'],
    ['#d2cfbb', 'Wall'],
  ],
  note: 'Colors show signed height. Dark water is near zero right now. Watch several cycles to distinguish a persistent node from a passing zero.',
  controls: {
    speed: slider('Wave speed', 'c', 58, 20, 68, 1, (v) => (v / 100).toFixed(2)),
    damping: slider('Damping', 'γ', 4, 0, 50, 1, (v) => (v / 1000).toFixed(3)),
    period: slider('Period', 'T', 18, 6, 48, 1),
  },
});
