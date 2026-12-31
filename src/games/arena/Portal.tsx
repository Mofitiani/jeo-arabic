// The floor, the portal: players, categories, and each category's items (text, picture or sound, with its answer)
import { useEffect, useRef, useState } from "react";
import { GOALS, setGoal, S, G, setupChanged, addPlayer, removePlayer, addCat, removeCat, addText, addFiles, removeItem, setLevel, LEVELS, Level, exportFile, importFile, startGame, backToGame, blocker, catOf, usable, Cat, Item } from "./game";
import { useMedia } from "./Media";
import { PHONE, phone, hostURL, openWindow, openPhone, closePhone } from "./remote";
import { ui } from "./game";
import { QR } from "../../shared/QR";

// A category shorter than this may run out inside one duel
const low = () => S.mode === "teams" ? Math.round(S.secs / 2) : 12;

export default function Portal() {
  const [sel, setSel] = useState<string | null>(S.cats[0] ? S.cats[0].id : null);
  const cat = (sel && catOf(sel)) || S.cats[0], why = blocker();
  const big = Math.max(...([0, 1] as const).map(t => S.players.filter(p => p.team === t).length)), full = S.cats.filter(c => usable(c).length).length;
  return <main className="portal">
    <header className="ptop">
      <h1 dir="ltr">The floor</h1>
      <Offline />
      <nav><HostScreen /><Settings />{import.meta.env.MODE === "file" ? null : <a className="b quiet" href="/">القائمة</a>}</nav>
    </header>
    <div className="cols">
      <section className="panel" aria-label="اللاعبين"><h2>اللاعبين <i>{S.players.length}</i></h2>
        {S.mode === "teams" ? <div className="tnames">{([0, 1] as const).map(i => <input key={i} className={"t" + i} aria-label={"اسم الفريق " + (i + 1)} maxLength={24} value={S.teams[i]} onChange={e => { S.teams[i] = e.target.value; setupChanged(); }} />)}</div> : null}
        <AddOne label="اسم اللاعب" onAdd={addPlayer} />
        <ul className="list">{S.players.map(p => <li key={p.id}>
          <input aria-label="اسم اللاعب" value={p.name} maxLength={24} onChange={e => { p.name = e.target.value; setupChanged(); }} />
          {S.mode === "teams" ? <select className={"t" + p.team} aria-label={"فريق " + p.name} value={p.team} onChange={e => { p.team = e.target.value === "1" ? 1 : 0; setupChanged(); }}>{S.teams.map((t, i) => <option key={i} value={i}>{t || "الفريق " + (i + 1)}</option>)}</select>
          : <select aria-label={"فئة " + p.name} value={p.cat} onChange={e => { p.cat = e.target.value; setupChanged(); }}>
            <option value="">اختيار فئة</option>{S.cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          <button type="button" className="x" aria-label={"حذف " + p.name} onClick={() => removePlayer(p.id)}>✕</button></li>)}</ul>
        {!S.players.length ? <p className="hint">{S.mode === "teams" ? "كل جولة بتنسحب فئة عشوائية، وكل فريق بيختار مين يبارز." : "كل لاعب بياخد مربّع على الساحة وفئة وحدة."}</p> : null}
      </section>
      <section className="panel" aria-label="الفئات"><h2>الفئات <i>{S.cats.length}</i></h2>
        <AddOne label="اسم الفئة" onAdd={n => setSel(addCat(n))} />
        <ul className="list cats">{S.cats.map(c => <li key={c.id}><button type="button" className="pick" aria-pressed={cat === c} onClick={() => setSel(c.id)}><span>{c.name}</span><i>{usable(c).length}</i></button></li>)}</ul>
      </section>
      <section className="panel wide" aria-label="محتوى الفئة">{cat ? <CatEditor key={cat.id} c={cat} /> : <p className="hint">ابدأ بإضافة فئة، وبعدها بتقدر تحط فيها نصوص وصور وأصوات.</p>}</section>
    </div>
    <footer className="pfoot">
      <span className="hint">{why || (S.mode === "teams" && !S.goal && full < big ? `الفئات ${full} وأكبر فريق فيه ${big}: مش الكل رح يلعب` : "")}</span>
      {G ? <button type="button" className="b" onClick={backToGame}>رجوع للعبة الحالية</button> : null}
      <button type="button" className="b main" disabled={!!why} onClick={() => { if (!G || G.phase === "over" || confirm("في لعبة ماشية. نبدأ لعبة جديدة بدالها؟")) startGame(); }}>بداية اللعبة</button>
    </footer>
  </main>;
}

// Everything that isn't players or categories, closed until asked for
// A menu that opens under its button and closes on Escape or a click elsewhere
function useMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = ref.current; if (d && d.open && (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node))) d.open = false; };
    document.addEventListener("pointerdown", shut); document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("pointerdown", shut); document.removeEventListener("keydown", shut); };
  }, []);
  return ref;
}
function HostScreen() {
  const ref = useMenu(), copy = () => navigator.clipboard?.writeText(hostURL()).then(() => setDone(true)).catch(() => {}), [done, setDone] = useState(false);
  return <details className="set" ref={ref}><summary className="b quiet">شاشة المقدّم{ui.host ? " ✓" : ""}</summary><div>
      <p className="hint">الأجوبة وأزرار التحكم بتكون عند المقدّم بس. اللاعبين بيشوفوا هالشاشة.</p>
      <button type="button" className="b" onClick={openWindow}>نافذة تانية على هالكمبيوتر</button>
      {!PHONE ? null : !phone.key ? <button type="button" className="b" onClick={openPhone}>تلفون أو جهاز تاني</button>
        : <><div className="qr"><QR text={hostURL()} size={440} /></div><p className="hint">{ui.host ? "متصل ✓" : phone.ok ? "امسح الرمز من تلفون المقدّم بس، لأنه بيبيّن الأجوبة." : "عم نتصل… هالطريقة بدها إنترنت."}</p>
          <div className="files"><button type="button" className="b quiet" onClick={copy}>{done ? "انتسخ ✓" : "نسخ الرابط"}</button><button type="button" className="b quiet" onClick={closePhone}>إيقاف</button></div></>}
    </div></details>;
}
function Settings() {
  const ref = useMenu();
  return <details className="set" ref={ref}><summary className="b quiet">إعدادات</summary><div>
      <div className="secs" role="group" aria-label="طريقة اللعب"><span>طريقة اللعب</span>{([["solo", "فردي"], ["teams", "فريقين"]] as const).map(([m, t]) => <button key={m} type="button" className="b" aria-pressed={S.mode === m} onClick={() => { S.mode = m; setupChanged(); }}>{t}</button>)}</div>
      <div className="secs" role="group" aria-label="وقت كل لاعب"><span>وقت كل لاعب</span>{[30, 45, 60].map(n => <button key={n} type="button" className="b" aria-pressed={S.secs === n} onClick={() => { S.secs = n; setupChanged(); }}>{n} ث</button>)}</div>
      {S.mode === "teams" ? <div className="secs" role="group" aria-label="نهاية اللعبة"><span>نهاية اللعبة</span>{GOALS.map(n => <button key={n} type="button" className="b" aria-pressed={S.goal === n} onClick={() => setGoal(n)}>{n ? `${n} نقاط` : "كل الفئات"}</button>)}</div> : null}
      <div className="files"><Files /></div></div></details>;
}

