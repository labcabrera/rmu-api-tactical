import { describe, expect, it } from 'vitest';
import { idList } from '../../../../src/modules/shared/interfaces/http/id-list.js';

describe('idList', () => {
  it('reads a list separated by commas', () => {
    expect(idList('a, b,,c ')).toEqual(['a', 'b', 'c']);
  });

  it('reads a repeated parameter and a JSON array', () => {
    expect(idList(['a', 'b,c'])).toEqual(['a', 'b', 'c']);
  });

  it('is empty for anything else', () => {
    expect(idList(undefined)).toEqual([]);
    expect(idList({ actors: ['a'] })).toEqual([]);
    expect(idList(['a', 3])).toEqual(['a']);
  });
});
