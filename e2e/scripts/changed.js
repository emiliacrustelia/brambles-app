/* global maestro, output */
// output.moved is true once the text now in copiedText differs from output.before.
output.moved = String(maestro.copiedText || '') !== String(output.before || '');
