import { describe, expect, it } from 'vitest';
import { ICON_NAMES, parseIconNames, searchIcons } from '../src/lib/mdiNames';

describe('MDI icon names', () => {
  it('parses class names from the stylesheet', () => {
    expect(parseIconNames('.mdi-b::before{} .mdi-a-b::before{} .mdi-b::before{}')).toEqual(['mdi-a-b', 'mdi-b']);
  });

  it('bundles the full icon set', () => {
    expect(ICON_NAMES.length).toBeGreaterThan(7000);
    expect(ICON_NAMES).toContain('mdi-sleep');
  });

  it('ranks the exact match first', () => {
    expect(searchIcons('sleep')[0]).toBe('mdi-sleep');
    expect(searchIcons('mdi-run')[0]).toBe('mdi-run');
  });

  it('matches every word in any order', () => {
    const results = searchIcons('outline food');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((n) => n.includes('food') && n.includes('outline'))).toBe(true);
  });

  it('limits results and handles no matches', () => {
    expect(searchIcons('', ICON_NAMES, 10)).toHaveLength(10);
    expect(searchIcons('zzzznotanicon')).toEqual([]);
  });
});
