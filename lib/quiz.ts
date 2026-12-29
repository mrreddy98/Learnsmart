import type { Question } from './types';

export type TopicScore = { topic: string; right: number; total: number };

export function scoreByTopic(questions: Question[], answers: number[]): TopicScore[] {
  const scores = new Map<string, TopicScore>();
  questions.forEach((question, index) => {
    const score = scores.get(question.topic) ?? { topic: question.topic, right: 0, total: 0 };
    score.total += 1;
    if (answers[index] === question.answer_index) score.right += 1;
    scores.set(question.topic, score);
  });
  return [...scores.values()];
}

/** Topics where fewer than 70% of the answers were right. */
export const weakTopics = (scores: TopicScore[]) =>
  scores.filter(({ right, total }) => right / total < 0.7).map(({ topic }) => topic);

const QUIZ_LENGTH = 20;
/** Long documents have many questions. Each try asks a different 20, in document order. */
export function pickQuestions(questions: Question[], random = Math.random): Question[] {
  if (questions.length <= QUIZ_LENGTH) return questions;
  const order = questions.map((_, index) => ({ index, key: random() })).sort((a, b) => a.key - b.key);
  return order.slice(0, QUIZ_LENGTH).map(({ index }) => index).sort((a, b) => a - b).map((index) => questions[index]);
}
