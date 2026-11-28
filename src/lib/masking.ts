export function getHintPattern(word: string): string {
  const clean = word.trim();
  if (clean.length <= 2) return `${clean[0] ?? ''} _`;
  const chars = [...clean];
  return chars
    .map((ch, idx) => {
      if (idx === 0 || idx === chars.length - 1 || ch === ' ' || ch === '’' || ch === '-') {
        return ch;
      }
      return '_';
    })
    .join(' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function makeClozeSentence(example: string | undefined, word: string): string {
  if (!example) return '_____';
  const regex = new RegExp(`\\b${escapeRegExp(word)}\\b`, 'i');
  if (regex.test(example)) {
    return example.replace(regex, '_____');
  }
  return example.replace(new RegExp(escapeRegExp(word), 'i'), '_____');
}
