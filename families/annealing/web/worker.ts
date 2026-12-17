import { bindModel } from '../../../runtime/model.ts';
import { calculate, type Job } from './calculations.ts';
import { contract, type Model } from './graph/model.ts';

let model: Model;
globalThis.onmessage = ({ data }: MessageEvent<WebAssembly.Module | Job>) => {
  if (data instanceof WebAssembly.Module) {
    model = bindModel(contract, new WebAssembly.Instance(data).exports);
    return;
  }
  const job = calculate(model, data);
  let step = job.next();
  while (!step.done) step = job.next();
  const output = step.value;
  postMessage(output, { transfer: [output.buffer] });
};
