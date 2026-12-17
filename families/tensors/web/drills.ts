import type { Calculation, Drill } from './model.ts';
import { bindings, canonical, location, parse, productText, shape, shapeText } from './pattern.ts';

export function question(d: Drill, c: Calculation) {
  const { p, cell } = c;
  switch (d) {
    case 'entry':
      return ['Find ' + location(p, c.destination, p.output, cell), 'Integer'];
    case 'axes':
      return ['Which labels are summed out?', 'Letters or none'];
    case 'terms':
      return ['How many terms form one output entry?', 'Integer'];
    case 'shape':
      return ['What is the shape of Y?', 'Sizes or scalar'];
    case 'notation':
      return ['Write the explicit einsum for the formula.', 'inputs->output'];
  }
}

/** Give a way into each question without revealing the answer. */
export function direction(d: Drill, { p, terms, wrt, destination }: Calculation) {
  if (wrt >= 0) {
    if (!terms)
      return 'A repeated index requires equal positions. Does the forward expression ever read this cell?';
    return (
      'G = ∂L/∂Y. ' +
      (p.inputs.length === 1
        ? 'Trace the highlighted value back to ' + destination + '.'
        : 'Replace ' +
          destination.slice(1) +
          ' by G. ' +
          (terms > 1
            ? 'Multiply the highlighted entries and add over ' + [...p.reduced].join(', ') + '.'
            : 'Multiply the highlighted entries for this use.'))
    );
  }
  switch (d) {
    case 'entry': {
      const single = p.inputs.length === 1;
      if (terms === 1)
        return single
          ? 'Match the labels of the gold cell to the highlighted entry in A. Indices start at 0.'
          : 'Multiply the solid input cells to get the gold cell. There is just one term.';
      const axis = [...p.reduced].join(', ');
      return single
        ? 'Use ‹ › to step through ' +
            axis +
            '. Add the ' +
            terms +
            ' highlighted entries to get the gold cell.'
        : 'Multiply the solid input cells. Step through ' +
            axis +
            ' with ‹ › and add all ' +
            terms +
            ' products.';
    }
    case 'shape':
      return 'Match each label after the arrow to its size above the input grids. Keep the output order.';
    case 'axes':
      return 'Read the expression above the grids. Which input letters disappear after the arrow?';
    case 'terms':
      return 'Fix one output cell. Count the possible combinations of the indices that vary in the sum.';
    case 'notation':
      return 'Read the input subscripts from the formula. Separate inputs with commas and place the output after ->.';
  }
}

export function hint(d: Drill, c: Calculation) {
  const { p, cell, terms, factors } = c;
  switch (d) {
    case 'entry': {
      if (!terms) return 'An unused input cannot affect the loss. What derivative measures no change?';
      const fixed = bindings(p, p.output, cell);
      const start =
        (fixed ? 'Fix ' + fixed + '. ' : '') + (terms > 1 ? 'Add ' + terms + ' terms. ' : '');
      const example =
        terms > 1
          ? 'Start with ' + productText(factors(0)) + '. '
          : p.inputs.length > 1
            ? 'Multiply the highlighted factors. '
            : 'Use the highlighted entry. ';
      return start + example + 'Indices start at zero.';
    }
    case 'shape':
      return 'Read the output labels from left to right. For each, use its length in either input. Zero output axes gives a scalar.';
    case 'axes':
      return 'Compare the input labels with the output. A shared label that survives in the output is kept, like a batch index.';
    case 'terms':
      return 'Multiply the lengths of the distinct omitted labels. A repeated diagonal label counts once. With no sum there is one term.';
    case 'notation':
      return 'Write the subscripts of the inputs, separated by commas. Append -> and the output labels in order. For a scalar, end at the arrow.';
  }
}

export function solution(d: Drill, c: Calculation) {
  const { p, cell, terms } = c;
  switch (d) {
    case 'entry':
      return location(p, c.destination, p.output, cell) + ' = ' + c.result[cell];
    case 'shape':
      return 'Shape of Y · ' + shapeText(p, p.output);
    case 'axes':
      return p.reduced ? 'Sum over ' + [...p.reduced].join(', ') : 'No labels are summed';
    case 'terms':
      return (
        terms +
        (terms === 1 ? ' term' : ' terms') +
        (p.reduced.length > 1 ? ' = ' + shape(p, p.reduced).join(' × ') : '')
      );
    case 'notation':
      return p.code;
  }
}

