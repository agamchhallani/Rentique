const fs = require('fs');
const path = require('path');

function minifyCss(css) {
  let out = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    const ch = css[i];
    const next = css[i + 1];

    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i++;
      while (i < len) {
        const c = css[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          out += css[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(css[i] === '*' && css[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(css[i])) i++;
      out += ' ';
      continue;
    }

    out += ch;
    i++;
  }

  return out
    .replace(/\s*([{}:;,>~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'typeof', 'void', 'delete', 'throw', 'case', 'in', 'of', 'instanceof', 'await', 'yield', 'new', 'else', 'do'
]);

function minifyJs(code) {
  const len = code.length;
  let out = '';
  let i = 0;
  let lastNonWs = '';
  let lastWord = '';

  function canStartRegex() {
    if (!lastNonWs) return true;
    if ('=([,:;!&|?{}~+-*%^<>'.includes(lastNonWs)) return true;
    if (lastWord && REGEX_PREV_KEYWORDS.has(lastWord)) return true;
    return false;
  }

  function appendChar(c) {
    out += c;
    if (!/\s/.test(c)) {
      lastNonWs = c;
      if (/[A-Za-z0-9_$]/.test(c)) {
        lastWord += c;
      } else {
        lastWord = '';
      }
    }
  }

  function skipQuotedString(quote) {
    let buf = quote;
    i++;
    while (i < len) {
      const c = code[i];
      buf += c;
      if (c === '\\' && i + 1 < len) {
        buf += code[i + 1];
        i += 2;
        continue;
      }
      i++;
      if (c === quote) break;
    }
    out += buf;
    lastNonWs = quote;
    lastWord = '';
  }

  function skipTemplateLiteral() {
    let buf = '`';
    i++;
    while (i < len) {
      const c = code[i];
      buf += c;
      if (c === '\\' && i + 1 < len) {
        buf += code[i + 1];
        i += 2;
        continue;
      }
      if (c === '$' && code[i + 1] === '{') {
        buf += '{';
        i += 2;
        let braceDepth = 1;
        while (i < len && braceDepth > 0) {
          const inner = code[i];
          if (inner === '"' || inner === "'" || inner === '`') {
            const subQuote = inner;
            buf += subQuote;
            i++;
            while (i < len) {
              const sc = code[i];
              buf += sc;
              if (sc === '\\' && i + 1 < len) {
                buf += code[i + 1];
                i += 2;
                continue;
              }
              i++;
              if (sc === subQuote) break;
            }
            continue;
          }
          if (inner === '{') braceDepth++;
          else if (inner === '}') braceDepth--;
          buf += inner;
          i++;
        }
        continue;
      }
      i++;
      if (c === '`') break;
    }
    out += buf;
    lastNonWs = '`';
    lastWord = '';
  }

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    if (ch === '"' || ch === "'") {
      skipQuotedString(ch);
      continue;
    }

    if (ch === '`') {
      skipTemplateLiteral();
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && code[i] !== '\n' && code[i] !== '\r') i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    if (ch === '/' && canStartRegex()) {
      let buf = '/';
      let inClass = false;
      i++;
      while (i < len) {
        const c = code[i];
        if (c === '\n' || c === '\r') break;
        buf += c;
        if (c === '\\' && i + 1 < len) {
          buf += code[i + 1];
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        i++;
        if (c === '/' && !inClass) break;
      }
      while (i < len && /[gimsuvy]/.test(code[i])) {
        buf += code[i];
        i++;
      }
      out += buf;
      lastNonWs = '/';
      lastWord = '';
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      while (i < len && (code[i] === '\r' || code[i] === '\n' || code[i] === ' ' || code[i] === '\t')) i++;

      out = out.replace(/[ \t]+$/, '');
      if (out.length > 0 && out[out.length - 1] !== '\n') {
        out += '\n';
        lastWord = '';
      }
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      while (i < len && (code[i] === ' ' || code[i] === '\t')) i++;
      const prevOut = out[out.length - 1];
      const nextCh = code[i];
      if (!prevOut || prevOut === '\n') continue;
      if (nextCh && /[A-Za-z0-9_$\]})+\-]/.test(prevOut) && /[A-Za-z0-9_$[{(\/\+\-]/.test(nextCh)) {

        const needSpace =
          (/[A-Za-z0-9_$]/.test(prevOut) && /[A-Za-z0-9_$]/.test(nextCh)) ||
          (prevOut === '+' && nextCh === '+') ||
          (prevOut === '-' && nextCh === '-') ||
          (prevOut === '/' && nextCh === '/');
        if (needSpace) out += ' ';
      } else if (nextCh && !/[;{}(),=:?\n\r]/.test(nextCh) && !/[;{}(),=:?]/.test(prevOut)) {
        out += ' ';
      }
      continue;
    }

    appendChar(ch);
    i++;
  }

  return out.trim();
}

function walkFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full, ext));
    else if (full.toLowerCase().endsWith(ext)) results.push(full);
  }
  return results;
}

function buildMinifiedAssets({ frontendPath, force = false } = {}) {
  const srcCssDir = path.join(frontendPath, 'css');
  const srcJsDir = path.join(frontendPath, 'js');
  const distCssDir = path.join(frontendPath, 'dist', 'css');
  const distJsDir = path.join(frontendPath, 'dist', 'js');

  let cssCount = 0;
  let jsCount = 0;
  let fallbackCount = 0;
  let bytesBefore = 0;
  let bytesAfter = 0;

  for (const file of walkFiles(srcCssDir, '.css')) {
    const rel = path.relative(srcCssDir, file);
    const outPath = path.join(distCssDir, rel);
    const srcStat = fs.statSync(file);
    const srcText = fs.readFileSync(file, 'utf8');
    bytesBefore += Buffer.byteLength(srcText, 'utf8');

    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).mtimeMs >= srcStat.mtimeMs) {
      bytesAfter += fs.statSync(outPath).size;
      cssCount++;
      continue;
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const min = minifyCss(srcText);
    fs.writeFileSync(outPath, min, 'utf8');
    bytesAfter += Buffer.byteLength(min, 'utf8');
    cssCount++;
  }

  for (const file of walkFiles(srcJsDir, '.js')) {
    const rel = path.relative(srcJsDir, file);
    const outPath = path.join(distJsDir, rel);
    const srcStat = fs.statSync(file);
    const srcText = fs.readFileSync(file, 'utf8');
    bytesBefore += Buffer.byteLength(srcText, 'utf8');

    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).mtimeMs >= srcStat.mtimeMs) {
      bytesAfter += fs.statSync(outPath).size;
      jsCount++;
      continue;
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let min = minifyJs(srcText);
    try {
      new Function(min);
    } catch (_) {
      min = srcText;
      fallbackCount++;
    }
    fs.writeFileSync(outPath, min, 'utf8');
    bytesAfter += Buffer.byteLength(min, 'utf8');
    jsCount++;
  }

  return {
    distCssDir,
    distJsDir,
    cssCount,
    jsCount,
    fallbackCount,
    bytesBefore,
    bytesAfter,
    savedPct: bytesBefore > 0 ? Math.round(((bytesBefore - bytesAfter) / bytesBefore) * 1000) / 10 : 0
  };
}

module.exports = {
  minifyCss,
  minifyJs,
  buildMinifiedAssets
};
