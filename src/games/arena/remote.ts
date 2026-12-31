// The host's own screen, game side. The page running the game stays in charge: it publishes what the host needs
// (with the answers) and obeys short commands. Two ways to reach a host screen:
//   - a second window on this computer, over postMessage (no internet; works for the single-file version too)
//   - a phone or another computer, over Supabase Realtime, through a private key in the link
import { getKV, setKV, getMedia } from "./db";
import { S, G, ui, view, nm, gcat, item, teamOf, mates, neighbours, alive, unplayed, teamsDone, round, blocker, LEVELS,
  drawCat, roll, send, challenge, begin, cancelDuel, mark, undo, pause, proceed, playOn, startGame, backToGame, sinceDone } from "./game";

export type HostState = {
  phase: "portal" | "floor" | "duel" | "result" | "over";
  score: { name: string; n: number }[] | null;
  why: string; going: boolean;                                      // portal: why it can't start; is a game waiting?
  cat: string; nth: string; rolling: boolean; swap: boolean; cur: string;
  picks: { id: string; name: string; team: number; on: boolean; done: boolean }[];
  duel: { names: [string, string]; teams: [string, string] | null; clocks: [number, number]; turn: 0 | 1; state: string; left: number; pos: number; total: number;
    kind: string; text: string; answer: string; level: string; thumb: string; ok: boolean; undo: boolean } | null;
  result: { title: string; sub: string; end: boolean } | null;
  left: number;                                                     // over: categories still unplayed
};
export type Cmd = { do: string; id?: string; pos?: number };

// A small copy of the picture on screen, so the host sees it too
const thumbs = new Map<string, string>();
function thumb(id?: string) {
  if (!id) return "";
  if (!thumbs.has(id)) {
    thumbs.set(id, "");
    getMedia(id).then(b => createImageBitmap(b!)).then(m => {
      const k = Math.min(1, 320 / Math.max(m.width, m.height)), c = document.createElement("canvas"); c.width = Math.max(1, m.width * k); c.height = Math.max(1, m.height * k);
      c.getContext("2d")!.drawImage(m, 0, 0, c.width, c.height); m.close(); thumbs.set(id, c.toDataURL("image/webp", .7)); soon();
    }).catch(() => {});
  }
  return thumbs.get(id)!;
}

function snapshot(): HostState {
  const T = G && G.teams, d = G && G.duel, r = G && G.result, rolling = !!ui.roll;
  const s: HostState = { phase: !G || ui.page === "portal" ? "portal" : G.phase, score: T ? T.names.map((name, i) => ({ name, n: T.score[i] })) : null,
    why: blocker(), going: !!G && G.phase !== "over", cat: "", nth: "", rolling, swap: false, cur: "", picks: [], duel: null, result: null, left: 0 };
  if (!G || s.phase === "portal") return s;
  if (s.phase === "floor") {
    if (T) {
      const q = round(); s.nth = q.label; s.cat = T.cat && !rolling ? gcat(T.cat).name : ""; s.swap = q.swap;
      s.picks = ([0, 1] as const).flatMap(t => mates(t).map(p => ({ id: p.id, name: p.name, team: t, on: T.pick[t] === p.id, done: T.played.includes(p.id) })));
    } else if (G.cur && !rolling) { s.cur = nm(G.cur); s.picks = neighbours(G.cur).map(id => ({ id, name: `${nm(id)} · ${gcat(G!.hold[id]).name}`, team: 0, on: false, done: false })); }
  }
  if (d) {
    const i = item(); s.cat = gcat(d.cat).name;
    s.duel = { names: [nm(d.a), nm(d.b)], teams: T ? [T.names[teamOf(d.a)], T.names[teamOf(d.b)]] : null, clocks: [d.clocks[d.a], d.clocks[d.b]], turn: d.turn === d.a ? 0 : 1,
      state: d.state, left: Math.max(0, d.until - Date.now()), pos: d.pos, total: gcat(d.cat).items.length, kind: i ? i.kind : "", text: i ? i.text || "" : "", answer: i ? i.answer : "", level: i ? LEVELS[(i.level || 2) - 1] : "",
      thumb: i && i.kind === "image" ? thumb(i.media) : "", ok: d.ok, undo: !!d.prev };
  }
  if (r) s.result = { title: r.draw ? "تعادل" : nm(r.winner), sub: r.draw ? "خلصت الأسئلة، نقطة لكل فريق" : `خلص وقت ${nm(r.loser)}`, end: T ? teamsDone() : alive().length < 2 };
  if (s.phase === "over" && T) { s.left = unplayed().length; const [x, y] = T.score; s.result = { title: x === y ? "تعادل" : T.names[x > y ? 0 : 1], sub: "خلصت اللعبة", end: true }; }
  else if (s.phase === "over") s.result = { title: "خلصت اللعبة", sub: "", end: true };
  return s;
}

