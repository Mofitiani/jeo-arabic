// دفتر الحروف, host side: the authoritative game state. Phones send events; the host publishes "state".
import { TYPES, LETTERS } from "./data.js";
import { createLink } from "../../shared/realtime";
import { store, rid, shuffle, pickOne } from "../../shared/util";
import { normDuel as norm } from "../../shared/match";
import { beepSeq } from "../../shared/sound";
import { createSignal } from "../../shared/hooks";

export const EVENTS = ["join", "ans", "done", "here", "leave", "state", "kick", "no", "take"];
export const ROOM = "MAIN";                    // one game for everyone, so no code to type
export const N = 5, SECS = [60, 90, 120, 180], UNIQUE = 10, DUPE = 5;
const HKEY = "harf-host-v1", GRACE = 1500, AWAY = 9000, STYLES = 8, MAX = 16;

export const link = createLink("harf-", EVENTS);
export const view = createSignal();
export let G: any;
// probe: looking for a game already running on another screen; other: found one; on: this screen runs the game
export const ui = { mode: "probe" as "probe" | "other" | "on", err: "" };
const hid = rid(), seen: Record<string, number> = {}, seq: Record<string, number> = {};
let since = 0;

const ALL = TYPES.flatMap((t, k) => t.items.map((text, i) => ({ id: k + "-" + i, k, text })));
export const catText = (id: string) => (ALL.find(c => c.id === id) || {} as any).text || "";
export const pf = (pid: string) => G.players.find(p => p.pid === pid);
export const online = (pid: string) => Date.now() - (seen[pid] || 0) < AWAY;
export const total = (pid: string) => G.rounds.reduce((s, r) => s + (r[pid] || 0), 0);
export const points = (text: string, mark: string) => !text || mark === "x" ? 0 : mark === "d" ? DUPE : UNIQUE;
const noAl = (s: string) => norm(s).replace(/^ال(?=\S{3})/, "");
export const fits = (text: string) => !text || noAl(text).startsWith(norm(G.letter)) || norm(text).startsWith(norm(G.letter));
export const leftMs = () => G.phase === "write" ? Math.max(0, G.end - Date.now()) : 0;
export const joinUrl = () => location.origin + "/harf?join";
export const board = () => G.players.map(p => ({ ...p, score: total(p.pid), gain: (G.rounds[G.rounds.length - 1] || {})[p.pid] })).sort((a, b) => b.score - a.score);
export const rows = () => G.players.filter(p => G.ans[p.pid]).map(p => {
  const text = G.ans[p.pid][G.cur], mark = (G.marks[p.pid] || [])[G.cur] || "";
  return { pid: p.pid, name: p.name, text, mark, pts: points(text, mark), fit: fits(text) };
});
const saveG = () => store.set(HKEY, G);
const changed = () => { saveG(); view.bump(); pub(); };

const blank = () => ({ gid: rid(), phase: "lobby", players: [], round: 0, letter: "", list: [], end: 0, secs: 90, types: TYPES.map((_, k) => k), ans: {}, marks: {}, done: {}, cur: 0, rounds: [], usedLetters: [], usedCats: [] });

let started = false;
export function initHost() {
  if (started) return; started = true;
  const saved = store.get(HKEY);
  G = saved && saved.gid && Array.isArray(saved.players) ? { ...blank(), ...saved } : blank();
  if (!G.list.every(id => catText(id))) { G.phase = "lobby"; G.list = []; }     // the category list changed since
  link.connect(ROOM, "host-" + hid, { msg: hostMsg, status: st => {
    if (st === "SUBSCRIBED" && ui.mode === "probe") setTimeout(() => { if (ui.mode === "probe") goLive(); }, 1800);
    view.bump(); pub();
  } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !link.ok) link.reconnect(); });
  setInterval(tick, 200);
  setInterval(() => { pub(); view.bump(); }, 1000);
}
function goLive() { ui.mode = "on"; since = Date.now(); changed(); }
// Button on a second screen: run the game here instead
export function takeOver() { link.send("take", { hid }); goLive(); }

