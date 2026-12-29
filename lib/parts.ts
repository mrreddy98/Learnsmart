import type { StudySet } from './types';

const PART = 200_000;

/** Cut text into near-equal parts, at a page break or line break where possible. */
export function splitText(text: string, size = PART): string[] {
  const count = Math.ceil(text.length / size);
  const parts: string[] = [];
  let start = 0;
  for (let n = 1; n < count; n += 1) {
    const target = Math.round((text.length * n) / count);
    const near = text.slice(target, target + size / 10);
    const page = near.indexOf('\f');
    const line = near.indexOf('\n');
    const cut = target + (page >= 0 ? page + 1 : line >= 0 ? line + 1 : 0);
    parts.push(text.slice(start, cut));
    start = cut;
  }
  parts.push(text.slice(start));
  return parts;
}

export function joinSets(sets: StudySet[]): StudySet {
  if (sets.length === 1) return sets[0];
  const used = new Set<string>();
  const topics: StudySet['topics'] = [];
  const questions: StudySet['questions'] = [];
  for (const set of sets) {
    const names = new Map<string, string>();
    for (const topic of set.topics) {
      let title = topic.title;
      for (let copy = 2; used.has(title); copy += 1) title = `${topic.title} (${copy})`;
      used.add(title);
      names.set(topic.title, title);
      topics.push({ ...topic, title });
    }
    for (const question of set.questions) questions.push({ ...question, topic: names.get(question.topic) ?? question.topic });
  }
  return { title: sets[0].title, mode: sets[0].mode, notice: sets[0].notice, topics, questions };
}
