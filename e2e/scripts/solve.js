/* global maestro, output */
// Reads "7 times 8" (the problem line's spoken label, PLAN §3.3) from the copied text and puts the
// answer's digits in output.d0..d2 ('' when absent). Maestro runs this as plain JavaScript, and
// its scripts share one context within a flow, so everything sits inside a function.
(function () {
  const text = String(maestro.copiedText || '');
  const m = text.match(/(\d+)\s+(plus|minus|times|divided by)\s+(\d+)/);
  output.d0 = '';
  output.d1 = '';
  output.d2 = '';
  if (!m) return;
  const a = parseInt(m[1], 10);
  const b = parseInt(m[3], 10);
  const r = m[2] === 'plus' ? a + b : m[2] === 'minus' ? a - b : m[2] === 'times' ? a * b : a / b;
  // Facts are 0-12 and never have a negative answer in this build (no minus key on the keypad).
  const digits = String(Math.max(0, Math.round(r))).split('');
  output.d0 = digits[0] || '';
  output.d1 = digits[1] || '';
  output.d2 = digits[2] || '';
})();
