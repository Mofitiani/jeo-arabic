// The floor, the game screen: the floor of squares, the duel, and results
import { useEffect, useRef } from "react";
import { round, unplayed, playOn, waiting, teamsDone, drawCat, send, mates, teamOf, G, S, ui, view, clocks, nm, gcat, count, alive, neighbours, roll, challenge, begin, cancelDuel, mark, undo, pause, proceed, endGame, closeGame, openPortal, startGame, blocker, item, Item } from "./game";
import { useSignal } from "../../shared/hooks";
import { secs } from "../../shared/util";
import { useMedia } from "./Media";

export default function Play() {
  useSignal(view);
  if (!G) return null;
  return G.phase === "duel" && G.duel ? <Duel /> : G.phase === "result" ? <Result /> : G.phase === "over" ? G.teams ? <TeamsOver /> : <Over /> : G.teams ? <Round /> : <Floor />;
}
const squares = (n: number) => n === 1 ? "مربّع واحد" : n === 2 ? "مربّعين" : n <= 10 ? n + " مربّعات" : n + " مربّع";

const End = () => <footer className="ffoot"><button type="button" className="b quiet" onClick={openPortal}>اللاعبين والفئات</button><button type="button" className="b quiet" onClick={() => { if (confirm("ننهي اللعبة ونشوف الترتيب؟")) endGame(); }}>إنهاء اللعبة</button></footer>;

function Score({ big }: { big?: boolean }) {
  const T = G!.teams!;
  return <div className={"score" + (big ? " huge" : "")}>{([0, 1] as const).map(i => <div key={i} className={"t" + i}><span>{T.names[i]}</span><b>{T.score[i]}</b></div>)}</div>;
}
// Team mode, between duels: the category is drawn, then each team sends a player
function Round() {
  const T = G!.teams!, shown = ui.roll || T.cat, left = waiting(), over = T.goal && Math.max(...T.score) >= T.goal, now = round();
  return <main className="floor round">
    <Score />
    <div className="draw">{now.label ? <p className="nth">{now.label}</p> : null}{shown ? <h1 className={ui.roll ? "" : "set"}>{gcat(shown).name}</h1> : <button type="button" className="b main" onClick={drawCat}>سحب فئة</button>}
      {now.swap && !ui.host ? <button type="button" className="b quiet" onClick={drawCat}>فئة غيرها</button> : null}</div>
    {over ? <p className="note">{left.length ? <>قبل ما نخلّص، لازم الكل يلعب. باقي: <b>{left.map(p => p.name).join("، ")}</b></> : "تعادل! الجولة الجاية بتحسمها"}</p> : null}
    <div className="sides">{([0, 1] as const).map(t => <section key={t} className={"t" + t} aria-label={T.names[t]}><h2>{T.pick[t] ? "جاهز" : T.cat && !ui.roll ? "مين بيبارز؟" : T.names[t]} <small>لعبوا {mates(t).filter(p => T.went.includes(p.id)).length} من {mates(t).length}</small></h2>
      <div>{mates(t).map(p => { const done = T.played.includes(p.id); return <button key={p.id} type="button" data-player={p.id} className="who" aria-pressed={T.pick[t] === p.id} disabled={!T.cat || !!ui.roll || done} onClick={() => send(p.id)}>{p.name}{done ? <small>لعب</small> : null}</button>; })}</div></section>)}</div>
    <End />
  </main>;
}
function TeamsOver() {
  const T = G!.teams!, [x, y] = T.score, left = unplayed().length;
  return <main className="res"><p>{x === y ? "تعادل" : "الفريق الفائز"}</p>{x === y ? null : <h1>{T.names[x > y ? 0 : 1]}</h1>}<Score big />
    <div className="btns">{left ? <button type="button" className="b main" onClick={playOn}>نكمّل باقي الفئات ({left})</button> : null}<button type="button" className={"b" + (left ? "" : " main")} disabled={!!blocker()} onClick={() => { if (!left || confirm("نبدأ من الصفر؟ النتيجة الحالية رح تنمحى.")) startGame(); }}>لعبة جديدة</button><button type="button" className="b" onClick={() => { if (!left || confirm("نسكّر هاللعبة؟ النتيجة الحالية رح تنمحى.")) closeGame(); }}>اللاعبين والفئات</button></div></main>;
}

