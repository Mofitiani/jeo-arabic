// The host's window (/arena?host), opened by the game page: the answer, the clocks and every control. It holds no game state of its own.
import { useEffect, useRef, useState } from "react";
import { secs } from "../../shared/util";
import { useTicker } from "../../shared/hooks";
import type { HostState, Cmd } from "./remote";
import "./host.css";

const opener_ = window.opener as Window | null;

function useScreen() {
  const [s, setS] = useState<HostState | null>(null), at = useRef(0);
  const post = (floor: "hello" | "cmd", c?: Cmd) => { if (opener_ && !opener_.closed) opener_.postMessage({ floor, c }, location.protocol === "file:" ? "*" : location.origin); };
  useEffect(() => {
    const msg = (e: MessageEvent) => { if (e.source === opener_ && e.data && e.data.floor === "state") { at.current = Date.now(); setS(e.data.s); } };
    addEventListener("message", msg); post("hello");
    const beat = setInterval(() => post("hello"), 2000);
    return () => { clearInterval(beat); removeEventListener("message", msg); };
  }, []);
  return { s, at, cmd: (c: Cmd) => post("cmd", c) };
}

export default function Host() {
  const { s, at, cmd } = useScreen(); useTicker(200);
  const lost = Date.now() - at.current > 9000, ref = useRef<{ s: HostState | null; lost: boolean }>({ s, lost }); ref.current = { s, lost };
  useEffect(() => {
    document.title = "شاشة المقدّم";
    const f = (e: KeyboardEvent) => {
      const { s, lost } = ref.current; if (!s || lost || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.code, d = s.phase === "duel" ? s.duel : null, main = k === "Space" || k === "Enter" || k === "NumpadEnter", go = (c: Cmd) => { e.preventDefault(); cmd(c); };
      if (d && d.state !== "ready") {
        if (k === "Space") go(d.state === "paused" ? { do: "pause" } : { do: "right", pos: d.pos });
        else if (k === "KeyP") go({ do: "pass", pos: d.pos }); else if (k === "Escape") go({ do: "pause" }); else if (k === "KeyZ") go({ do: "undo" });
        return;
      }
      if (!main || (e.target as HTMLElement).closest?.("button")) return;
      if (d) go({ do: "begin" }); else if (s.phase === "result") go({ do: "next" }); else if (s.phase === "floor" && !s.cat && !s.cur && !s.rolling) go({ do: "draw" });
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, []);
  if (!s || lost) return <main className="host wait"><h1>{s ? "انقطع الاتصال باللعبة" : "وين اللعبة؟"}</h1><p>{opener_ ? "خلّي نافذة اللعبة مفتوحة." : "افتح هالنافذة من زر «شاشة المقدّم» بصفحة اللعبة."}</p></main>;
  const B = ({ c, t, k = "", off = false }: { c: Cmd; t: string; k?: string; off?: boolean }) => <button type="button" className={"b " + k} disabled={off} onClick={() => cmd(c)}>{t}</button>;
  const d = s.duel;
  return <main className="host">
    {s.score && s.phase !== "portal" ? <div className="hscore">{s.score.map((t, i) => <div key={i} className={"t" + i}><span>{t.name}</span><b>{t.n}</b></div>)}</div> : null}
    {s.phase === "portal" ? <section className="mid"><h1>جاهزين؟</h1>{s.going ? <B c={{ do: "resume" }} t="رجوع للعبة" k="main" /> : <><p>{s.why}</p><B c={{ do: "start" }} t="بداية اللعبة" k="main" off={!!s.why} /></>}</section>
      : s.phase === "floor" ? <Picks s={s} cmd={cmd} />
      : s.phase === "duel" && d ? <Duel d={d} cat={s.cat} at={at.current} cmd={cmd} />
      : s.result ? <section className="mid"><p>{s.result.sub}</p><h1>{s.result.title}</h1>
        {s.phase === "over" ? s.left ? <B c={{ do: "playon" }} t={`نكمّل باقي الفئات (${s.left})`} k="main" /> : <B c={{ do: "again" }} t="لعبة جديدة" k="main" off={!!s.why} />
          : <><B c={{ do: "next" }} t={s.result.end ? "النتيجة" : s.score ? "الجولة الجاية" : "تحدّي جديد"} k="main" />{!s.score && !s.result.end ? <B c={{ do: "random" }} t="لاعب عشوائي" /> : null}</>}</section> : null}
  </main>;
}

function Picks({ s, cmd }: { s: HostState; cmd: (c: Cmd) => void }) {
  const row = (t: number) => <div className={"hpicks t" + t} key={t}>{s.picks.filter(p => p.team === t).map(p => <button key={p.id} type="button" className="who" aria-pressed={p.on} disabled={p.done || s.rolling || (!!s.score && !s.cat)} onClick={() => cmd({ do: "send", id: p.id })}>{p.name}</button>)}</div>;
  const open = s.cat || s.cur;
  return <><section className="mid"><p>{s.nth}</p><h1>{s.rolling ? "…" : open || (s.score ? "سحب فئة" : "مين بيبدأ؟")}</h1>
    {!open && !s.rolling ? <button type="button" className="b main" onClick={() => cmd({ do: "draw" })}>سحب</button> : s.swap && !s.rolling ? <button type="button" className="b quiet" onClick={() => cmd({ do: "draw" })}>فئة غيرها</button> : null}
    {open ? <p>{s.score ? "مين بيبارز من كل فريق؟" : "مين الخصم؟"}</p> : null}</section>
    {s.score ? <div className="hsides">{row(0)}{row(1)}</div> : row(0)}</>;
}

function Duel({ d, cat, at, cmd }: { d: NonNullable<HostState["duel"]>; cat: string; at: number; cmd: (c: Cmd) => void }) {
  const gone = Date.now() - at, live = d.state === "play";
  const clock = (i: 0 | 1) => { const ms = Math.max(0, d.clocks[i] - (live && d.turn === i ? gone : 0)); return <div key={i} className={"hclock" + (d.turn === i && d.state !== "ready" ? " on" : "") + (ms < 10000 ? " low" : "")}><span>{d.names[i]}{d.teams ? <small>{d.teams[i]}</small> : null}</span><b dir="ltr">{secs(ms)}</b></div>; };
  if (d.state === "ready") return <><section className="mid"><p>{cat}</p><h1>{d.names[0]} ضد {d.names[1]}</h1><p>البداية مع {d.names[0]}</p><button type="button" className="b main" onClick={() => cmd({ do: "begin" })}>يلا</button><button type="button" className="b quiet" onClick={() => cmd({ do: "cancel" })}>رجوع</button></section></>;
  return <><div className="hclocks">{clock(0)}{clock(1)}</div>
    <section className={"hq" + (d.state === "show" ? d.ok ? " ok" : " no" : "")}><p>{cat} · {d.level} · {d.pos + 1} من {Math.max(d.total, d.pos + 1)}</p>
      {d.kind === "image" ? d.thumb ? <img src={d.thumb} alt="" /> : <p>صورة</p> : d.kind === "sound" ? <button type="button" className="b" onClick={() => cmd({ do: "replay" })}>الصوت من الأول</button> : <p className="q">{d.text}</p>}
      <h1>{d.answer}</h1><p>{d.state === "count" ? `بتبلش بعد ${Math.max(1, Math.ceil((d.left - gone) / 1000))}` : d.state === "paused" ? "وقفة" : d.state === "show" ? d.ok ? "صح" : "تمرير −3" : ""}</p></section>
    <div className="hsmall"><button type="button" className="b" disabled={d.state === "count"} onClick={() => cmd({ do: "pause" })}>{d.state === "paused" ? "متابعة" : "وقفة"}</button><button type="button" className="b" disabled={!d.undo} onClick={() => cmd({ do: "undo" })}>تراجع</button></div>
    <div className="hbig"><button type="button" className="b main" disabled={!live} onClick={() => cmd({ do: "right", pos: d.pos })}>صح</button><button type="button" className="b pass" disabled={!live} onClick={() => cmd({ do: "pass", pos: d.pos })}>تمرير <span dir="ltr">−3</span></button></div></>;
}
