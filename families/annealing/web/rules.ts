import { fmt } from '../../../rendering/chart.ts';
import { choice, slider } from '../../../runtime/lab.ts';

// Keep these enums in the same order as kernel.rs.
export const schedules = ['fixed', 'geometric', 'linear', 'log', 'inverse', 'reheat'] as const;
export const scheduleNames = ['Fixed', 'Geometric', 'Linear', 'Logarithmic', 'Inverse', 'Reheat'];
export type Schedule = (typeof schedules)[number];
export const rules = ['metropolis', 'barker', 'lazy', 'threshold', 'greedy'] as const;
export const ruleNames = ['Metropolis', 'Barker', 'Lazy Metropolis', 'Threshold', 'Greedy'];
export type Rule = (typeof rules)[number];
export const ruleField = choice('Accept', rules, 'metropolis', ruleNames);
export const clockField = choice('Schedule', schedules, 'fixed', scheduleNames);
export const halfField = slider('Steps to halve', 'h', 48, 4, 256, 1);
export const ruleIndex = (r: Rule) => rules.indexOf(r);
export const scheduleIndex = (s: Schedule) => schedules.indexOf(s);
export const thermal = (r: Rule) => r !== 'greedy' && r !== 'threshold';
export function clockText(name: Schedule, h: number) {
  switch (name) {
    case 'fixed':
      return 'Constant at every step';
    case 'geometric':
      return 'Halves every ' + h + ' steps';
    case 'linear':
      return 'Reaches zero at step ' + 2 * h;
    case 'log':
      return 'Factor 1 / (1 + log₂(1 + t / ' + h + '))';
    case 'inverse':
      return 'Factor 1 / (1 + t / ' + h + ')';
    case 'reheat':
      return 'Restarts every ' + 5 * h + ' steps';
  }
}
export const number = (n: number, places = 2) => fmt(n, places).replace(/^-/, '−');
export function percent(p: number, digits = 1) {
  if (p > 0 && 100 * p < 10 ** -digits) return '<' + 10 ** -digits + '%';
  if (p < 1 - 1e-12 && (1 - p) * 100 < 0.5 * 10 ** -digits)
    return '>' + (100 - 10 ** -digits).toFixed(digits) + '%';
  return number(100 * p, digits) + '%';
}
export const signed = (n: number, digits = 2) => (n > 0 ? '+' : '') + number(n, digits);
export const acceptanceFunction = ['rule', 'delta', 'temperature', 'log_hastings'] as const;
