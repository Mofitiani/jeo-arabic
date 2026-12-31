// دفتر الحروف, phone screens: name, the five answers, results
import { useEffect, useRef, useState } from "react";
import { useSignal, useTicker } from "../../shared/hooks";
import { P, S, st, view, me, live, leftMs, initPlayer, join, leave, type, setDone } from "./player";
import { Board, Clock, Letter, winners } from "./parts";

export default function PlayerView() {
  initPlayer(); useSignal(view); useTicker(1000);
  const on = live(), m = on && me();
  useEffect(() => { scrollTo(0, 0); }, [S && S.phase, S && S.cur, S && S.round]);
  return <main className="page phone">
    {P.name ? <div className="bar"><b>{P.name}</b><span>{m ? m.score + " نقطة" : ""}</span></div> : null}
    {!P.name ? <NameForm /> : !on ? <><h1>بنستنى الشاشة…</h1><p>تأكدوا إن اللعبة مفتوحة عاللابتوب.</p></> : !m ? <p>لحظة، عم بندخّلك…</p> : <Body />}
  </main>;
}
function NameForm() {
  const [v, setV] = useState("");
  return <form onSubmit={e => { e.preventDefault(); if (v.trim()) join(v); }}><h1>شو اسمك؟</h1><p className="err" role="alert">{st.err}</p>
    <input id="nm" aria-label="اسمك" maxLength={14} autoComplete="off" value={v} onChange={e => setV(e.target.value)} /><div className="acts"><button className="btn go">ادخل</button></div></form>;
}
function Body() {
  const list = [...S.players].sort((a, b) => b.score - a.score);
  if (S.phase === "write") return <Write />;
  if (S.phase === "ready") return <div className="top"><Letter l={S.letter} /><p className="q">جهّز حالك، كل الإجابات بهاد الحرف</p></div>;
  if (S.phase === "mark") {
    const mine = S.rows.find(r => r.pid === P.pid), one = (r, who) => <div key={r.pid} className={"an " + (r.text ? r.mark : "")}><small>{who}</small><span className="v">{r.pts}</span><p>{r.text || "—"}</p></div>;
    return <><h2>{S.cur + 1}. {S.list[S.cur]}</h2><div className="ans">{mine ? one(mine, "إجابتك") : null}{S.rows.filter(r => r !== mine).map(r => one(r, r.name))}</div></>;
  }
  if (S.phase === "score") return <><h1>النقاط</h1><Board list={list} /></>;
  if (S.phase === "end") return <><h1>الفوز لـ {winners(list)}!</h1><Board list={list} /></>;
  return <><h1>إنت جوا!</h1><p>استنى لحد ما الكل يدخل، واللعبة بتبلّش من اللابتوب.</p><button className="quiet" id="leave" onClick={leave}>هاد مش اسمي</button></>;
}
function Write() {
  useTicker(200);
  const box = useRef<HTMLDivElement>(null), ms = leftMs(), done = me().done;
  return <><div className="top stick"><Letter l={S.letter} /><Clock ms={ms} secs={S.secs} /></div>
    <div ref={box}>{S.list.map((t, i) => <label key={S.ids[i]} className="fld"><span>{i + 1}. {t}</span>
      <input id={"a" + i} maxLength={40} autoComplete="off" autoCorrect="off" enterKeyHint={i < S.list.length - 1 ? "next" : "done"} disabled={!ms} value={P.a[i]} onChange={e => type(i, e.target.value)}
        onKeyDown={e => { if (e.key !== "Enter" || e.nativeEvent.isComposing) return; e.preventDefault(); const nx = box.current!.querySelectorAll("input")[i + 1]; if (nx) nx.focus(); else e.currentTarget.blur(); }} /></label>)}</div>
    <div className="acts"><button className="btn go" id="done" disabled={!ms} onClick={() => setDone(!done)}>{done ? "خلصت! اضغط لو بدك تكمّل" : "خلصت"}</button></div></>;
}