function obey(c: Cmd) {
  const d = G && G.duel, play = ui.page === "play";
  if (!play) { if (c.do === "resume" && G) backToGame(); else if (c.do === "start" && (!G || G.phase === "over")) startGame(); return; }
  if (!G) return;
  switch (c.do) {
    case "draw": return G.teams ? drawCat() : G.cur ? undefined : roll();
    case "send": return c.id && !ui.roll ? G.teams ? G.players.some(p => p.id === c.id) ? send(c.id) : undefined : challenge(c.id) : undefined;
    case "begin": return begin();
    case "cancel": return cancelDuel();
    case "right": case "pass": if (d && d.pos === c.pos) mark(c.do === "right"); return;   // a late tap must not judge the next item
    case "undo": return undo();
    case "pause": return pause();
    case "replay": ui.replay++; return view.bump();
    case "next": if (sinceDone() > 1000) proceed(true); return;
    case "random": if (sinceDone() > 1000) proceed(false); return;
    case "playon": return playOn();
    case "again": if (G.phase === "over" && !(G.teams && unplayed().length)) startGame(); return;
  }
}

// ---------- connections ----------
export const PHONE = import.meta.env.MODE !== "file";   // the single file has no address a phone could open
export const phone = { key: "", ok: false };
let win: Window | null = null, link: any = null, seen = 0, timer: any = null;
const localTarget = location.protocol === "file:" ? "*" : location.origin;
function publish() {
  const s = snapshot();
  if (win && !win.closed) win.postMessage({ floor: "state", s }, localTarget);
  if (link && link.ok) link.send("state", s);
}
function soon() { if (!timer) timer = setTimeout(() => { timer = null; if (win || link) publish(); }, 60); }
function heard() { seen = Date.now(); if (!ui.host) { ui.host = true; view.bump(); } }

export const hostURL = () => `${location.origin}/arena?host=${phone.key}`;
export function openWindow() { win = window.open(location.href.split(/[?#]/)[0] + "?host=local", "the-floor-host", "popup,width=460,height=780"); }
export async function openPhone() {
  if (!PHONE || link) return;
  if (!phone.key) { phone.key = [...crypto.getRandomValues(new Uint8Array(10))].map(n => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join(""); setKV("host", phone.key).catch(() => {}); }
  view.bump();
  try {
    const { createLink } = await import("../../shared/realtime");
    link = createLink("flr-", ["hello", "cmd"]);
    link.connect(phone.key, "screen", { msg: (ev: string, m: any) => { heard(); if (ev === "cmd") obey(m); publish(); }, status: (st: string) => { phone.ok = st === "SUBSCRIBED"; if (phone.ok) publish(); view.bump(); } });
  } catch (e) { link = null; }
}
export function closePhone() { if (link) link.disconnect(); link = null; phone.key = ""; phone.ok = false; seen = 0; ui.host = false; setKV("host", "").catch(() => {}); view.bump(); }

let on = false;
export async function startRemote() {
  if (on) return; on = true;
  view.subscribe(soon);
  addEventListener("message", e => {
    if (!e.data || !e.data.floor || !e.source || e.source === window || (location.protocol !== "file:" && e.origin !== location.origin)) return;
    win = e.source as Window; heard(); if (e.data.floor === "cmd") obey(e.data.c || {}); publish();
  });
  setInterval(() => { if (ui.host) publish(); if (ui.host && Date.now() - seen > 10000) { ui.host = false; view.bump(); } }, 2000);
  if (PHONE) try { phone.key = (await getKV("host")) || ""; if (phone.key) openPhone(); } catch (e) {}
}
