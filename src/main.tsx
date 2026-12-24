import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { installZoomPrevention } from "./preventZoom";
import { resetLegacyStorageIfNeeded } from "./storageEpochReset";
import "./styles/index.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("找不到應用程式根節點 #root");
}

installZoomPrevention();

// Loaded separately so the large font stylesheet never blocks the first paint.
// If it fails, the system fonts stay in use.
void import("./fonts").catch(() => undefined);

async function bootstrap() {
  try {
    await resetLegacyStorageIfNeeded();
  } catch {
    // Never block app startup if legacy storage cleanup fails unexpectedly.
  }

  createRoot(root!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