export type Verdict = { kind: 'correct' | 'retry' | 'invalid'; text: string };
const wrong = (text: string): Verdict => ({ kind: 'retry', text });
const invalid = (text: string): Verdict => ({ kind: 'invalid', text });
const correct: Verdict = { kind: 'correct', text: 'Correct' };

export function grade(d: Drill, c: Calculation, raw: string): Verdict {
  const answer = raw.trim().replaceAll('−', '-');
  if (!answer) return invalid('Type your answer first, or choose Hint.');
  const { p, cell, terms } = c;
  switch (d) {
    case 'entry':
    case 'terms': {
      if (!/^[+-]?\d+$/.test(answer)) return invalid('Enter one integer.');
      if (Number(answer) === (d === 'terms' ? terms : c.result[cell])) return correct;
      if (d === 'terms')
        return wrong(
          'Count the terms for just one cell. Each distinct summed label contributes its length once.',
        );
      if (!terms) return wrong('Check the repeated indices. No term reads this cell.');
      if (terms === 1)
        return wrong(
          p.inputs.length === 1
            ? 'Check the order of the axes and start indexing from zero.'
            : 'Match the labels before multiplying. No addition is needed here.',
        );
      return wrong(
        'Keep the output indices fixed. Include every term exactly once, starting at index 0.',
      );
    }
    case 'shape': {
      const s = answer.toLowerCase().replace(/\s+/g, ' ');
      const scalar = /^(?:scalar|\(\s*\)|\[\s*\])$/.test(s);
      const cleaned = s
        .replace(/^(?:\((.*)\)|\[(.*)\])$/, '$1$2')
        .trim()
        .replace(/,$/, '');
      if (!scalar && !/^\d+(?:(?:\s*[x×,]\s*|\s+)\d+)*$/.test(cleaned))
        return invalid('Give lengths in order, such as 2 × 3 or (2, 3). Use scalar for no axes.');
      const supplied = scalar ? [] : cleaned.split(/\s*[x×,]\s*|\s+/).map(Number);
      if (supplied.length !== p.output.length)
        return wrong('Each output label contributes one axis. A scalar has no axes.');
      const sizes = shape(p, p.output);
      const i = supplied.findIndex((n, i) => n !== sizes[i]);
      if (i < 0) return correct;
      return wrong(
        'Check axis ' +
          (i + 1) +
          '. Look for label ' +
          p.output[i] +
          ' in an input and read its length.',
      );
    }
    case 'axes': {
      const s = answer.toLowerCase().replace(/[\s,{}]/g, '');
      const letters = ['none', '∅', '-', ''].includes(s) ? '' : s;
      if (
        !/^[a-z]*$/.test(letters) ||
        new Set(letters).size !== letters.length ||
        (!s && !/^\{\s*\}$/.test(answer))
      )
        return invalid('List each summed letter once or type none.');
      for (const k of letters) {
        if (!p.labels.includes(k)) return wrong(k + ' does not occur in these inputs.');
        if (p.output.includes(k)) return wrong(k + ' occurs in Y, so this index is kept.');
      }
      return letters.length === p.reduced.length
        ? correct
        : wrong('At least one more input label disappears from the output.');
    }
    case 'notation': {
      let q;
      try {
        q = parse(answer);
      } catch (error) {
        return invalid((error as Error).message);
      }
      if (q.inputs.length !== p.inputs.length)
        return wrong('Use one comma-separated subscript group per input.');
      const i = q.inputs.findIndex((input, i) => input.length !== p.inputs[i].length);
      if (i >= 0)
        return wrong('The number of letters for ' + 'ABC'[i] + ' must match its number of axes.');
      const left = canonical(p).split('->')[0];
      if (canonical(q).split('->')[0] !== left)
        return wrong('Check where the same index must appear twice, including within one input.');
      return canonical(p) === canonical(q)
        ? correct
        : wrong('Check which labels survive and in what order. A scalar ends with an empty output.');
    }
  }
}

/** An exact expansion for short sums. Long sums remain inspectable term by term. */
export function expansion(c: Calculation) {
  if (!c.terms) return ['No uses → 0'];
  const parts: string[] = [];
  for (let i = 0; i < c.terms && i < 16; i++) parts.push(productText(c.factors(i)));
  return c.terms > 16 || parts.join(' + ').length > 200 ? undefined : parts;
}
