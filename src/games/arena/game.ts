// The floor: a fully offline territory game run from one screen.
// The host enters players and categories in the portal. Each player owns one square and brings one category.
// A player challenges a neighbour, they duel in the neighbour's category, and the winner takes all the loser's squares.
// Team mode has no floor: each round draws a random category, each team sends a player, and the winner's team scores.
import { createSignal } from "../../shared/hooks";
import { rid, shuffle, pickOne } from "../../shared/util";
import { beepSeq } from "../../shared/sound";
import { getKV, setKV, getMedia, putMedia, delMedia, mediaIds } from "./db";

export type Level = 1 | 2 | 3 | 4;
export const LEVELS = ["سهل", "وسط", "صعب", "خبير"];
export type Kind = "text" | "image" | "sound";
export type Item = { id: string; kind: Kind; text?: string; media?: string; answer: string; level?: Level };
export type Cat = { id: string; name: string; items: Item[] };
export type Player = { id: string; name: string; cat: string; team: 0 | 1 };
export type Setup = { players: Player[]; cats: Cat[]; secs: number; mode: "solo" | "teams"; teams: [string, string]; goal: number; tint: boolean };   // tint: the duel background takes the colour of whoever is up
type Teams = {
  names: [string, string]; goal: number; score: [number, number];
  cat: string | null; drawn: string[];                    // this round's category, and those already drawn
  pick: [string | null, string | null]; played: string[]; // who steps up, and who has gone since their team last started over
  went: string[];                                         // everyone who has had at least one turn
  first: 0 | 1;                                           // the team that starts the next duel
};
export type Tile = { row: number; x0: number; x1: number; owner: string };
type Duel = {
  a: string; b: string; cat: string;                      // challenger, defender, the defender's category
  deck: string[]; pos: number; turn: string; clocks: Record<string, number>;
  state: "ready" | "count" | "play" | "show" | "paused";
  until: number;                                          // end of the countdown or of the answer reveal
  ok: boolean;                                            // during "show": was it right, or a pass?
  prev: string | null;                                    // snapshot for undo
};
export type Game = {
  players: Player[]; cats: Cat[]; ms: number;             // copied from the setup at the start, so editing it can't break a game
  tiles: Tile[]; hold: Record<string, string>;            // squares, and the category each player holds now
  used: string[]; cur: string | null; phase: "floor" | "duel" | "result" | "over";
  teams?: Teams;
  duel: Duel | null; result: { winner: string; loser: string; answer: string; draw?: boolean } | null;
};

const PASS_MS = 3000, SHOW_MS = 1300;
export const view = createSignal(), clocks = createSignal();
export const GOALS = [0, 3, 5, 7];   // points to win; 0 plays until every category has been used
const TEAMS: [string, string] = ["الفريق الأول", "الفريق التاني"];
export let S: Setup = { players: [], cats: [], secs: 45, mode: "teams", teams: [...TEAMS], goal: 0, tint: true };
// Before levels, an item was only marked easy or not
const levels = (cats: any[]) => cats.forEach(c => c.items.forEach((i: any) => { if (![1, 2, 3, 4].includes(i.level)) i.level = i.easy ? 1 : 2; delete i.easy; }));
// fills in what an older save or file doesn't have
function complete(s: any): Setup {
  s.mode = s.mode === "teams" ? "teams" : "solo"; if (!GOALS.includes(s.goal)) s.goal = 0;
  s.tint = s.tint !== false;
  s.teams = [0, 1].map(i => Array.isArray(s.teams) && typeof s.teams[i] === "string" ? s.teams[i].slice(0, 24) : TEAMS[i]);
  s.players.forEach((p: any, i: number) => { if (p.team !== 0 && p.team !== 1) p.team = i % 2; });
  levels(s.cats);
  return s;
}
export let G: Game | null = null;
export const ui = { page: "portal" as "portal" | "play", ready: false, peek: false, host: false, replay: 0, roll: null as string | null, saveError: false };

