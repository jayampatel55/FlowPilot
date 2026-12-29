import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
export default defineConfig({
  use: {
    baseURL: "http://127.0.0.1:8777",
    channel: process.env.BROWSER_CHANNEL,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "python -m uvicorn app:app --port 8777",
    url: "http://127.0.0.1:8777/api/tickets",
    env: {
      FLOWPILOT_DB: join(tmpdir(), randomUUID() + ".db"),
      FLOWPILOT_MODEL: "",
    },
  },
});
