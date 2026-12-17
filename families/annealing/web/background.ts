import type { CreateContext } from '../../../runtime/api.ts';
import { calculate, type Job, type Result } from './calculations.ts';
import type { Model } from './graph/model.ts';

type Work = { key: string; job: Job };

// One active job and one replaceable request. A response can never
// display results from an earlier graph, even during a long slider drag.
export function background(host: Pick<CreateContext<Model>, 'model' | 'worker' | 'refresh' | 'signal'>) {
  let worker = host.worker();
  let requested: Work | undefined, pending: Work | undefined;
  let cached: { key: string; value: Result } | undefined;
  let timer = 0;
  host.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });

  function finish(value: Result) {
    if (host.signal.aborted || !pending) return;
    if (requested?.key === pending.key) {
      cached = { key: pending.key, value };
      host.refresh();
    }
    pending = undefined;
    start();
  }
  function start() {
    if (host.signal.aborted || pending || !requested || requested.key === cached?.key) return;
    pending = requested;
    if (worker) {
      worker.postMessage(pending.job);
      return;
    }
    // When module workers are unavailable, yield between small batches.
    const steps = calculate(host.model, pending.job);
    const advance = () => {
      if (host.signal.aborted) return;
      if (requested?.key !== pending?.key) {
        pending = undefined;
        start();
        return;
      }
      const end = performance.now() + 5;
      do {
        const step = steps.next();
        if (step.done) {
          finish(step.value);
          return;
        }
      } while (performance.now() < end);
      timer = window.setTimeout(advance, 0);
    };
    timer = window.setTimeout(advance, 0);
  }
  if (worker) {
    worker.onmessage = ({ data }: MessageEvent<Result>) => finish(data);
    worker.onerror = (e) => {
      e.preventDefault();
      worker?.terminate();
      worker = undefined;
      pending = undefined;
      start();
    };
  }
  return (job: Job) => {
    const key = JSON.stringify(job);
    requested = { job, key };
    start();
    return key === cached?.key ? cached.value : undefined;
  };
}
