import { useEffect } from "react";
import { IS_PLAYER } from "../../shared/util";
import HostView from "./HostView";
import PlayerView from "./PlayerView";
import "@fontsource/marhey/arabic-400.css";
import "@fontsource/marhey/latin-400.css";
import "@fontsource/marhey/arabic-700.css";
import "@fontsource/marhey/latin-700.css";
import "@fontsource/lalezar/arabic-400.css";
import "@fontsource/rakkas/arabic-400.css";
import "@fontsource/reem-kufi/arabic-700.css";
import "@fontsource/lemonada/arabic-700.css";
import "./harf.css";

// One page for both: the host screen (/harf) or a phone (/harf?join). There is one game, so no room code.
export default function Harf() {
  useEffect(() => { document.title = "دفتر الحروف"; }, []);
  return IS_PLAYER ? <PlayerView /> : <HostView />;
}
