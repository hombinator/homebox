import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const EMAIL = "demo@example.com";
const PASSWORD = process.env.E2E_PASSWORD || "demodemo";

/**
 * Logs in through the API and returns the headers for further API calls. The
 * login form leaves no session on WebKit over plain HTTP: it rejects cookies
 * with Domain=localhost (https://bugs.webkit.org/show_bug.cgi?id=160368).
 */
export async function login(page: Page): Promise<{ Authorization: string }> {
  const response = await page.request.post("/api/v1/users/login", {
    data: { username: EMAIL, password: PASSWORD, stayLoggedIn: false },
  });
  expect(response.ok()).toBe(true);
  const { token, attachmentToken } = (await response.json()) as { token: string; attachmentToken: string };
  const bare = token.replace(/^Bearer /, "");

  const url = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
  const cookie = (name: string, value: string, httpOnly: boolean) => ({
    name,
    value,
    url,
    httpOnly,
    sameSite: "Lax" as const,
  });
  await page
    .context()
    .addCookies([
      cookie("hb.auth.token", bare, true),
      cookie("hb.auth.remember", "false", true),
      cookie("hb.auth.session", "true", false),
      cookie("hb.auth.attachment_token", attachmentToken, false),
    ]);
  await page.goto("/home");
  await expect(page).toHaveURL("/home");
  // WebKit renders the layout again while the page loads, which detaches its buttons.
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();

  return { Authorization: `Bearer ${bare}` };
}
