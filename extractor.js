const STANDARD_HTML_TAGS = new Set(`
  a abbr address area article aside audio b base bdi bdo blockquote body br button
  canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt
  em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup
  hr html i iframe img input ins kbd label legend li link main map mark menu meta meter
  nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp
  script search section select slot small source span strong style sub summary sup table
  tbody td template textarea tfoot th thead time title tr track u ul var video wbr svg math
`.trim().split(/\s+/));

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'source', 'track', 'wbr',
]);

const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);

const PANEL_CONTAINER_TAGS = new Set([
  'article', 'aside', 'details', 'dialog', 'div', 'fieldset', 'figure', 'form',
  'main', 'section', 'svg', 'table',
]);

function maskRange(chars, start, end) {
  for (let index = start; index < end; index += 1) {
    if (chars[index] !== '\n' && chars[index] !== '\r') {
      chars[index] = ' ';
    }
  }
}

/**
 * Masks Markdown code fences and inline code while preserving source offsets.
 * Dynamic panels render as HTML, so HTML shown only as code is not a candidate.
 */
function maskMarkdownCode(source) {
  // split('') preserves UTF-16 offsets used by String#indexOf and RegExp.
  // A code-point spread would shift ranges whenever the message contains emoji.
  const chars = source.split('');
  const fencedRanges = [];
  const fencePattern = /(^|\n)(`{3,}|~{3,})[^\n]*(?:\n|$)/g;
  let match;

  while ((match = fencePattern.exec(source)) !== null) {
    const marker = match[2];
    const fenceStart = match.index + match[1].length;
    const contentStart = fencePattern.lastIndex;
    const closingPattern = new RegExp(`(^|\\n)${marker[0]}{${marker.length},}[ \\t]*(?=\\n|$)`, 'g');
    closingPattern.lastIndex = contentStart;
    const closingMatch = closingPattern.exec(source);
    const fenceEnd = closingMatch ? closingPattern.lastIndex : source.length;
    fencedRanges.push([fenceStart, fenceEnd]);
    maskRange(chars, fenceStart, fenceEnd);
    fencePattern.lastIndex = fenceEnd;
  }

  const isInsideFence = (offset) => fencedRanges.some(([start, end]) => offset >= start && offset < end);
  const inlinePattern = /(`+)([^\n]*?)\1/g;
  while ((match = inlinePattern.exec(source)) !== null) {
    if (!isInsideFence(match.index)) {
      maskRange(chars, match.index, inlinePattern.lastIndex);
    }
  }

  return chars.join('');
}

function findTagEnd(source, start) {
  let quote = null;
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (character === '>') return index;
  }
  return -1;
}

function readTag(source, start) {
  if (source.startsWith('<!--', start)) {
    const commentEnd = source.indexOf('-->', start + 4);
    return {
      type: 'comment',
      end: commentEnd === -1 ? source.length : commentEnd + 3,
    };
  }

  if (source.startsWith('<!', start) || source.startsWith('<?', start)) {
    const declarationEnd = findTagEnd(source, start);
    return declarationEnd === -1 ? null : { type: 'declaration', end: declarationEnd + 1 };
  }

  const tagEnd = findTagEnd(source, start);
  if (tagEnd === -1) return null;

  const token = source.slice(start, tagEnd + 1);
  const tokenMatch = token.match(/^<\s*(\/?)\s*([A-Za-z][A-Za-z0-9:-]*)/);
  if (!tokenMatch) return null;

  const name = tokenMatch[2].toLowerCase();
  return {
    type: tokenMatch[1] ? 'close' : 'open',
    name,
    end: tagEnd + 1,
    selfClosing: /\/\s*>$/.test(token),
    standard: STANDARD_HTML_TAGS.has(name),
  };
}

function findRawTextClose(source, tagName, fromIndex) {
  const pattern = new RegExp(`<\\/\\s*${tagName}\\s*>`, 'ig');
  pattern.lastIndex = fromIndex;
  const match = pattern.exec(source);
  return match ? pattern.lastIndex : -1;
}

