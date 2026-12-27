import { lazy, Suspense } from "react";

// Four pages, each a full page load so only one game's code and styles are on screen at a time:
//   /      main menu (TV)
//   /jeo   جيو!      (TV; phones open /jeo?room=CODE)
//   /duel  مبارزة    (TV; phones open /duel?room=CODE)
//   /arena The floor      (one screen, no phones, works offline)
const Menu = lazy(() => import("./menu/Menu"));
const Jeo = lazy(() => import("./games/jeo/Jeo"));
const Duel = lazy(() => import("./games/duel/Duel"));
const Arena = lazy(() => import("./games/arena/Arena"));

export function App() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const Page = path === "/jeo" ? Jeo : path === "/duel" ? Duel : path === "/arena" ? Arena : Menu;
  return <Suspense fallback={null}><Page /></Suspense>;
}
