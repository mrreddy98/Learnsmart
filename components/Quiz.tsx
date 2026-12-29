'use client';

import { useEffect, useRef, useState } from 'react';
import { setMarks } from '@/lib/progress';
import { pickQuestions, scoreByTopic, weakTopics } from '@/lib/quiz';
import type { StudyDocument } from '@/lib/types';

export function Quiz({ document }: { document: StudyDocument }) {
  const { topics } = document.study;
  const [questions, setQuestions] = useState(() => pickQuestions(document.study.questions));
  const [answers, setAnswers] = useState<number[]>([]);
  const [position, setPosition] = useState(0);
  const [marked, setMarked] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // Move the keyboard and screen reader to each new question.
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [position]);

  if (questions.length === 0) return <p>There is no quiz for this document. Its text did not have enough different words to write good questions.</p>;

  if (position === questions.length) {
    const scores = scoreByTopic(questions, answers);
    const weak = weakTopics(scores);
    const right = scores.reduce((sum, score) => sum + score.right, 0);
    const weakPoints = topics.filter((topic) => weak.includes(topic.title)).flatMap((topic) => topic.points.map((point) => point.id));
    return (
      <section className="quiz">
        <h2 ref={heading} tabIndex={-1}>You got {right} of {questions.length} right</h2>
        <table>
          <thead><tr><th scope="col">Section</th><th scope="col">Right</th></tr></thead>
          <tbody>
            {scores.map((score) => (
              <tr key={score.topic}>
                <th scope="row">{weak.includes(score.topic) ? <mark>{score.topic}</mark> : score.topic}</th>
                <td>{score.right} of {score.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {weak.length > 0 && !marked && (
          <button type="button" className="button" onClick={() => { setMarks(document.id, weakPoints, 'focus'); setMarked(true); }}>
            Add highlighted sections to focus list
          </button>
        )}
        <p role="status">{marked && 'Added to your focus list.'}</p>
        <button type="button" className="button button-quiet" onClick={() => { setQuestions(pickQuestions(document.study.questions)); setAnswers([]); setPosition(0); setMarked(false); }}>
          Take the quiz again
        </button>
      </section>
    );
  }

  const question = questions[position];
  const answer = answers[position];
  const answered = answer !== undefined;
  return (
    <section className="quiz">
      <p className="small">Question {position + 1} of {questions.length}, {question.topic}</p>
      <h2 ref={heading} tabIndex={-1}>{question.question}</h2>
      <div className="options">
        {question.options.map((option, index) => {
          const state = !answered ? '' : index === question.answer_index ? 'right' : index === answer ? 'wrong' : '';
          return (
            <button key={option} type="button" className={state} aria-disabled={answered}
              onClick={() => { if (!answered) setAnswers([...answers.slice(0, position), index]); }}>
              <span>{option}</span>
              {state && <strong>{state === 'right' ? 'Right answer' : 'Your answer'}</strong>}
            </button>
          );
        })}
      </div>
      <div role="status">
        {answered && (
          <div className="feedback">
            <p><strong>{answer === question.answer_index ? 'Correct.' : 'Not quite.'}</strong> {question.explanation}</p>
            <p>From the document: <mark>{question.source}</mark></p>
          </div>
        )}
      </div>
      {answered && (
        <button type="button" className="button" onClick={() => setPosition(position + 1)}>
          {position + 1 === questions.length ? 'See your score' : 'Next question'}
        </button>
      )}
    </section>
  );
}
