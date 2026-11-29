// The 8-box pairing code (DESIGN.md Inputs: eight boxes in JetBrains Mono, two groups of four),
// used by the popup's E04 · Pairing v2 and the options page (E05). One real input sits over the
// boxes, so typing, paste and autofill all work. Errors are FLOW.md's: an expired code clears and the
// caret goes back to box 1; a wrong code outlines the boxes in red and shakes the row 3 times over
// 300ms (reduced motion keeps the outline only, motion-spec 3.8); no internet offers Try again.
import { CircleX, CloudOff, TimerOff, WifiOff } from 'lucide';
import { cleanCode, CODE_LENGTH, isComplete, linkBaseUrl, type PairFail, pairFail } from './code.ts';
import { h, icon, send } from './dom.ts';
import type { PairResult } from './types.ts';

type Paired = Extract<PairResult, { ok: true }>['glance'];

const FAIL_ICON = { expired: TimerOff, offline: WifiOff, unreachable: CloudOff, invalid: CircleX, other: CircleX };
const retryable = (f: PairFail | null | undefined) => f?.kind === 'offline' || f?.kind === 'unreachable';

export function pairForm(opts: { large?: boolean; autofocus?: boolean; onPaired: (glance: Paired) => void }): HTMLFormElement {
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
  const message = h('p', { class: 'pair-msg', role: 'alert' });
  const button = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Connect');
  const form = h('form', { class: opts.large ? 'pair pair-lg' : 'pair', novalidate: true }, row, message, button);
  let busy = false;
  let fail: PairFail | null = null;
  let linkBase: string | undefined;

  const draw = () => {
    const code = cleanCode(input.value);
    if (input.value !== code) input.value = code;
    const focused = document.activeElement === input;
    boxes.forEach((b, i) => {
      b.textContent = code[i] ?? '';
      b.classList.toggle('active', focused && i === Math.min(code.length, CODE_LENGTH - 1));
    });
    button.textContent = busy ? 'Connecting…' : retryable(fail) ? 'Try again' : 'Connect';
    button.disabled = busy || !isComplete(code) || fail?.kind === 'invalid';
  };

  const show = (f: PairFail | null) => {
    fail = f;
    row.classList.toggle('bad', f?.kind === 'invalid');
    message.classList.toggle('pair-msg-bad', f?.kind === 'invalid');
    message.replaceChildren(...(f ? [icon(FAIL_ICON[f.kind], 16), h('span', {}, f.text)] : []));
  };

  const submit = async () => {
    const code = cleanCode(input.value);
    if (busy || !isComplete(code)) return;
    busy = true;
    show(null);
    draw();
    const r = await send<PairResult>({ type: 'pair', code, baseUrl: linkBase });
    busy = false;
    if (r.ok) return opts.onPaired(r.glance);
    show(pairFail(r.status, r.message));
    if (fail?.kind === 'expired') {
      input.value = '';
      input.focus();
    }
    if (fail?.kind === 'invalid') {
      row.classList.remove('shake');
      void row.offsetWidth; // restart the shake on a second wrong code
      row.classList.add('shake');
    }
    draw();
  };

  input.addEventListener('input', () => {
    linkBase = linkBaseUrl(input.value) ?? linkBase;
    if (!retryable(fail)) show(null);
    draw();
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
