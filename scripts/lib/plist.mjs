// Minimal XML property-list parser for the CI checks (Info.plist, entitlements). Handles the
// value types Apple's XML plists use; no dependencies.

const TOKEN = /<(\/?)(dict|array|key|string|integer|real|date|data|true|false)(\s*\/)?>|([^<]+)/g;

export function parsePlist(xml) {
  const body = xml.replace(/<\?xml[^>]*\?>/g, '').replace(/<!DOCTYPE[^>]*>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const start = body.indexOf('<plist');
  if (start === -1) throw new Error('not a plist');
  const inner = body.slice(body.indexOf('>', start) + 1, body.lastIndexOf('</plist>'));
  const tokens = [];
  for (const m of inner.matchAll(TOKEN)) {
    if (m[4] !== undefined) {
      if (m[4].trim()) tokens.push({ text: m[4] });
    } else {
      tokens.push({ close: m[1] === '/', tag: m[2], selfClosing: Boolean(m[3]) });
    }
  }
  let i = 0;
  const readText = (tag) => {
    let text = '';
    if (tokens[i] && tokens[i].text !== undefined) text = tokens[i++].text;
    if (!tokens[i] || !tokens[i].close || tokens[i].tag !== tag) throw new Error(`unclosed <${tag}>`);
    i++;
    return decode(text);
  };
  const readValue = () => {
    const t = tokens[i++];
    if (!t || t.close || t.text !== undefined) throw new Error('expected a plist value');
    switch (t.tag) {
      case 'true':
        return true;
      case 'false':
        return false;
      case 'string':
      case 'date':
      case 'data':
        return t.selfClosing ? '' : readText(t.tag);
      case 'integer':
      case 'real':
        return Number(readText(t.tag));
      case 'array': {
        const out = [];
        if (t.selfClosing) return out;
        while (!(tokens[i].close && tokens[i].tag === 'array')) out.push(readValue());
        i++;
        return out;
      }
      case 'dict': {
        const out = {};
        if (t.selfClosing) return out;
        while (!(tokens[i].close && tokens[i].tag === 'dict')) {
          const k = tokens[i++];
          if (k.tag !== 'key') throw new Error('expected <key> in <dict>');
          const key = readText('key');
          out[key] = readValue();
        }
        i++;
        return out;
      }
      default:
        throw new Error(`unexpected <${t.tag}>`);
    }
  };
  return readValue();
}

function decode(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
