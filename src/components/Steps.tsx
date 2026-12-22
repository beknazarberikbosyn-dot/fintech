import { useT } from "../i18n";

/** The one scenario Saq is built around. `at` = the step the user is on. */
export function Steps({ at }: { at: 0 | 1 | 2 | 3 | 4 }) {
  const { t } = useT();
  return (
    <ol className="flow-steps">
      {t.flow.steps.map((s, i) => (
        <li key={i} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>
          <span className="flow-dot" aria-hidden="true" />
          {s}
        </li>
      ))}
    </ol>
  );
}
