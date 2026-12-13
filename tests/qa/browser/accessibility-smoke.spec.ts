import { test, expect } from "@playwright/test";
test("QA-BB-033 login keyboard labels and mobile overflow", async ({
  page,
}) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const email = page.getByRole("textbox", { name: "Email", exact: true }),
    password = page.getByLabel("Password", { exact: true });
  await expect(email).toBeVisible({ timeout: 30000 });
  await expect(password).toBeVisible();
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAttribute("aria-describedby", /error/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("login-keyboard-validation.png"),
    fullPage: true,
  });
});
