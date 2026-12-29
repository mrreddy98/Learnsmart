import type { Point, Topic } from './types';

export type Segment = { text: string; points: Point[] };

/**
 * Cut a section into the sentences that hold a point and the text between
 * them, so points can be ticked where they appear.
 */
export function segments({ body, points }: Topic): Segment[] {
  const found: { start: number; end: number; points: Point[] }[] = [];
  const missing: Point[] = [];
  for (const point of points) {
    const at = body.indexOf(point.source);
    if (at < 0) {
      missing.push(point);
      continue;
    }
    let start = at;
    while (start > 0 && !/(?:[.!?]\s|\n)$/.test(body.slice(Math.max(0, start - 2), start))) start -= 1;
    let end = at + point.source.length;
    while (end < body.length && body[end] !== '\n' && !(/[.!?]/.test(body[end - 1]) && /\s/.test(body[end]))) end += 1;
    found.push({ start, end, points: [point] });
  }
  found.sort((a, b) => a.start - b.start);

  const merged: typeof found = [];
  for (const item of found) {
    const last = merged.at(-1);
    if (last && item.start < last.end) {
      last.end = Math.max(last.end, item.end);
      last.points.push(...item.points);
    } else merged.push(item);
  }

  const result: Segment[] = [];
  let position = 0;
  const addPlain = (text: string) => {
    if (text.trim()) result.push({ text: text.trim(), points: [] });
  };
  for (const { start, end, points: held } of merged) {
    addPlain(body.slice(position, start));
    result.push({ text: body.slice(start, end).trim(), points: held });
    position = end;
  }
  addPlain(body.slice(position));
  for (const point of missing) result.push({ text: point.text, points: [point] });
  return result;
}
