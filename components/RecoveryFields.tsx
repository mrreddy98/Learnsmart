'use client';

import { useState } from 'react';
import { QUESTIONS } from '@/lib/recovery';

/** Question and answer pairs. Each question can be chosen only once. */
export function RecoveryFields({ count }: { count: number }) {
  const [chosen, setChosen] = useState<string[]>([]);
  return Array.from({ length: count }, (_, index) => (
    <fieldset key={index} className="recovery">
      <label>{count > 1 ? `Question ${index + 1}` : 'Question'}
        <select name={`question-${index}`} required value={chosen[index] ?? ''}
          onChange={(event) => { const next = [...chosen]; next[index] = event.target.value; setChosen(next); }}>
          <option value="">Choose a question</option>
          {Object.entries(QUESTIONS).map(([key, text]) => (
            <option key={key} value={key} disabled={chosen.some((other, place) => place !== index && other === key)}>{text}</option>
          ))}
        </select>
      </label>
      <label>Answer <input name={`answer-${index}`} required minLength={2} maxLength={60} autoComplete="off" autoCapitalize="off" /></label>
    </fieldset>
  ));
}

export function readAnswers(data: FormData): Record<string, string> {
  const answers: Record<string, string> = {};
  for (let index = 0; data.has(`question-${index}`); index += 1) {
    answers[String(data.get(`question-${index}`))] = String(data.get(`answer-${index}`));
  }
  return answers;
}
