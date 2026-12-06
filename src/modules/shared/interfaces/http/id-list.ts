/** The identifiers of a list given as a query parameter (`a,b`, or repeated) or as a JSON array: trimmed, without empty ones. */
export function idList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return items
    .filter((item): item is string => typeof item === 'string')
    .flatMap(item => item.split(','))
    .map(item => item.trim())
    .filter(item => item !== '');
}