function Floor() {
  const g = G!, near = g.cur ? neighbours(g.cur) : [], rows = [...new Set(g.tiles.map(t => t.row))];
  return <main className="floor">
    <header className="ftop"><h1>{g.cur ? <><b>{nm(g.cur)}</b>، مين الخصم؟</> : ui.roll ? "…" : "الدور على مين؟"}</h1>
      {!g.cur ? <button type="button" className="b main" disabled={!!ui.roll} onClick={roll}>اختيار عشوائي</button> : null}</header>
    <div className="grid">{rows.map(r => <div className="frow" key={r}>{g.tiles.map((t, i) => t.row !== r ? null : (() => {
      const mine = t.owner === (ui.roll || g.cur), can = near.includes(t.owner), next = g.tiles[i + 1];
      // squares with the same owner run together: no line between them
      const j = (next && next.row === r && next.owner === t.owner ? " jn" : "") + (g.tiles.some(o => o.row === r + 1 && o.owner === t.owner && o.x0 === t.x0 && o.x1 === t.x1) ? " jb" : "");
      return <button type="button" key={i} className={"tile" + j + (mine ? " cur" : can ? " can" : g.cur ? " dim" : "")} disabled={!can} data-owner={t.owner} onClick={() => challenge(t.owner)}>
        <b>{nm(t.owner)}</b><span>{gcat(g.hold[t.owner]).name}</span></button>;
    })())}</div>)}</div>
    <End />
  </main>;
}

function Clock({ id }: { id: string }) {
  useSignal(clocks);
  const d = G!.duel!, ms = d.clocks[id], on = d.turn === id && d.state !== "ready", skip = on && d.state === "show" && !d.ok;
  return <div className={"clock" + (on ? " on" : "") + (skip ? " skip" : "") + (ms < 10000 ? " low" : "")}><b>{nm(id)}{G!.teams ? <small className={"t" + teamOf(id)}>{G!.teams.names[teamOf(id)]}</small> : null}</b><span className="t" dir="ltr">{skip ? <em>−3</em> : null}{secs(ms)}</span><i><u style={{ width: 100 * ms / G!.ms + "%" }}></u></i></div>;
}
function Counter() { useSignal(clocks); return <div className="big count" role="status">{Math.max(1, Math.ceil((G!.duel!.until - Date.now()) / 1000))}</div>; }

