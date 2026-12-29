import { describe, expect, it } from 'vitest';
import { addDays, buildPlan, today } from '../lib/plan';
import { joinSets, splitText } from '../lib/parts';
import { pickQuestions, scoreByTopic, weakTopics } from '../lib/quiz';
import { applyItems, clearSent, EMPTY, itemKey, toItem, type Saved } from '../lib/items';
import { groupReaders } from '../lib/readers';
import { segments } from '../lib/segments';
import type { Point, Question, StudySet } from '../lib/types';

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

describe('account sync', () => {
  const saved: Saved = {
    ...EMPTY,
    marks: { doc: { a: 'learnt', b: 'focus' } },
    pending: { [itemKey('mark', 'doc', 'a')]: 5, [itemKey('mark', 'doc', 'gone')]: 5 },
  };
  it('keeps unsent changes and takes everything else from the account', () => {
    const mark = (item_id: string, value: unknown) => ({ kind: 'mark' as const, doc_id: 'doc', item_id, value });
    const result = applyItems(saved, [mark('a', 'focus'), mark('b', null), mark('c', 'learnt'), mark('gone', 'learnt')]);
    expect(result.marks.doc).toEqual({ a: 'learnt', c: 'learnt' });
    expect(saved.marks.doc).toEqual({ a: 'learnt', b: 'focus' });
  });
  it('sends removals as null', () => {
    expect(toItem(saved, itemKey('mark', 'doc', 'gone'))).toEqual({ kind: 'mark', doc_id: 'doc', item_id: 'gone', value: null });
  });
  it('keeps a change made while an older one was sending', () => {
    const key = itemKey('mark', 'doc', 'a');
    expect(clearSent(saved, { [key]: 5 }).pending).not.toHaveProperty([key]);
    expect(clearSent(saved, { [key]: 4 }).pending).toHaveProperty([key], 5);
  });
});

describe('groupReaders', () => {
  it('groups rows and never shows more than the document holds', () => {
    const library = [{ id: 'doc', title: 'Doc', subject: '', sections: 1, points: ['a', 'b', 'c'] }];
    const row = { reader_id: '1', name: '', email: 'a@x.com', doc_id: 'doc', learnt: 5, focus: 2, last_active: '2027-01-01' };
    const readers = groupReaders([{ ...row, reader_id: '2', doc_id: null, last_active: null }, row, { ...row, doc_id: 'removed' }], library);
    expect(readers.map((r) => [r.id, r.name, r.learnt, r.focus, r.documents.length])).toEqual([['1', 'a@x.com', 3, 0, 1], ['2', 'a@x.com', 0, 0, 0]]);
  });
});

describe('long documents', () => {
  it('splits text without losing any, close to even', () => {
    const text = Array.from({ length: 9000 }, (_, n) => `Line ${n} holds a full sentence about cells.`).join('\n');
    const parts = splitText(text, 50_000);
    expect(parts.join('')).toBe(text);
    expect(parts.every((part) => part.length < 60_000 && part.length > 30_000)).toBe(true);
    expect(parts.slice(1).every((part) => part.startsWith('Line'))).toBe(true);
    expect(splitText('short')).toEqual(['short']);
    expect(splitText('x'.repeat(120_000), 50_000).join('')).toHaveLength(120_000);
  });
  it('joins parts and keeps section names unique', () => {
    const set = (): StudySet => ({
      title: 'T', mode: 'basic', notice: null,
      topics: [{ title: 'Intro', body: 'b', points: [] }],
      questions: [{ topic: 'Intro', question: 'q', options: [], answer_index: 0, explanation: '', source: '' }],
    });
    const joined = joinSets([set(), set(), set()]);
    expect(joined.topics.map((t) => t.title)).toEqual(['Intro', 'Intro (2)', 'Intro (3)']);
    expect(joined.questions.map((q) => q.topic)).toEqual(['Intro', 'Intro (2)', 'Intro (3)']);
  });
  it('asks at most 20 different questions', () => {
    const questions = Array.from({ length: 50 }, (_, n) => ({ topic: String(n) }) as Question);
    const picked = pickQuestions(questions);
    expect(new Set(picked).size).toBe(20);
    expect(pickQuestions(questions.slice(0, 5))).toHaveLength(5);
  });
});