// ---------- saving ----------
const failed = () => { ui.saveError = true; view.bump(); };
export function setupChanged() { setKV("setup", S).catch(failed); view.bump(); }   // saved at once, so closing the page loses nothing
const saveGame = () => { setKV("game", G).catch(failed); };
const changed = () => { saveGame(); view.bump(); };

let started = false;
export async function init() {
  if (started) return; started = true;
  try {
    const s = await getKV("setup"), g = await getKV("game");
    if (s && Array.isArray(s.players) && Array.isArray(s.cats)) S = complete(s);
    if (g && (g.tiles || g.teams)) {
      levels(g.cats); G = g; ui.page = "play"; if (G!.teams && !G!.teams.went) G!.teams.went = [...G!.teams.played];
      const d = G!.duel; if (d && G!.phase === "duel" && d.state !== "ready") { if (d.state === "show" && !afterShow(d)) finish(d, true); else d.state = "paused"; }   // a reload pauses
    }
    // drop files nothing refers to any more
    const keep = new Set([...S.cats, ...(G ? G.cats : [])].flatMap(c => c.items.map(i => i.media)));
    for (const id of await mediaIds()) if (!keep.has(id)) await delMedia(id);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // ask the browser not to evict it
  } catch (e) { ui.saveError = true; }
  ui.ready = true;
  addEventListener("pagehide", () => { if (G) saveGame(); });
  addEventListener("keydown", onKey);
  addEventListener("keyup", e => { if (e.code === "KeyH") setPeek(false); });
  addEventListener("blur", () => setPeek(false));
  setInterval(tick, 100);
  setInterval(() => { if (G && G.duel && G.duel.state === "play") saveGame(); }, 2000);
  view.bump();
}

// ---------- media ----------
const urls = new Map<string, Promise<string>>();
export function mediaURL(id: string) {
  let p = urls.get(id);
  if (!p) { p = getMedia(id).then(b => b ? URL.createObjectURL(b) : ""); urls.set(id, p); }
  return p;
}

// ---------- portal ----------
export const catOf = (id: string) => S.cats.find(c => c.id === id);
export function addPlayer(name: string) {
  const free = S.cats.find(c => !S.players.some(p => p.cat === c.id));
  S.players.push({ id: rid(), name, cat: free ? free.id : "", team: S.players.filter(p => p.team === 1).length < S.players.filter(p => p.team === 0).length ? 1 : 0 }); setupChanged();
}
export function removePlayer(id: string) { S.players = S.players.filter(p => p.id !== id); setupChanged(); }
export function addCat(name: string) {
  const c = { id: rid(), name, items: [] as Item[] }; S.cats.push(c);
  const p = S.players.find(x => !x.cat); if (p) p.cat = c.id;
  setupChanged(); return c.id;
}
export function removeCat(id: string) { S.cats = S.cats.filter(c => c.id !== id); S.players.forEach(p => { if (p.cat === id) p.cat = ""; }); setupChanged(); }
export function addText(c: Cat, text: string, answer: string, level: Level) { c.items.push({ id: rid(), kind: "text", text, answer, level }); setupChanged(); }
export function setLevel(i: Item, n: Level) { i.level = n; setupChanged(); }
export function removeItem(c: Cat, id: string) { c.items = c.items.filter(i => i.id !== id); setupChanged(); }

