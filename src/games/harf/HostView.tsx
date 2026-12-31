// دفتر الحروف, host screen (laptop or TV): lobby with QR, the letter, writing, marking, scores
import { useSignal, useTicker } from "../../shared/hooks";
import { QR } from "../../shared/QR";
import { link } from "./host";
import * as H from "./host";
import { TYPES } from "./data.js";
import { Board, Clock, Letter, winners } from "./parts";

export default function HostView() {
  H.initHost(); useSignal(H.view);
  if (H.ui.mode === "probe") return <main className="page"><h1>دفتر الحروف</h1><p>{link.ok ? "لحظة…" : "عم بنوصل بالإنترنت…"}</p></main>;
  if (H.ui.mode === "other") return <main className="page"><h1>في لعبة شغّالة</h1><p>اللعبة مفتوحة على شاشة تانية.</p>
    <div className="acts"><a className="btn go" href="/harf?join">ادخل كلاعب</a><button className="btn" id="takeover" onClick={H.takeOver}>شغّلها من هون</button></div></main>;
  const { G } = H, V = { lobby: Lobby, ready: Ready, write: Write, mark: Mark, score: Score, end: End }[G.phase as string] as any;
  return <main className="page">
    <div className="bar"><a className="quiet" href="/">كل الألعاب</a><span>{G.round ? "الجولة " + G.round : ""}</span><span dir="ltr">{G.phase !== "lobby" ? H.joinUrl().replace(/^https?:\/\//, "") : ""}</span></div>
    {!link.ok ? <p className="err" role="status">انقطع الاتصال، عم بنرجع نوصل…</p> : null}
    <V key={G.phase} />
  </main>;
}

function Players({ kick }: { kick?: boolean }) {
  const { G } = H;
  return <div className="signs">{G.players.map(p => <div key={p.pid} className={`sign s${p.st} ${H.online(p.pid) ? "" : "away"}`}><b>{p.name}</b>
    {kick ? <button className="quiet" onClick={() => H.kick(p.pid)} aria-label={"شيل " + p.name}>شيل</button>
      : <small>{!H.online(p.pid) ? "مش متصل" : G.phase === "write" ? (G.done[p.pid] ? "خلّص!" : "عم بكتب…") : H.total(p.pid) + " نقطة"}</small>}</div>)}</div>;
}

function Lobby() {
  const { G } = H, u = H.joinUrl();
  return <><h1>دفتر الحروف</h1>
    <div className="join"><div className="qr"><QR text={u} size={270} /></div><div><h2>امسحوا الكود وادخلوا</h2><p className="url">{u.replace(/^https?:\/\//, "")}</p></div></div>
    <h2>مين دخل؟ {G.players.length || ""}</h2>{G.players.length ? <Players kick /> : <p>بنستنى أول واحد.</p>}
    <h2>أي أنواع بدكم؟</h2><div className="cats">{TYPES.map((t, k) => <button key={k} className="btn" data-type={k} aria-pressed={G.types.includes(k)} onClick={() => H.toggleType(k)}>{t.name}</button>)}</div>
    <h2>قديش الوقت؟</h2><div className="cats">{H.SECS.map(s => <button key={s} className="btn" data-secs={s} aria-pressed={G.secs === s} onClick={() => H.setSecs(s)}>{s} ثانية</button>)}</div>
    <p className="err" role="alert">{H.ui.err}</p>
    <div className="acts"><button className="btn go" id="start" onClick={H.start}>يلا نبلّش</button></div>
    <h2>النقاط</h2><p>إجابة ما كتبها غيرك {H.UNIQUE}، مكررة {H.DUPE}، غلط أو فاضية 0.</p></>;
}
function Ready() {
  return <><div className="top"><Letter l={H.G.letter} /><p className="q">كل الإجابات بتبلّش بهاد الحرف</p></div>
    <div className="acts"><button className="btn go" id="go" onClick={H.go}>يلا، ابدأ الوقت</button><button className="btn" id="roll" onClick={H.roll}>غيّر الحرف</button></div><Players /></>;
}
function Write() {
  const { G } = H; useTicker(200);
  return <><div className="top"><Letter l={G.letter} /><Clock ms={H.leftMs()} secs={G.secs} /></div>
    <ol className="five">{G.list.map((id, i) => <li key={id}><b>{i + 1}</b><span>{H.catText(id)}</span><button className="quiet" data-swap={i} aria-label={"غيّر: " + H.catText(id)} onClick={() => H.swap(i)}>غيّرها</button></li>)}</ol>
    <div className="acts"><button className="btn go" id="stop" onClick={H.stop}>وقّفوا الكتابة</button></div><Players /></>;
}
function Mark() {
  const { G } = H;
  return <><div className="top"><Letter l={G.letter} /><p className="q">{H.catText(G.list[G.cur])}</p></div>
    <div className="ans">{H.rows().map(r => <div key={r.pid} className={"an " + (r.text ? r.mark : "")} data-pid={r.pid}><small>{r.name}</small><span className="v">{r.pts}</span><p>{r.text || "—"}</p>
      {r.fit ? null : <span className="hint">شيّكوا: مش مبيّن إنها بتبلّش بـ {G.letter}</span>}
      {r.text ? <div className="acts">{[["d", "مكرر"], ["x", "غلط"]].map(([m, t]) => <button key={m} className="btn" data-m={m} aria-pressed={r.mark === m} onClick={() => H.mark(r.pid, m)}>{t}</button>)}</div> : null}</div>)}</div>
    <div className="acts"><div className="tabs" role="group" aria-label="الخانات">{G.list.map((id, i) => <button key={id} className="btn" data-cur={i} aria-pressed={i === G.cur} aria-label={H.catText(id)} onClick={() => H.setCur(i)}>{i + 1}</button>)}</div>
      {G.cur < H.N - 1 ? <button className="btn go" id="nextcat" onClick={() => H.setCur(G.cur + 1)}>الخانة الجاي</button> : <button className="btn go" id="score" onClick={H.score}>احسبوا النقاط</button>}</div></>;
}
function Score() {
  return <><h1>النقاط</h1><Board list={H.board()} />
    <div className="acts"><button className="btn go" id="next" onClick={H.next}>الجولة الجاي</button><button className="btn" id="back" onClick={H.back}>رجوع للتصحيح</button><button className="btn" id="end" onClick={H.end}>إنهاء اللعبة</button></div></>;
}
function End() {
  const l = H.board().map(p => ({ ...p, gain: null }));
  return <><h1>الفوز لـ {winners(l)}!</h1><Board list={l} /><div className="acts"><button className="btn go" id="again" onClick={H.again}>لعبة جديدة</button></div></>;
}