function scanTopLevelElements(source) {
  const scanSource = maskMarkdownCode(source);
  const roots = [];
  const stack = [];
  let rootStart = -1;
  let cursor = 0;

  while (cursor < scanSource.length) {
    const tagStart = scanSource.indexOf('<', cursor);
    if (tagStart === -1) break;

    const tag = readTag(scanSource, tagStart);
    if (!tag) {
      cursor = tagStart + 1;
      continue;
    }

    if (tag.type === 'comment' || tag.type === 'declaration') {
      cursor = tag.end;
      continue;
    }

    if (!tag.standard) {
      cursor = tag.end;
      continue;
    }

    if (tag.type === 'close') {
      const matchingIndex = stack.lastIndexOf(tag.name);
      if (matchingIndex !== -1) {
        stack.length = matchingIndex;
        if (stack.length === 0 && rootStart !== -1) {
          roots.push({ start: rootStart, end: tag.end, tagName: tag.name });
          rootStart = -1;
        }
      }
      cursor = tag.end;
      continue;
    }

    if (stack.length === 0) rootStart = tagStart;

    if (RAW_TEXT_TAGS.has(tag.name) && !tag.selfClosing) {
      const closeEnd = findRawTextClose(scanSource, tag.name, tag.end);
      if (closeEnd === -1) {
        rootStart = -1;
        cursor = tag.end;
        continue;
      }
      if (stack.length === 0) {
        roots.push({ start: tagStart, end: closeEnd, tagName: tag.name });
        rootStart = -1;
      }
      cursor = closeEnd;
      continue;
    }

    if (tag.selfClosing || VOID_TAGS.has(tag.name)) {
      if (stack.length === 0) {
        roots.push({ start: tagStart, end: tag.end, tagName: tag.name });
        rootStart = -1;
      }
      cursor = tag.end;
      continue;
    }

    stack.push(tag.name);
    cursor = tag.end;
  }

  return roots;
}

function gapContainsOnlyWhitespaceOrComments(gap) {
  return gap.replace(/<!--[\s\S]*?-->/g, '').trim() === '';
}

function groupAdjacentElements(source, roots) {
  if (roots.length === 0) return [];

  const groups = [];
  let current = {
    start: roots[0].start,
    end: roots[0].end,
    roots: [roots[0]],
  };

  for (let index = 1; index < roots.length; index += 1) {
    const root = roots[index];
    const gap = source.slice(current.end, root.start);
    if (gapContainsOnlyWhitespaceOrComments(gap)) {
      current.end = root.end;
      current.roots.push(root);
    } else {
      groups.push(current);
      current = { start: root.start, end: root.end, roots: [root] };
    }
  }
  groups.push(current);
  return groups;
}

function groupLooksLikePanel(source, group) {
  const html = source.slice(group.start, group.end);
  const hasContainer = group.roots.some((root) => PANEL_CONTAINER_TAGS.has(root.tagName));
  const hasStyleBlock = /<style\b/i.test(html);
  const hasInlineStyle = /<[A-Za-z][^>]*\sstyle\s*=/i.test(html);
  return hasContainer && (hasStyleBlock || hasInlineStyle);
}

/**
 * Finds dynamic-panel HTML while leaving surrounding RP prose and Markdown out.
 * Returns exact slices from the raw message; it never executes embedded scripts.
 */
export function extractDynamicPanelSource(source) {
  if (typeof source !== 'string' || source.length === 0) {
    return { text: '', fragments: [], found: false };
  }

  const roots = scanTopLevelElements(source);
  const groups = groupAdjacentElements(source, roots);
  const fragments = groups
    .filter((group) => groupLooksLikePanel(source, group))
    .map((group) => source.slice(group.start, group.end));

  return {
    text: fragments.join('\n\n'),
    fragments,
    found: fragments.length > 0,
  };
}

export function quickMayContainPanel(source) {
  if (typeof source !== 'string' || !/<(?:style|div)\b/i.test(source)) return false;
  return /<(?:style|div)\b/i.test(maskMarkdownCode(source));
}

export const __test = {
  maskMarkdownCode,
  scanTopLevelElements,
  groupAdjacentElements,
};
