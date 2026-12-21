const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function initials(name: string): string {
  return name.trim().replace(/^@/, '').split(/\s+/).slice(0, 2)
    .map(part => graphemes.segment(part).containing(0)?.segment)
    .join('').toUpperCase();
}
