import { useEffect, useState } from "react";
import { mediaURL } from "./game";

// The local URL of a stored file ("" while it loads, null if it's missing)
export function useMedia(id?: string) {
  const [u, setU] = useState<{ id?: string; url: string | null }>({ url: "" });
  useEffect(() => { let on = true; if (id) mediaURL(id).then(url => on && setU({ id, url: url || null }), () => on && setU({ id, url: null })); return () => { on = false; }; }, [id]);
  return u.id === id ? u.url : "";
}
