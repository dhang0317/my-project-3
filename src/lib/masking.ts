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

export function stripFrenchArticle(word: string): string {
  return word
    .trim()
    .replace(/^(le\s+|la\s+|les\s+|un\s+|une\s+|des\s+|se\s+|l['’]|s['’])/i, '')
    .trim();
}

export function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeFrenchDedupKey(word: string): string {
  return stripFrenchArticle(word).toLowerCase().replace(/\s+/g, ' ').trim();
}

export function normalizeFrenchAccentlessKey(word: string): string {
  return stripAccents(normalizeFrenchDedupKey(word));
}

export function isMultiWordPhrase(word: string): boolean {
  const bare = stripFrenchArticle(word).trim();
  return /\s+/.test(bare);
}

export function makeClozeWithMeta(
  example: string | undefined,
  word: string
): { clozeSentence: string; omitOptionArticle: boolean; matched: boolean } {
  if (!example) return { clozeSentence: '_____', omitOptionArticle: false, matched: false };

  const fullWord = word.trim();
  const bareWord = stripFrenchArticle(fullWord);
  const hasArticleInWord = bareWord !== fullWord;

  // 1. Try matching full word (including article if present)
  if (fullWord) {
    const exactFull = new RegExp(`(?<![\\p{L}])${escapeRegExp(fullWord)}(?![\\p{L}])`, 'iu');
    if (exactFull.test(example)) {
      return {
        clozeSentence: example.replace(exactFull, '_____'),
        omitOptionArticle: false,
        matched: true,
      };
    }
  }

  // 2. Try matching bare word (without article) -> sentence already has its own determiner/modifier
  if (bareWord && bareWord !== fullWord) {
    const exactBare = new RegExp(`(?<![\\p{L}])${escapeRegExp(bareWord)}(?![\\p{L}])`, 'iu');
    if (exactBare.test(example)) {
      return {
        clozeSentence: example.replace(exactBare, '_____'),
        omitOptionArticle: true,
        matched: true,
      };
    }
  }

  // 3. Fallback: stem match
  if (bareWord.length >= 4) {
    const stemLen = Math.max(3, Math.floor(bareWord.length * 0.75));
    const stem = bareWord.slice(0, stemLen);
    const stemRegex = new RegExp(`(?<![\\p{L}])${escapeRegExp(stem)}[\\p{L}]*`, 'iu');
    if (stemRegex.test(example)) {
      return {
        clozeSentence: example.replace(stemRegex, '_____'),
        omitOptionArticle: hasArticleInWord,
        matched: true,
      };
    }
  }

  return {
    clozeSentence: `${example} ( _____ )`,
    omitOptionArticle: hasArticleInWord,
    matched: false,
  };
}

export function makeClozeSentence(example: string | undefined, word: string): string {
  return makeClozeWithMeta(example, word).clozeSentence;
}