const plays = (b: Blob) => new Promise<boolean>(ok => {
  const a = new Audio(), u = URL.createObjectURL(b), done = (r: boolean) => { clearTimeout(t); URL.revokeObjectURL(u); ok(r); };
  const t = setTimeout(() => done(false), 5000);
  a.onloadedmetadata = () => done(true); a.onerror = () => done(false); a.preload = "metadata"; a.src = u;
});
// Big photos are scaled down to 2048 px so a game with hundreds of them stays light
async function fitImage(f: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(f), k = 2048 / Math.max(bmp.width, bmp.height);
  if (k >= 1) { bmp.close(); return f; }
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return new Promise(ok => c.toBlob(b => ok(b && b.size < f.size ? b : f), "image/webp", .85));
}
// Each file becomes an item whose answer starts as the file name. Returns the names of files that can't be used.
export async function addFiles(c: Cat, files: File[], level: Level) {
  const bad: string[] = [];
  for (const f of files) {
    try {
      const kind: Kind | null = f.type.startsWith("image/") ? "image" : f.type.startsWith("audio/") ? "sound" : null;
      if (!kind || (kind === "sound" && !(await plays(f)))) throw 0;
      const blob = kind === "image" && f.type !== "image/svg+xml" && f.type !== "image/gif" ? await fitImage(f) : f;
      const id = rid() + rid(); await putMedia(id, new Blob([blob], { type: blob.type }));
      c.items.push({ id: rid(), kind, media: id, answer: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), level });
      setupChanged();
    } catch (e) { bad.push(f.name); }
  }
  return bad;
}
export const usable = (c?: Cat) => c ? c.items.filter(i => i.answer.trim() && (i.kind !== "text" || (i.text || "").trim())) : [];
// Why the game can't start yet ("" when it can)
export function blocker() {
  if (S.players.length < 2) return "أقل شي لاعبين اثنين";
  if (S.mode === "teams") {
    const t = ([0, 1] as const).find(i => !S.players.some(p => p.team === i)); if (t !== undefined) return `${S.teams[t] || TEAMS[t]}: ما في لاعبين`;
    return S.cats.some(c => usable(c).length) ? "" : "لازم فئة وحدة على الأقل";
  }
  const p = S.players.find(x => !catOf(x.cat)); if (p) return `${p.name}: ما في فئة`;
  const e = S.players.find(x => !usable(catOf(x.cat)).length); if (e) return `فئة «${catOf(e.cat)!.name}» فاضية`;
  return "";
}

// ---------- export / import: one file with everything, media included ----------
const toDataURL = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function exportFile() {
  const parts: string[] = ['{"saha":1,"setup":' + JSON.stringify(S) + ',"media":{'];
  let first = true;
  for (const id of new Set(S.cats.flatMap(c => c.items.map(i => i.media)))) {
    const b = id && await getMedia(id); if (!b) continue;
    parts.push((first ? "" : ",") + JSON.stringify(id) + ":" + JSON.stringify(await toDataURL(b))); first = false;
  }
  parts.push("}}");
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob(parts, { type: "application/json" }));
  a.href = u; a.download = "the-floor-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}
