import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
const Dashboard =
  import.meta.env.MODE === "pages" ? lazy(() => import("./demo/Demo")) : App;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<p className="empty">Opening ZoneSight…</p>}>
      <Dashboard />
    </Suspense>
  </StrictMode>,
);