// Says when the page itself is stored on this device
function Offline() {
  const [on, setOn] = useState(false);
  useEffect(() => { if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.ready.then(() => setOn(true)); }, []);
  return on ? <span className="off">✓ جاهزة بدون إنترنت</span> : null;
}

function AddOne({ label, onAdd }: { label: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  return <form className="add" onSubmit={e => { e.preventDefault(); const t = v.trim(); if (t) { onAdd(t); setV(""); } }}>
    <input aria-label={label} placeholder={label} maxLength={40} value={v} onChange={e => setV(e.target.value)} /><button type="submit" className="b">إضافة</button></form>;
}

function Files() {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(""), [msg, setMsg] = useState("");
  const load = async (f?: File) => {
    if (!f || ((S.players.length || S.cats.length) && !confirm("الملف رح يحل محل اللاعبين والفئات الموجودين هلّأ. نكمّل؟"))) return;
    setBusy("in"); setMsg(""); try { await importFile(f); } catch (e) { setMsg("ما قدرنا نفتح هالملف. لازم يكون ملف منزّل من ⁨The floor⁩."); } setBusy("");
  };
  const save = async () => { setBusy("out"); setMsg(""); try { await exportFile(); } catch (e) { setMsg("ما قدرنا نجهّز الملف."); } setBusy(""); };
  return <>{msg ? <span className="bad" role="alert">{msg}</span> : null}
    <input ref={ref} type="file" accept=".json,application/json" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = ""; }} />
    <button type="button" className="b quiet" disabled={!!busy} onClick={() => ref.current?.click()}>{busy === "in" ? "لحظة…" : "فتح ملف"}</button>
    <button type="button" className="b quiet" disabled={!!busy || !(S.cats.length || S.players.length)} onClick={save}>{busy === "out" ? "لحظة…" : "تنزيل نسخة"}</button></>;
}

