// The 8-box pairing code (DESIGN.md Inputs: eight boxes in JetBrains Mono, two groups of four),
// used by the popup's "not connected" state (E04) and the options page (E05). One real input
// sits over the boxes, so typing, paste and autofill all work. A wrong code shakes the row
// 3 times over 300ms; reduced motion swaps that for a red outline (motion-spec 3.8).
import { cleanCode, CODE_LENGTH, isComplete, linkBaseUrl } from './code.ts';
import { h, send } from './dom.ts';
import { addressOf } from './url.ts';
import type { PairResult } from './types.ts';

export function pairForm(opts: { large?: boolean; autofocus?: boolean; baseUrl: string; onPaired: () => void }): HTMLFormElement {
  const input = h('input', {
    class: 'code-input',
    'aria-label': 'Pairing code',
    autocomplete: 'one-time-code',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: 200, // a whole pasted pairing link fits
  });
  const boxes = Array.from({ length: CODE_LENGTH }, () => h('span', { class: 'box', 'aria-hidden': 'true' }));
  const row = h('div', { class: 'code' }, ...boxes.slice(0, 4), h('span', { class: 'code-dash' }), ...boxes.slice(4), input);
  const error = h('p', { class: 'form-error', role: 'alert' });
  const button = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Connect');
  const form = h('form', { class: opts.large ? 'pair pair-lg' : 'pair', novalidate: true }, row, error, button);
  let busy = false;
  let linkBase: string | undefined;

  const draw = () => {
    const code = cleanCode(input.value);
    if (input.value !== code) input.value = code;
    const focused = document.activeElement === input;
    boxes.forEach((b, i) => {
      b.textContent = code[i] ?? '';
      b.classList.toggle('active', focused && i === Math.min(code.length, CODE_LENGTH - 1));
    });
    button.disabled = busy || !isComplete(code);
  };

  const submit = async () => {
    const code = cleanCode(input.value);
    if (busy || !isComplete(code)) return;
    busy = true;
    button.textContent = 'Connecting…';
    draw();
    const r = await send<PairResult>({ type: 'pair', code, baseUrl: linkBase });
    busy = false;
    button.textContent = 'Connect';
    draw();
    if (r.ok) return opts.onPaired();
    error.textContent = pairError(r, opts.baseUrl);
    row.classList.remove('shake');
    void row.offsetWidth; // restart the shake on a second wrong code
    row.classList.add('shake', 'bad');
  };

  input.addEventListener('input', () => {
    linkBase = linkBaseUrl(input.value) ?? linkBase;
    row.classList.remove('bad');
    error.textContent = '';
    draw();
    if (isComplete(input.value)) void submit(); // the eighth character connects
  });
  input.addEventListener('focus', draw);
  input.addEventListener('blur', draw);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void submit();
  });
  draw();
  if (opts.autofocus) queueMicrotask(() => input.focus());
  return form;
}

function pairError(r: Extract<PairResult, { ok: false }>, baseUrl: string): string {
  switch (r.status) {
    case 0:
      return `Can't reach your library at ${addressOf(baseUrl)}.`;
    case 410:
      return 'That code has run out or was used. Make a new one.';
    case 429:
      return 'Too many tries. Wait a while, then make a new code.';
    case 400:
    case 404:
      return "That code didn't work. Check it against the screen.";
    default:
      return r.message || "Couldn't connect.";
  }
}
