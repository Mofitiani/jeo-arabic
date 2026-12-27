import { createRoot } from "react-dom/client";
// The Alexandria font ships with the site, so pages look right with no internet
import "@fontsource/alexandria/500.css";
import "@fontsource/alexandria/700.css";
import "@fontsource/alexandria/900.css";
import { App } from "./App";

createRoot(document.getElementById("app")!).render(<App />);