function hostMsg(ev: string, p: any) {
  if (ev === "state") {                                   // another screen is running the game
    if (p.hid === hid) return;
    if (ui.mode === "probe" || (ui.mode === "on" && p.since < since)) { ui.mode = "other"; view.bump(); }
    return;
  }
  if (ev === "take") { if (p.hid !== hid) { ui.mode = "other"; view.bump(); } return; }
  if (ui.mode !== "on") return;
  const pid = String(p.pid || "").slice(0, 16); if (!pid) return;
  if (ev === "join") {
    const name = String(p.name || "").trim().replace(/\s+/g, " ").slice(0, 14); if (!name) return;
    const same = G.players.find(x => x.pid !== pid && norm(x.name) === norm(name));
    if (same) {
      if (online(same.pid)) return link.send("no", { pid, why: "taken" });
      if (pf(pid)) G.players = G.players.filter(x => x.pid !== pid);
      repid(same.pid, pid);                               // same name from a new phone: carry on where they left off
    }
    const pl = pf(pid);
    if (pl) pl.name = name;
    else {
      if (G.players.length >= MAX) return link.send("no", { pid, why: "full" });
      const free = Array.from({ length: STYLES }, (_, i) => i).filter(i => !G.players.some(x => x.st === i));
      G.players.push({ pid, name, st: free.length ? free[0] : G.players.length % STYLES });
    }
    seen[pid] = Date.now(); ui.err = "";
    return changed();
  }
  if (!pf(pid)) return;
  if (ev === "leave") { if (G.phase === "lobby") G.players = G.players.filter(x => x.pid !== pid); else seen[pid] = 0; return changed(); }
  seen[pid] = Date.now();
  if (G.phase !== "write" || p.rk !== rk()) return;
  if (ev === "ans" && Array.isArray(p.a) && Array.isArray(p.ids) && p.n > (seq[pid] || 0)) {
    seq[pid] = p.n;
    const old = G.ans[pid] || Array(N).fill("");
    G.ans[pid] = old.map((t, i) => p.ids[i] === G.list[i] ? String(p.a[i] || "").trim().slice(0, 40) : t);
    saveG();
  }
  if (ev === "done") {
    G.done[pid] = !!p.v;
    const on = G.players.filter(x => online(x.pid));
    if (on.length && on.every(x => G.done[x.pid])) return stop();
    changed();
  }
}
function repid(a: string, b: string) {
  pf(a).pid = b;
  [G.ans, G.marks, G.done, ...G.rounds].forEach(o => { if (a in o) { o[b] = o[a]; delete o[a]; } });
}
export const rk = () => G.gid + G.round;                  // names this round, so late messages from another one are ignored

// What phones see. Other players' answers go out only once writing is over, one category at a time.
function pub() {
  if (ui.mode !== "on") return;
  const shown = ["write", "mark", "score"].includes(G.phase);
  link.send("state", {
    hid, since, phase: G.phase, round: G.round, rk: rk(), secs: G.secs, left: leftMs(), cur: G.cur,
    letter: G.phase === "lobby" ? "" : G.letter, ids: shown ? G.list : [], list: shown ? G.list.map(catText) : [],
    players: G.players.map(p => ({ pid: p.pid, name: p.name, score: total(p.pid), gain: G.phase === "score" ? (G.rounds[G.round - 1] || {})[p.pid] : undefined, done: !!G.done[p.pid] })),
    rows: G.phase === "mark" ? rows().map(({ fit, ...r }) => r) : null
  });
}

