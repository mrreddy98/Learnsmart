export type Task = { kind: 'Learn' | 'Review' | 'Quiz'; topic: string; minutes: number };
export type PlanDay = { date: string; tasks: Task[] };

const DAY = 86_400_000;
const MAX_DAYS = 60;
const REVIEW_AFTER = [1, 3, 7, 14, 30];
const WEIGHT = { Learn: 2, Review: 1, Quiz: 1 };

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const addDays = (date: string, days: number) =>
  new Date(toTime(date) + days * DAY).toISOString().slice(0, 10);

/** Today in the student's own time zone. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Share a day's minutes between its tasks in steps of 5, never over the total. */
function shareMinutes(tasks: Omit<Task, 'minutes'>[], minutes: number): Task[] {
  const total = tasks.reduce((sum, task) => sum + WEIGHT[task.kind], 0);
  return tasks.map((task) => ({
    ...task,
    minutes: Math.max(1, Math.floor((minutes * WEIGHT[task.kind]) / total / 5) * 5) || 1,
  }));
}

/**
 * Learn every topic in the first part of the time, review each one at growing
 * gaps, and finish with a full quiz the day before the exam. Weak topics get
 * an extra review on the last day.
 */
export function buildPlan(
  topics: string[],
  examDate: string,
  minutes: number,
  start: string,
  weak: string[] = [],
): PlanDay[] {
  const days = Math.min(Math.round((toTime(examDate) - toTime(start)) / DAY), MAX_DAYS);
  if (!(days >= 1) || topics.length === 0) return [];

  const plan: Omit<Task, 'minutes'>[][] = Array.from({ length: days }, () => []);
  const last = days - 1;
  const learnDays = days === 1 ? 1 : Math.min(topics.length, Math.max(1, Math.ceil(last * 0.6)));

  topics.forEach((topic, index) => {
    const day = Math.floor((index * learnDays) / topics.length);
    plan[day].push({ kind: 'Learn', topic });
    for (const gap of REVIEW_AFTER) {
      if (day + gap < last) plan[day + gap].push({ kind: 'Review', topic });
    }
  });
  for (const topic of weak) {
    if (last > 0 && topics.includes(topic)) plan[last].push({ kind: 'Review', topic });
  }
  plan[last].push({ kind: 'Quiz', topic: 'All topics' });

  return plan
    .map((tasks, index) => ({ date: addDays(start, index), tasks: shareMinutes(tasks, minutes) }))
    .filter((day) => day.tasks.length > 0);
}
