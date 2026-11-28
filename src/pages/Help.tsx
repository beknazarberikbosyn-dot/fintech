import { useT } from "../i18n";
import { BIAS, FEATURES } from "../lib/features";
import { DotBar } from "../components/Marks";

export function Help() {
  const { t, lang } = useT();
  const shown = FEATURES.filter((f) => f.weight !== 0).sort((a, b) => b.weight - a.weight);
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t.help.title}</h1>
      </header>

      <div className="help-grid">
        <section>
          <ol className="help-steps">
            {t.help.steps.map((s, i) => (
              <li key={i}>
                <span className="num help-n" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{s}</p>
              </li>
            ))}
          </ol>
          <div className="help-calls">
            <a className="btn" href="tel:102">
              102
            </a>
            <a className="btn ghost" href="tel:1459">
              1459
            </a>
          </div>
          <p className="help-talk">{t.help.talk}</p>
        </section>

        <section aria-labelledby="about-h">
          <h2 id="about-h" className="h2">
            {t.help.about}
          </h2>
          <p className="muted">{t.help.aboutText}</p>
          <h2 className="h2 sim-sub">{t.help.method}</h2>
          <p className="muted">{t.help.methodText}</p>
          <ul className="weights">
            <li className="label num">bias {BIAS.toFixed(1)}</li>
            {shown.map((f) => (
              <li key={f.id} className={f.weight > 0 ? "v-stop" : "v-safe"}>
                <span>{f.label[lang]}</span>
                <span className="num w">{f.weight > 0 ? "+" : ""}{f.weight.toFixed(1)}</span>
                <DotBar value={f.weight} dots={10} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
