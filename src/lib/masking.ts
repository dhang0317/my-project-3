export function getHintPattern(word: string): string {
  const clean = word.trim();
  if (!clean) return '_____';

  // Preserve French articles (le, la, l', l’, les, un, une, des, se, s', s’) if present
  const articleMatch = clean.match(/^(le\s+|la\s+|les\s+|un\s+|une\s+|des\s+|se\s+|l['’]|s['’])/i);
  const prefix = articleMatch ? articleMatch[0] : '';
  const body = clean.slice(prefix.length);

  if (body.length <= 2) {
    return `${prefix}${body[0] ?? ''} _`;
  }

  const chars = [...body];
  const maskedBody = chars
    .map((ch, idx) => {
      if (idx === 0 || idx === chars.length - 1 || ch === ' ' || ch === '’' || ch === "'" || ch === '-') {
        return ch;
      }
      return '_';
    })
    .join(' ');

  return prefix ? `${prefix}${maskedBody}` : maskedBody;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripFrenchArticle(word: string): string {
  return word
    .trim()
    .replace(/^(le\s+|la\s+|les\s+|un\s+|une\s+|des\s+|se\s+|l['’]|s['’])/i, '')
    .trim();
}

export function makeClozeSentence(example: string | undefined, word: string): string {
  if (!example) return '_____';

  const candidates = [word.trim(), stripFrenchArticle(word)].filter(Boolean);

  for (const candidate of candidates) {
    const exactRegex = new RegExp(`(?<![\\p{L}])${escapeRegExp(candidate)}(?![\\p{L}])`, 'iu');
    if (exactRegex.test(example)) {
      return example.replace(exactRegex, '_____');
    }
  }

  // Fallback: match stem (first 75% of characters for conjugated verbs / plural nouns)
  const core = stripFrenchArticle(word);
  if (core.length >= 4) {
    const stemLen = Math.max(3, Math.floor(core.length * 0.75));
    const stem = core.slice(0, stemLen);
    const stemRegex = new RegExp(`(?<![\\p{L}])${escapeRegExp(stem)}[\\p{L}]*`, 'iu');
    if (stemRegex.test(example)) {
      return example.replace(stemRegex, '_____');
    }
  }

  return `${example} ( _____ )`;
}
