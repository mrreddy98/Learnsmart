import { describe, expect, it } from 'vitest';
import { addDays, buildPlan, today } from '../lib/plan';
import { scoreByTopic, weakTopics } from '../lib/quiz';
import { segments } from '../lib/segments';
import type { Point, Question } from '../lib/types';

const START = '2027-01-28';
const topics = ['A', 'B', 'C', 'D', 'E'];

describe('buildPlan', () => {
  it.each([1, 2, 3, 5, 10, 30, 60, 400])('covers every topic before an exam %i days away', (days) => {
    for (const minutes of [15, 45, 180]) {
      const exam = addDays(START, days);
      const plan = buildPlan(topics, exam, minutes, START, ['B']);
      const tasks = plan.flatMap((day) => day.tasks);
      expect(tasks.filter((t) => t.kind === 'Learn').map((t) => t.topic)).toEqual(topics);
      expect(plan.every((day) => day.date >= START && day.date < exam)).toBe(true);
      expect(plan.every((day) => day.tasks.reduce((n, t) => n + t.minutes, 0) <= minutes)).toBe(true);
      expect(tasks.every((t) => t.minutes > 0)).toBe(true);
      expect(tasks.at(-1)?.kind).toBe('Quiz');
      for (const topic of topics) {
        const kinds = tasks.filter((t) => t.topic === topic).map((t) => t.kind);
        expect(kinds[0]).toBe('Learn');
      }
    }
  });

  it('has no plan for a past, same-day or missing exam date', () => {
    expect(buildPlan(topics, START, 30, START)).toEqual([]);
    expect(buildPlan(topics, '2026-01-01', 30, START)).toEqual([]);
    expect(buildPlan(topics, '', 30, START)).toEqual([]);
  });

  it('adds weak topics to the last day only once', () => {
    const last = buildPlan(topics, addDays(START, 10), 60, START, ['C']).at(-1)!;
    expect(last.tasks.filter((t) => t.topic === 'C')).toHaveLength(1);
  });

  it('uses the local date', () => {
    expect(today(new Date(2027, 0, 5, 0, 10))).toBe('2027-01-05');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
});

describe('scores', () => {
  const question = (topic: string): Question => ({
    topic, question: '', options: ['', '', '', ''], answer_index: 1, explanation: '', source: '',
  });
  it('finds weak topics', () => {
    const scores = scoreByTopic([question('A'), question('A'), question('B')], [1, 0, 1]);
    expect(scores).toEqual([{ topic: 'A', right: 1, total: 2 }, { topic: 'B', right: 1, total: 1 }]);
    expect(weakTopics(scores)).toEqual(['A']);
  });
});

describe('segments', () => {
  const point = (id: string, source: string): Point => ({ id, source, text: id });
  const body = 'Plants make food. This uses a green pigment called chlorophyll. It absorbs light.\nLast line';
  it('keeps all text and grows quotes to whole sentences', () => {
    const result = segments({ title: '', body, points: [point('a', 'green pigment called'), point('b', 'Last line')] });
    expect(result.map((s) => [s.text, s.points.map((p) => p.id).join()])).toEqual([
      ['Plants make food.', ''],
      ['This uses a green pigment called chlorophyll.', 'a'],
      ['It absorbs light.', ''],
      ['Last line', 'b'],
    ]);
  });
  it('joins points in one sentence and never loses a point', () => {
    const result = segments({ title: '', body, points: [point('a', 'green pigment'), point('b', 'called chlorophyll'), point('c', 'not there')] });
    expect(result.find((s) => s.points.length === 2)?.text).toContain('green pigment');
    expect(result.at(-1)).toMatchObject({ text: 'c' });
  });
});