// ---- rounds ----
const pool = () => ALL.filter(c => G.types.includes(c.k));
function pickCat(k: number) {
  const open = pool().filter(c => !G.list.includes(c.id)); if (!open.length) return null;
  let f = open.filter(c => !G.usedCats.includes(c.id));
  if (!f.length) { G.usedCats = [...G.list]; f = open; }  // all played: start over
  const same = f.filter(c => c.k === k), c = pickOne(same.length ? same : f);
  G.usedCats.push(c.id); return c.id;
}
function rollLetter() {
  let f = LETTERS.filter(l => !G.usedLetters.includes(l));
  if (!f.length) { G.usedLetters = []; f = LETTERS.filter(l => l !== G.letter); }
  G.letter = pickOne(f); G.usedLetters.push(G.letter);
}
function newRound() {
  G.list = []; const ks = shuffle(G.types as number[]);   // a different type for each category, as far as they go
  for (let i = 0; i < N; i++) G.list.push(pickCat(ks[i % ks.length]));
  rollLetter(); G.round++; G.ans = {}; G.marks = {}; G.done = {}; G.cur = 0; G.end = 0; G.phase = "ready";
}
function tick() { if (ui.mode === "on" && G.phase === "write" && Date.now() > G.end + GRACE) finish(); }
// Writing is over: mark answers that are written the same as مكرر; the host can change any mark
function finish() {
  G.phase = "mark"; G.cur = 0; G.marks = {};
  G.players.forEach(p => { G.ans[p.pid] = G.ans[p.pid] || Array(N).fill(""); });
  Object.keys(G.ans).forEach(pid => { G.marks[pid] = Array(N).fill(""); });
  for (let i = 0; i < N; i++) {
    const by: Record<string, string[]> = {};
    Object.keys(G.ans).forEach(pid => { const t = noAl(G.ans[pid][i]); if (t) (by[t] = by[t] || []).push(pid); });
    Object.values(by).forEach(l => { if (l.length > 1) l.forEach(pid => { G.marks[pid][i] = "d"; }); });
  }
  beepSeq([[440, 0, .15], [294, .15, .35]], "triangle");
  changed();
}

// ---- buttons ----
export const toggleType = (k: number) => { G.types = G.types.includes(k) ? G.types.filter(x => x !== k) : [...G.types, k]; changed(); };
export const setSecs = (s: number) => { G.secs = s; changed(); };
export const kick = (pid: string) => { G.players = G.players.filter(x => x.pid !== pid); link.send("kick", { pid }); changed(); };
export function start() {
  ui.err = !G.players.length ? "ما حدا انضم لسا." : !G.types.length ? "اختاروا نوع واحد عالأقل." : "";
  if (ui.err) return view.bump();
  G.gid = rid(); G.rounds = []; G.round = 0; newRound(); changed();
}
export const roll = () => { rollLetter(); changed(); };
export const go = () => { G.phase = "write"; G.end = Date.now() + G.secs * 1000; beepSeq([[660, 0, .1], [990, .1, .2]]); changed(); };
export const stop = () => { G.end = Math.min(G.end, Date.now()); changed(); };
export function swap(i: number) {
  const id = pickCat((ALL.find(c => c.id === G.list[i]) as any).k); if (!id) return;
  G.list[i] = id; Object.values(G.ans).forEach((a: any) => { a[i] = ""; }); G.done = {}; changed();
}
export const setCur = (i: number) => { G.cur = i; changed(); };
export const mark = (pid: string, m: string) => { const l = G.marks[pid]; l[G.cur] = l[G.cur] === m ? "" : m; changed(); };
export function score() {
  G.rounds[G.round - 1] = Object.fromEntries(Object.keys(G.ans).map(pid => [pid, G.ans[pid].reduce((s, t, i) => s + points(t, G.marks[pid][i]), 0)]));
  G.phase = "score"; changed();
}
export const back = () => { G.rounds.length = G.round - 1; G.phase = "mark"; changed(); };
export const next = () => { newRound(); changed(); };
export const end = () => { G.phase = "end"; beepSeq([[523, 0, .15], [659, .12, .15], [784, .24, .15], [1047, .36, .5]]); changed(); };
export const again = () => { G.phase = "lobby"; G.rounds = []; G.round = 0; G.list = []; G.ans = {}; G.marks = {}; G.done = {}; changed(); };
