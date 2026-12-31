// دفتر الحروف, phone side: joins the game, sends answers as they're typed, shows whatever the host's state says
import { createLink } from "../../shared/realtime";
import { createSignal } from "../../shared/hooks";
import { store, rid } from "../../shared/util";
import { EVENTS, ROOM, N } from "./host";

const PKEY = "harf-player-v1", STALE = 5000;
export const link = createLink("harf-", EVENTS);
export const view = createSignal();
export let P: any = null;                 // { pid, name, rk, ids, a }: a = my answers for round rk
export let S: any = null;
export const st = { lastState: 0, stateAt: 0, err: "" };

export const me = () => S && S.players.find(p => p.pid === P.pid);
export const live = () => !!S && Date.now() - st.lastState < STALE;
export const leftMs = () => S && S.phase === "write" ? Math.max(0, S.left - (Date.now() - st.stateAt)) : 0;
const send = (ev: string, p = {}) => link.send(ev, { pid: P.pid, ...p });
const hello = () => { if (P.name) send(me() ? "here" : "join", { name: P.name }); };

let started = false, deb: any, n = 0, closed = "";
export function initPlayer() {
  if (started) return; started = true;
  P = store.get(PKEY) || {}; if (!P.pid) P.pid = rid(); store.set(PKEY, P);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (Date.now() - st.lastState > 3000) link.reconnect(); else hello(); } });
  link.connect(ROOM, P.pid, {
    msg: (ev, p) => {
      if (ev === "state") {
        if (S && S.hid !== p.hid && live() && p.since < S.since) return;      // an older screen still talking
        S = p; st.lastState = st.stateAt = Date.now(); syncAnswers();
        if (P.name && !me()) send("join", { name: P.name });
        view.bump();
      }
      if ((ev === "kick" || ev === "no") && p.pid === P.pid) {
        st.err = ev === "kick" ? "صاحب الشاشة شال اسمك. اكتبه كمان مرة إذا بدك ترجع." : p.why === "full" ? "اللعبة مليانة." : "في حدا داخل بهاد الاسم. زيد حرف أو اسم العيلة.";
        P.name = ""; if (S) S.players = S.players.filter(x => x.pid !== P.pid);
        store.set(PKEY, P); view.bump();
      }
    },
    status: s => { if (s === "SUBSCRIBED") hello(); view.bump(); }
  });
  setInterval(hello, 3000);
  setInterval(() => { if (S && S.phase === "write" && me() && !leftMs() && closed !== S.rk) { closed = S.rk; flush(); setTimeout(flush, 600); view.bump(); } }, 100);
}
// A new round clears my answers; a swapped category clears just that one
function syncAnswers() {
  if (S.phase !== "write") return;
  if (P.rk !== S.rk) { P.rk = S.rk; P.a = Array(N).fill(""); P.ids = S.ids; }
  S.ids.forEach((id, i) => { if (id !== P.ids[i]) P.a[i] = ""; });
  P.ids = S.ids; store.set(PKEY, P);
}
export function flush() { clearTimeout(deb); n = Math.max(n + 1, Date.now()); send("ans", { rk: P.rk, ids: P.ids, a: P.a, n }); }
export function type(i: number, v: string) { P.a[i] = v; store.set(PKEY, P); view.bump(); clearTimeout(deb); deb = setTimeout(flush, 300); }
export function setDone(v: boolean) { flush(); send("done", { rk: P.rk, v }); const m = me(); if (m) m.done = v; view.bump(); }
export function join(name: string) { st.err = ""; P.name = name.trim().slice(0, 14); store.set(PKEY, P); send("join", { name: P.name }); view.bump(); }
export function leave() { send("leave"); P.name = ""; if (S) S.players = S.players.filter(x => x.pid !== P.pid); store.set(PKEY, P); view.bump(); }
