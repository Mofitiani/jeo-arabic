// دفتر الحروف: pieces shared by the host screen and the phones
export const Letter = ({ l }: { l: string }) => <span className="let" aria-label={"الحرف " + l}>{l}</span>;
export const Clock = ({ ms, secs }: { ms: number; secs: number }) => <div className="time"><span role="timer">{ms > 0 ? Math.ceil(ms / 1000) : "خلص!"}</span><i><b style={{ width: ms / secs / 10 + "%" }}></b></i></div>;
export const Board = ({ list }: { list: any[] }) => <ol className="board">{list.map((p, i) => <li key={p.pid}><span>{i + 1}</span><span>{p.name}</span><span className="g" dir="ltr">{p.gain != null ? "+" + p.gain : ""}</span><span className="t">{p.score}</span></li>)}</ol>;
export const winners = (list: any[]) => { const m = Math.max(0, ...list.map(p => p.score)); return list.filter(p => p.score === m).map(p => p.name).join(" و"); };
