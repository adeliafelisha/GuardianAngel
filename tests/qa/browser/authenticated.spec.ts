import { expect, test } from "@playwright/test";

// No page.route() or service intercepts: credentials must belong to seeded QA accounts.
for (const role of ["USER", "ADMIN"] as const) {
  test(`${role} real session, authorization and logout`, async ({ page }) => {
    const email = process.env[`QA_${role}_EMAIL`],
      password = process.env[`QA_${role}_PASSWORD`];
    if (!email || !password)
      throw new Error(
        `Seed ${role} and supply QA_${role}_EMAIL / QA_${role}_PASSWORD`,
      );
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    const signedIn = page.waitForResponse(
      (r) =>
        r.url().includes("/api/auth/sign-in/email") &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    expect((await signedIn).ok()).toBe(true);
    await expect(page).toHaveURL(role === "ADMIN" ? /\/admin$/ : /\/home$/, {
      timeout: 60000,
    });
    const session = await page.request.get("/api/auth/get-session");
    expect(session.ok()).toBe(true);
    const identity = await session.json();
    expect(identity.user.email.toLowerCase()).toBe(email.toLowerCase());
    const overview = await page.request.get("/api/admin/overview");
    expect(overview.status()).toBe(role === "ADMIN" ? 200 : 403);
    if (role === "USER") {
      for (const path of [
        "/api/mood?timezone=Asia/Jakarta",
        "/api/diary/count",
        "/api/diary/brave-choice/status?timezone=Asia/Jakarta",
        "/api/profile/security-state",
      ]) {
        expect((await page.request.get(path)).ok(), path).toBe(true);
      }
      await page.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/login/);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    } else {
      for (const path of [
        "/admin",
        "/admin/users",
        "/admin/quiz",
        "/admin/safety",
      ]) {
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expect(page).toHaveURL(
          new RegExp(path.replaceAll("/", "\\/") + "$"),
        );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          path,
        ).toBe(true);
      }
    }
    const origin = new URL(page.url()).origin;
    expect(
      (
        await page.request.post("/api/auth/sign-out", {
          headers: { Origin: origin },
          data: {},
        })
      ).ok(),
    ).toBe(true);
    await page.goto(role === "ADMIN" ? "/admin" : "/home", {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(/\/login/);
    expect((await page.request.get("/api/admin/overview")).status()).toBe(401);
  });
}
test("guest cannot call protected API contracts", async ({ request }) => {
  for (const path of [
    "/api/mood",
    "/api/diary/count",
    "/api/admin/users",
    "/api/admin/quiz",
    "/api/admin/safety-alerts",
    "/api/insight",
    "/api/subscription/status",
  ]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});
