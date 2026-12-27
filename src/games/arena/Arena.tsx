import { useEffect } from "react";
import { init, ui, view } from "./game";
import { useSignal } from "../../shared/hooks";
import Portal from "./Portal";
import Play from "./Play";
import "./arena.css";

// The floor: no server and no phones. After the first visit a service worker keeps the page itself on the device,
// so it opens with no internet; players, categories and media live in IndexedDB.
export default function Arena() {
  useSignal(view);
  useEffect(() => {
    document.title = "The floor";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0A1734");
    if (import.meta.env.PROD && import.meta.env.MODE !== "file" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    init();
  }, []);
  if (!ui.ready) return null;
  return <>{ui.saveError ? <div className="alert" role="alert">المتصفح ما عم يقدر يحفظ على هالجهاز. نزّل نسخة قبل ما تسكّر الصفحة.</div> : null}
    {ui.page === "play" ? <Play /> : <Portal />}</>;
}
