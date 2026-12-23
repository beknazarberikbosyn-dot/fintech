import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { LangContext, type Lang } from "./i18n";
import { load, save } from "./lib/store";
import { Layout } from "./components/Layout";
import { Check } from "./pages/Check";
import { Simulate } from "./pages/Simulate";
import { Trainer } from "./pages/Trainer";
import { Investigate } from "./pages/Investigate";
import { Accuracy } from "./pages/Accuracy";
import { Help } from "./pages/Help";

export function App() {
  const [lang, setLangState] = useState<Lang>(() => load<Lang>("lang", "ru"));
  const setLang = (l: Lang) => {
    setLangState(l);
    save("lang", l);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <Layout>
        <Routes>
          <Route path="/" element={<Check />} />
          <Route path="/simulate" element={<Simulate />} />
          <Route path="/trainer" element={<Trainer />} />
          <Route path="/investigate" element={<Investigate />} />
          <Route path="/accuracy" element={<Accuracy />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<Check />} />
        </Routes>
      </Layout>
    </LangContext.Provider>
  );
}
