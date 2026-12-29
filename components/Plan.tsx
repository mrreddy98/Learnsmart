'use client';

import { setExam } from '@/lib/progress';
import { addDays, buildPlan, today } from '@/lib/plan';
import type { Marks, StudyDocument } from '@/lib/types';

type Props = { document: StudyDocument; marks: Marks; exam?: { date: string; minutes: number } };

const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function Plan({ document, marks, exam }: Props) {
  const start = today();
  const date = exam?.date ?? '';
  const minutes = exam?.minutes ?? 45;
  const { topics } = document.study;
  const left = topics.filter((topic) => topic.points.some((point) => marks[point.id] !== 'learnt'));
  const focus = left.filter((topic) => topic.points.some((point) => marks[point.id] === 'focus'));
  const plan = buildPlan(left.map((topic) => topic.title), date, minutes, start, focus.map((topic) => topic.title));

  return (
    <section className="plan">
      <h2>Plan for your exam</h2>
      <div className="plan-form">
        <label>Exam date
          <input type="date" min={addDays(start, 1)} value={date} onChange={(event) => setExam(document.id, event.target.value, minutes)} />
        </label>
        <label>Time each day
          <select value={minutes} onChange={(event) => setExam(document.id, date, Number(event.target.value))}>
            {[20, 30, 45, 60, 90, 120].map((value) => <option key={value} value={value}>{value} minutes</option>)}
          </select>
        </label>
      </div>
      {left.length === 0 ? (
        <p>You have learnt every section. Take the quiz once more before the exam.</p>
      ) : !date ? (
        <p>Choose your exam date. The plan covers only the sections you have not finished, and updates as you tick things off.</p>
      ) : plan.length === 0 ? (
        <p>Choose a date after today.</p>
      ) : (
        <ol className="days">
          {plan.map((day) => (
            <li key={day.date}>
              <h3>{day.date === start ? 'Today' : dayName(day.date)}</h3>
              <ul>
                {day.tasks.map((task, index) => (
                  <li key={index}><strong>{task.kind}</strong> {task.topic} <span>{task.minutes} min</span></li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