function Duel() {
  const d = G!.duel!, i = item(), cat = gcat(d.cat).name, live = d.state === "play" || d.state === "show";
  const side = G!.teams ? teamOf(d.turn) : d.turn === d.a ? 0 : 1;
  return <main className={"duel" + (S.tint && d.state !== "ready" ? " up" + side : "")}>
    <div className="stage">
      {d.state === "ready" ? <div className="ready"><p>{nm(d.a)} <span>ضد</span> {nm(d.b)}</p><small>البداية مع {nm(d.a)}</small><button type="button" className="b main" autoFocus hidden={ui.host} onClick={begin}>يلا</button></div>
        : d.state === "count" ? <Counter /> : d.state === "paused" ? <div className="big">وقفة</div> : null}
      {live && i ? <Show key={d.pos + i.id} i={i} on={d.state === "play"} /> : null}
    </div>
    <div className="low"><Clock id={d.a} /><div className="dmid"><h1>{cat}</h1><div className={"ans" + (d.state === "show" ? d.ok ? " ok" : " no" : "")} aria-live="polite">{i && d.state === "show" ? d.ok ? i.answer : <span><i>تمرير</i> {i.answer}</span> : i && ui.peek && d.state === "play" ? <small>{i.answer}</small> : null}</div></div><Clock id={d.b} /></div>
    {ui.host ? null : <footer className="dfoot">{d.state === "ready" ? <button type="button" className="b quiet" onClick={cancelDuel}>رجوع</button> : <>
      <button type="button" className="b main" disabled={d.state !== "play"} onClick={() => mark(true)}>صح <kbd>Space</kbd></button>
      <button type="button" className="b" disabled={d.state !== "play"} onClick={() => mark(false)}>تمرير <span dir="ltr">−3</span> <kbd>P</kbd></button>
      <button type="button" className="b quiet" disabled={d.state === "count"} onClick={pause}>{d.state === "paused" ? "متابعة" : "وقفة"} <kbd>Esc</kbd></button>
      <button type="button" className="b quiet" disabled={!d.prev} onClick={undo}>تراجع <kbd>Z</kbd></button>
      <button type="button" className="b quiet" disabled={d.state !== "play"} onPointerDown={() => { ui.peek = true; view.bump(); }} onPointerUp={() => { ui.peek = false; view.bump(); }} onPointerLeave={() => { if (ui.peek) { ui.peek = false; view.bump(); } }}>الجواب <kbd>H</kbd></button></>}</footer>}
  </main>;
}
function Show({ i, on }: { i: Item; on: boolean }) {
  const url = useMedia(i.media), a = useRef<HTMLAudioElement>(null);
  useEffect(() => { const x = a.current; if (!x) return; if (on) x.play().catch(() => {}); else x.pause(); }, [on, url]);
  const again = useRef(ui.replay); useEffect(() => { const x = a.current; if (x && on && again.current !== ui.replay) { x.currentTime = 0; x.play().catch(() => {}); } again.current = ui.replay; });
  if (i.kind === "text") return <p className={"txt" + ((i.text || "").length > 60 ? " long" : "")}>{i.text}</p>;
  if (url === null) return <p className="txt long">الملف ناقص</p>;
  if (!url) return null;
  if (i.kind === "image") return <img className="pic" src={url} alt="" />;
  return <div className="snd"><audio ref={a} src={url} preload="auto" /><button type="button" className="b" onClick={() => { const x = a.current; if (x) { x.currentTime = 0; x.play().catch(() => {}); } }}>من الأول</button></div>;
}

function Result() {
  const r = G!.result!, T = G!.teams, end = T ? teamsDone() : alive().length < 2;
  return <main className="res"><p>{r.draw ? "خلصت الأسئلة" : <>خلص وقت {nm(r.loser)}</>}{r.answer ? <> · الجواب: <b>{r.answer}</b></> : null}</p>
    <h1>{r.draw ? "تعادل" : nm(r.winner)}</h1>{T ? <><p className="n">{r.draw ? "نقطة لكل فريق" : <>نقطة · {T.names[teamOf(r.winner)]}</>}</p><Score /></> : <p className="n">{squares(count(r.winner))} · {gcat(G!.hold[r.winner]).name}</p>}
    <div className="btns">{end ? <button type="button" className="b main" autoFocus onClick={() => proceed(true)}>النتيجة</button> : T ? <button type="button" className="b main" onClick={() => proceed(true)}>الجولة الجاية</button> : <>
      <button type="button" className="b main" onClick={() => proceed(true)}>تحدّي جديد</button><button type="button" className="b" onClick={() => proceed(false)}>لاعب عشوائي</button></>}</div></main>;
}
function Over() {
  const rank = alive().map(id => ({ id, n: count(id) })).sort((a, b) => b.n - a.n), top = rank.filter(r => r.n === rank[0].n);
  return <main className="res"><p>{top.length > 1 ? "تعادل" : rank.length > 1 ? "أكبر مساحة" : "صاحب الساحة"}</p><h1>{top.map(t => nm(t.id)).join(" و")}</h1>
    {rank.length > 1 ? <ol>{rank.map(r => <li key={r.id}><span>{nm(r.id)}</span><i>{squares(r.n)}</i></li>)}</ol> : null}
    <div className="btns"><button type="button" className="b main" disabled={!!blocker()} onClick={startGame}>لعبة جديدة</button><button type="button" className="b" onClick={closeGame}>اللاعبين والفئات</button></div></main>;
}
