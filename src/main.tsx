import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { BackendProvider } from "./modules/backend/BackendContext";
import { tauriBackend } from "./modules/backend/tauriBackend";
import "./modules/themes/themes.css";
import "./app.css";
import "./modules/markdown/markdown.css";
import "./modules/print/print.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BackendProvider backend={tauriBackend}>
      <App />
    </BackendProvider>
  </StrictMode>,
);
