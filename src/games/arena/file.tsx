// Entry for the single-file version of The floor (see saha.html)
import { createRoot } from "react-dom/client";
import "@fontsource/alexandria/arabic-500.css";
import "@fontsource/alexandria/arabic-700.css";
import "@fontsource/alexandria/arabic-900.css";
import "@fontsource/alexandria/latin-500.css";
import "@fontsource/alexandria/latin-700.css";
import "@fontsource/alexandria/latin-900.css";
import Arena from "./Arena";

createRoot(document.getElementById("app")!).render(<Arena />);
