import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Gegen den laufenden Dev-Modus und mit dem installierten Chrome, siehe FORK.md.
export default defineConfig({
  ...base,
  reporter: "list",
  use: { ...base.use, baseURL: "http://localhost:3000", locale: "en-US", channel: "chrome" },
  projects: [{ name: "chrome" }],
});