let lastLevel: Level = 1;   // new items keep the level chosen last
function Levels({ at, label, set }: { at: Level; label: string; set: (n: Level) => void }) {
  return <div className="lv" role="group" aria-label={label}>{LEVELS.map((l, k) => <button key={l} type="button" className={"l" + (k + 1)} aria-pressed={at === k + 1} onClick={() => set((k + 1) as Level)}>{l}</button>)}</div>;
}
function CatEditor({ c }: { c: Cat }) {
  const ref = useRef<HTMLInputElement>(null), q = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(""), [ans, setAns] = useState(""), [over, setOver] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState<string[]>([]), [lv, setLv] = useState<Level>(lastLevel);
  const files = async (l: FileList | null) => { const a = [...(l || [])]; if (!a.length) return; setBusy(true); setBad(await addFiles(c, a, lv)); setBusy(false); };
  const n = usable(c).length;
  return <div className={"editor" + (over ? " over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); files(e.dataTransfer.files); }}>
    <div className="ehead"><input className="cname" aria-label="اسم الفئة" value={c.name} maxLength={40} onChange={e => { c.name = e.target.value; setupChanged(); }} />
      <button type="button" className="b quiet" onClick={() => { if (!c.items.length || confirm(`حذف فئة «${c.name}» مع ${c.items.length} عنصر؟`)) removeCat(c.id); }}>حذف الفئة</button></div>
    <div className="drop"><span>مستوى الأسئلة الجديدة</span><Levels at={lv} label="مستوى الأسئلة الجديدة" set={n => { lastLevel = n; setLv(n); }} /></div>
    <div className="drop"><input ref={ref} type="file" accept="image/*,audio/*" multiple hidden onChange={e => { const l = e.target.files; files(l).then(() => { if (ref.current) ref.current.value = ""; }); }} />
      <button type="button" className="b" disabled={busy} onClick={() => ref.current?.click()}>{busy ? "عم نضيف…" : "إضافة صور أو أصوات"}</button><span className="hint">أو اسحب الملفات لهون. اسم الملف بيصير الجواب.</span></div>
    <form className="add two" onSubmit={e => { e.preventDefault(); if (!text.trim() || !ans.trim()) return; addText(c, text.trim(), ans.trim(), lv); setText(""); setAns(""); q.current?.focus(); }}>
      <input ref={q} aria-label="النص" placeholder="نص أو سؤال" value={text} onChange={e => setText(e.target.value)} /><input aria-label="الجواب" placeholder="الجواب" value={ans} onChange={e => setAns(e.target.value)} /><button type="submit" className="b">إضافة</button></form>
    {bad.length ? <p className="bad" role="alert">ما زبطت هالملفات: {bad.join("، ")}. جرّب JPG أو PNG للصور، وMP3 للأصوات.</p> : null}
    {n && n < low() ? <p className="hint">في {n} بس. {S.mode === "teams" ? `الأفضل ${low()} أو أكتر: إذا خلصوا قبل الوقت، كل فريق بياخد نقطة.` : `مع أقل من ${low()} ممكن تتكرّر بنفس الجولة.`}</p> : null}
    {c.items.length ? <p className="hint">{LEVELS.map((l, k) => `${l} ${c.items.filter(i => i.level === k + 1).length}`).join(" · ")}. بتطلع بهالترتيب، وعشوائي جوّا كل مستوى.</p> : null}
    <ul className="items">{c.items.map(i => <Row key={i.id} c={c} i={i} />)}</ul>
  </div>;
}
function Row({ c, i }: { c: Cat; i: Item }) {
  const url = useMedia(i.media);
  return <li className={i.answer.trim() ? "" : "need"}>
    <div className="prev">{i.kind === "text" ? <input aria-label="النص" value={i.text} onChange={e => { i.text = e.target.value; setupChanged(); }} />
      : url === null ? <span className="bad">الملف ناقص</span> : !url ? null : i.kind === "image" ? <img src={url} alt="" loading="lazy" /> : <audio src={url} controls preload="none" />}</div>
    <input aria-label="الجواب" placeholder="الجواب" value={i.answer} onChange={e => { i.answer = e.target.value; setupChanged(); }} />
    <Levels at={i.level || 2} label={"مستوى " + i.answer} set={n => setLevel(i, n)} />
    <button type="button" className="x" aria-label={"حذف " + i.answer} onClick={() => removeItem(c, i.id)}>✕</button></li>;
}