const str = (v: any, n = 500) => typeof v === "string" ? v.slice(0, n) : "";
function dataBlob(u: string) {
  const m = /^data:([^;,]*)[^,]*;base64,(.*)$/s.exec(u); if (!m || !/^(image|audio)\//.test(m[1])) return null;
  const bin = atob(m[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: m[1] });
}
export async function importFile(f: File) {
  const j = JSON.parse(await f.text());
  if (!j || j.saha !== 1 || !j.setup || !Array.isArray(j.setup.players) || !Array.isArray(j.setup.cats)) throw new Error("not a saha file");
  const map: Record<string, string> = {};                 // media gets new ids, so it can't overwrite what a running game uses
  for (const [id, u] of Object.entries(j.media || {})) { const b = dataBlob(String(u)); if (b) { map[id] = rid() + rid(); await putMedia(map[id], b); } }
  const cats: Cat[] = j.setup.cats.map((c: any) => ({ id: str(c.id) || rid(), name: str(c.name), items: (Array.isArray(c.items) ? c.items : [])
    .filter((i: any) => i && (i.kind === "text" || ((i.kind === "image" || i.kind === "sound") && map[i.media])))
    .map((i: any) => i.kind === "text" ? { id: rid(), kind: "text", text: str(i.text, 2000), answer: str(i.answer), level: i.level, easy: i.easy } : { id: rid(), kind: i.kind, media: map[i.media], answer: str(i.answer), level: i.level, easy: i.easy }) }));
  const players: Player[] = j.setup.players.map((p: any) => ({ id: rid(), name: str(p.name, 40), cat: cats.some(c => c.id === p.cat) ? p.cat : "", team: p.team })).filter((p: Player) => p.name);
  S = complete({ players, cats, secs: [30, 45, 60].includes(j.setup.secs) ? j.setup.secs : 45, mode: j.setup.mode, teams: j.setup.teams, goal: j.setup.goal, tint: j.setup.tint });
  setupChanged();
}

// ---------- the floor ----------
export const pl = (id: string) => G!.players.find(p => p.id === id)!;
export const nm = (id: string) => (pl(id) || { name: "" }).name;
export const gcat = (id: string) => G!.cats.find(c => c.id === id)!;
export const count = (id: string) => G!.tiles.filter(t => t.owner === id).length;
export const alive = () => [...new Set(G!.tiles.map(t => t.owner))];
// Rows of squares, as square a shape as the number of players allows; a shorter row gets wider squares
export function layout(ids: string[]): Tile[] {
  const rows = Math.ceil(ids.length / Math.ceil(Math.sqrt(ids.length))), base = Math.floor(ids.length / rows), extra = ids.length % rows;
  const out: Tile[] = []; let k = 0;
  for (let r = 0; r < rows; r++) { const n = base + (r < extra ? 1 : 0); for (let i = 0; i < n; i++) out.push({ row: r, x0: i / n, x1: (i + 1) / n, owner: ids[k++] }); }
  return out;
}
const touch = (a: Tile, b: Tile) => a.row === b.row ? Math.abs(a.x0 - b.x1) < 1e-6 || Math.abs(a.x1 - b.x0) < 1e-6
  : Math.abs(a.row - b.row) === 1 && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6;
export const neighbours = (id: string) => [...new Set(G!.tiles.filter(t => t.owner !== id && G!.tiles.some(m => m.owner === id && touch(m, t))).map(t => t.owner))];

export function startGame() {
  if (blocker()) return;
  const players: Player[] = JSON.parse(JSON.stringify(S.players)), cats: Cat[] = JSON.parse(JSON.stringify(S.cats)).map((c: Cat) => ({ ...c, items: usable(c) }));
  if (S.mode === "teams") {
    G = { players, cats: cats.filter(c => c.items.length), ms: S.secs * 1000, tiles: [], hold: {}, used: [], cur: null, phase: "floor", duel: null, result: null,
      teams: { names: S.teams.map((n, i) => n.trim() || TEAMS[i]) as [string, string], goal: S.goal, score: [0, 0], cat: null, drawn: [], pick: [null, null], played: [], went: [], first: pickOne([0, 1] as const) } };
    ui.page = "play"; return changed();
  }
  G = { players, cats, ms: S.secs * 1000, tiles: layout(shuffle(players.map(p => p.id))), hold: Object.fromEntries(players.map(p => [p.id, p.cat])),
    used: [], cur: null, phase: "floor", duel: null, result: null };
  ui.page = "play"; changed();
}
export function openPortal() { if (G && G.duel && G.duel.state !== "ready" && G.duel.state !== "paused") pause(); ui.page = "portal"; view.bump(); }
export function backToGame() { if (G) { ui.page = "play"; view.bump(); } }
export function endGame() { if (!G) return; G.phase = "over"; G.duel = null; changed(); }
// A finished team game can go on through the categories nobody has played yet, with its score
export const unplayed = () => G!.cats.filter(c => !c.items.some(i => G!.used.includes(i.id)));
export function playOn() {
  const T = G && G.teams, left = T ? unplayed().map(c => c.id) : []; if (!T || G!.phase !== "over" || !left.length) return;
  T.drawn = G!.cats.map(c => c.id).filter(c => !left.includes(c)); T.cat = null; T.pick = [null, null]; G!.phase = "floor"; G!.result = null;
  setGoal(0); drawCat();
}
export function closeGame() { G = null; ui.page = "portal"; changed(); }

// Runs a highlight over the ids and settles on one of them at random
function spin(ids: string[], done: (id: string) => void) {
  if (ui.roll) return; let n = 0;
  const step = () => {
    if (!G || G.phase !== "floor") { ui.roll = null; return; }
    if (n++ < 12) { let x = pickOne(ids); if (x === ui.roll) x = pickOne(ids); ui.roll = x; beepSeq([[420, 0, .04, .05]], "triangle"); view.bump(); setTimeout(step, 60 + n * 12); }
    else { ui.roll = null; done(pickOne(ids)); beepSeq([[660, 0, .12], [990, .1, .2]], "triangle"); changed(); }
  };
  step();
}
export function roll() { if (G && !G.teams && G.phase === "floor" && !G.cur) spin(alive(), id => { G!.cur = id; }); }

// ---------- teams ----------
export const teamOf = (id: string) => pl(id).team;
export const mates = (t: 0 | 1) => G!.players.filter(p => p.team === t);
export const waiting = () => G!.players.filter(p => !G!.teams!.went.includes(p.id));
// A team wins once it has the points, is ahead, and every player on both teams has had a turn
// With goal 0 it ends, tied or not, once every category has been played.
export function teamsDone() { const T = G!.teams!, [x, y] = T.score; if (!T.goal) return G!.cats.every(c => T.drawn.includes(c.id)); return Math.max(x, y) >= T.goal && x !== y && !waiting().length; }
// Which category this is, and whether another can be drawn instead
export function round() {
  const T = G!.teams!, total = G!.cats.length, n = T.drawn.length + (T.cat ? 0 : 1);
  return { label: T.goal ? "" : n === total ? "آخر فئة" : `الفئة ${n} من ${total}`, swap: !!T.cat && !ui.roll && (!!T.goal || n < total) };
}
// Also applies to a game already going
export function setGoal(n: number) { S.goal = n; if (G && G.teams && G.phase !== "over") { G.teams.goal = n; changed(); } setupChanged(); }
// Categories come up once each before any returns. A category swapped out before its duel goes back in the pool.
export function drawCat() {
  const T = G && G.teams; if (!T || G!.phase !== "floor") return;
  const all = G!.cats.map(c => c.id); let left = all.filter(c => !T.drawn.includes(c));
  const swap = T.cat;
  if (!left.length && !T.goal) { if (!swap) { G!.phase = "over"; changed(); } return; }
  if (!left.length) { T.drawn = T.cat && all.length > 1 ? [T.cat] : []; left = all.filter(c => !T.drawn.includes(c)); }
  if (swap) T.drawn = T.drawn.filter(c => c !== swap);
  T.cat = null;
  spin(left, id => { T.cat = id; T.drawn.push(id); });
}
export function send(id: string) {
  const T = G && G.teams; if (!T || G!.phase !== "floor" || !T.cat || T.played.includes(id)) return;
  const t = teamOf(id); T.pick[t] = T.pick[t] === id ? null : id;
  if (T.pick[0] && T.pick[1]) {
    const a = T.pick[T.first]!, b = T.pick[1 - T.first]!;
    G!.duel = newDuel(a, b, T.cat); G!.phase = "duel";
  }
  changed();
}
const newDuel = (a: string, b: string, cat: string): Duel => ({ a, b, cat, deck: [], pos: 0, turn: a, clocks: { [a]: G!.ms, [b]: G!.ms }, state: "ready", until: 0, ok: false, prev: null });
export function challenge(target: string) {
  if (!G || G.phase !== "floor" || !G.cur || !neighbours(G.cur).includes(target)) return;
  const a = G.cur, cat = G.hold[target];
  G.duel = newDuel(a, target, cat);
  G.phase = "duel"; changed();
}

// ---------- the duel ----------
// Easy items first, then medium, hard and expert; random within a level.
// Solo: unused items only, and if the category runs out, all of it goes round again.
// Teams: every item once, those not yet used in this game first; when they run out the duel is a draw.
function deal(d: Duel) {
  const items = gcat(d.cat).items, all = items.map(i => i.id), fresh = all.filter(i => !G!.used.includes(i)), last = d.deck[d.deck.length - 1];
  const lv = new Map(items.map(i => [i.id, i.level || 2])), order = (ids: string[]) => shuffle(ids).sort((a, b) => lv.get(a)! - lv.get(b)!);
  const next = order(fresh.length ? fresh : all);
  if (G!.teams) next.push(...order(all.filter(i => !next.includes(i))));
  if (next.length > 1 && next[0] === last) [next[0], next[1]] = [next[1], next[0]];
  d.deck.push(...next);
}
export const item = () => { const d = G!.duel!; return gcat(d.cat).items.find(i => i.id === d.deck[d.pos]); };
function seen() { const i = item(); if (i && !G!.used.includes(i.id)) G!.used.push(i.id); }
export const rival = (d: Duel, id: string) => id === d.a ? d.b : d.a;
export function begin() {
  const d = G && G.duel; if (!d || d.state !== "ready") return;
  deal(d); d.state = "count"; d.until = Date.now() + 3000; lastN = 0; changed();
}
export function cancelDuel() { const d = G && G.duel; if (d && d.state === "ready") { G!.duel = null; G!.phase = "floor"; if (G!.teams) G!.teams.pick = [null, null]; changed(); } }
// Moves to the next item. False when a team duel has none left, which ends it.
function afterShow(d: Duel) {
  if (G!.teams && d.pos + 1 >= d.deck.length) return false;
  d.pos++; if (d.pos >= d.deck.length) deal(d); if (d.ok) d.turn = rival(d, d.turn); seen(); return true;
}
const snap = (d: Duel) => JSON.stringify({ clocks: d.clocks, turn: d.turn, pos: d.pos });
// The clock stops while the answer shows. Right: the other player is up. Pass: 3 seconds off at once, and the same player goes on.
export function mark(ok: boolean) {
  const d = G && G.duel; if (!d || d.state !== "play") return;
  d.prev = snap(d); d.ok = ok; d.state = "show"; d.until = Date.now() + SHOW_MS;
  if (!ok) { d.clocks[d.turn] = Math.max(0, d.clocks[d.turn] - PASS_MS); if (!d.clocks[d.turn]) return finish(d); }
  ok ? beepSeq([[880, 0, .1], [1320, .09, .18]], "triangle") : beepSeq([[300, 0, .16, .14], [200, .15, .32, .14]], "sawtooth");
  changed();
}
export function undo() {
  const d = G && G.duel; if (!d || !d.prev) return;
  Object.assign(d, JSON.parse(d.prev)); d.prev = null; d.state = "paused"; changed();
}
export function pause() {
  const d = G && G.duel; if (!d) return;
  if (d.state === "paused") { d.state = "play"; last = Date.now(); }
  else if (d.state === "play") d.state = "paused";
  else if (d.state === "show") { if (!afterShow(d)) return finish(d, true); d.state = "paused"; }
  else if (d.state === "count") { seen(); d.state = "paused"; }
  else return;
  changed();
}
export function setPeek(on: boolean) { if (ui.peek !== on) { ui.peek = on; view.bump(); } }

let last = 0, lastN = 0, doneAt = 0;
export const sinceDone = () => Date.now() - doneAt;
function tick() {
  const d = G && G.phase === "duel" ? G.duel : null; if (!d) return;
  const now = Date.now();
  if (d.state === "count") {
    const n = Math.ceil((d.until - now) / 1000);
    if (n <= 0) { d.state = "play"; last = now; seen(); beepSeq([[1046, 0, .3]], "triangle"); return changed(); }
    if (n !== lastN) { lastN = n; beepSeq([[620, 0, .09, .07]], "triangle"); clocks.bump(); }
    return;
  }
  if (d.state === "play") {
    d.clocks[d.turn] = Math.max(0, d.clocks[d.turn] - (now - last)); last = now;
    if (!d.clocks[d.turn]) return finish(d);
    clocks.bump();
  }
  if (d.state === "show" && now >= d.until) { if (!afterShow(d)) return finish(d, true); d.state = "play"; last = now; changed(); }
}
// Time's up, or in team mode the items ran out (a draw: a point each). Solo: the winner takes every square the loser had. The category just played is spent, so the winner holds the other one.
function finish(d: Duel, draw = false) {
  const loser = d.turn, winner = rival(d, loser), i = item(); doneAt = Date.now();
  draw ? beepSeq([[523, 0, .15], [523, .18, .3]], "triangle") : beepSeq([[260, 0, .3, .14], [174, .22, .5, .14]], "sawtooth");
  const T = G!.teams;
  if (T) {
    if (draw) { T.score[0]++; T.score[1]++; T.first = teamOf(d.b); }   // whoever didn't start this one starts the next
    else { T.score[teamOf(winner)]++; T.first = teamOf(loser); }       // the team that lost starts the next duel
    for (const id of [winner, loser]) { T.played.push(id); if (!T.went.includes(id)) T.went.push(id); const m = mates(teamOf(id)).map(p => p.id); if (m.every(x => T.played.includes(x))) T.played = T.played.filter(x => !m.includes(x)); }
  } else {
    G!.tiles.forEach(t => { if (t.owner === loser) t.owner = winner; });
    G!.hold[winner] = G!.hold[d.a];
  }
  G!.result = { winner, loser, answer: i ? i.answer : "", draw }; G!.duel = null; G!.phase = "result"; ui.peek = false; changed();
}
// After a result: the winner challenges again, or the next challenger is drawn
export function proceed(again: boolean) {
  if (!G || G.phase !== "result") return;
  const w = G.result!.winner; G.result = null;
  const T = G.teams;
  if (T ? teamsDone() : alive().length < 2) { G.phase = "over"; beepSeq([[523, 0, .15], [659, .13, .15], [784, .26, .15], [1047, .39, .5]], "triangle"); return changed(); }
  G.phase = "floor";
  if (T) { T.pick = [null, null]; T.cat = null; if (T.goal && G.cats.every(c => T.drawn.includes(c.id))) T.drawn = G.cats.length > 1 ? T.drawn.slice(-1) : []; changed(); return drawCat(); }
  G.cur = again ? w : null; changed();
  if (!again) roll();
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (ui.page !== "play" || !G || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (t && t.closest && t.closest("input, select, textarea"))) return;
  const k = e.code, go = (f: () => void) => { e.preventDefault(); f(); }, main = k === "Enter" || k === "NumpadEnter" || k === "Space";
  // a focused button keeps its own Enter / Space, except in the duel, where the keys always judge
  if (main && G.phase !== "duel" && t && t.closest && t.closest("button, a")) return;
  if (G.phase === "floor" && main) { if (G.teams ? !G.teams.cat : !G.cur) go(G.teams ? drawCat : roll); return; }
  if (G.phase === "result" && main) return go(() => { if (Date.now() - doneAt > 1000) proceed(true); });   // a late "right" press must not skip the result
  const d = G.duel; if (G.phase !== "duel" || !d) return;
  if (d.state === "ready") { if (main) go(begin); else if (k === "Escape") go(cancelDuel); return; }
  if (k === "Space") return go(() => d.state === "paused" ? pause() : mark(true));
  if (k === "KeyP") return go(() => mark(false));
  if (k === "Escape") return go(pause);
  if (k === "KeyZ") return go(undo);
  if (k === "KeyH") return go(() => setPeek(true));
}

if (import.meta.env.MODE === "test") Object.assign(window, { __saha: { get S() { return S; }, get G() { return G; }, ui, neighbours, layout, count } });
