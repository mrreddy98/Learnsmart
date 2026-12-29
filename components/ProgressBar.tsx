type Props = { learnt: number; focus: number; total: number };

export function ProgressBar({ learnt, focus, total }: Props) {
  const width = (part: number) => `${total ? (part / total) * 100 : 0}%`;
  return (
    <div className="progress">
      <div className="bar" aria-hidden="true">
        <span className="bar-learnt" style={{ width: width(learnt) }} />
        <span className="bar-focus" style={{ width: width(focus) }} />
      </div>
      <p>
        {learnt} of {total} learnt{focus > 0 && <>, <mark>{focus} to focus on</mark></>}
      </p>
    </div>
  );
}
