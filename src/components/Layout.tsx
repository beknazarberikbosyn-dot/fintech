import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useContext } from "react";
import { LangContext, useT, type Lang } from "../i18n";
import { EyeMark, Icon } from "./Marks";

const LANGS: { id: Lang; label: string }[] = [
  { id: "kk", label: "ҚАЗ" },
  { id: "ru", label: "РУС" },
  { id: "en", label: "ENG" },
];

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useT();
  const { lang, setLang } = useContext(LangContext);
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);

  const links = [
    { to: "/", label: t.nav.check },
    { to: "/simulate", label: t.nav.simulate },
    { to: "/trainer", label: t.nav.trainer },
    { to: "/investigate", label: t.nav.investigate },
    { to: "/accuracy", label: t.nav.accuracy },
    { to: "/help", label: t.nav.help },
  ];

  return (
    <>
      <a className="skip" href="#main">
        {t.nav.check}
      </a>
      <header className="top">
        <div className="wrap">
          <div className="top-row">
            <NavLink to="/" className="brand" aria-label="Saq">
              <EyeMark />
              <span className="brand-word">Saq</span>
              <span className="brand-tag">{t.brandTag}</span>
            </NavLink>
            <nav className="nav" aria-label="Saq">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.to === "/"}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <div className="lang" role="group" aria-label={t.lang}>
              {LANGS.map((l) => (
                <button key={l.id} type="button" aria-pressed={lang === l.id} onClick={() => setLang(l.id)} lang={l.id}>
                  {l.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="menu-btn"
              aria-expanded={open}
              aria-controls="sheet"
              aria-label="Menu"
              onClick={() => setOpen((o) => !o)}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
          </div>
          {open && (
            <nav id="sheet" className="sheet" aria-label="Saq">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.to === "/"}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <div className="wrap">
          <div className="rule" />
          <p>{t.footer}</p>
        </div>
      </footer>
    </>
  );
}
