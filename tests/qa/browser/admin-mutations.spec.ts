import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { test, expect, type Page } from "@playwright/test";
async function admin(page: Page) {
  expect(
    (
      await page.request.post("/api/auth/sign-in/email", {
        headers: { Origin: "http://127.0.0.1:3100" },
        data: {
          email: process.env.QA_ADMIN_EMAIL,
          password: process.env.QA_ADMIN_PASSWORD,
        },
      })
    ).ok(),
  ).toBe(true);
}
function db() {
  if (
    process.env.QA_DATABASE_URL !==
    "postgresql://qa@127.0.0.1:55439/qa_temantumbuh"
  )
    throw new Error("Local QA cluster required");
  return new Client({ connectionString: process.env.QA_DATABASE_URL });
}
test("QA-BB-029 CMS create edit cancel delete persists through real server actions", async ({
  page,
}) => {
  const client = db();
  await client.connect();
  const category = `QAUI-${randomUUID().slice(0, 8)}`;
  try {
    await admin(page);
    await page.goto("/admin/quiz", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^Tambah( Soal)?$/ }).click();
    await page.getByPlaceholder(/misal: Sosial/).fill(category);
    await page.locator("form select").selectOption("REMAJA");
    await page.getByPlaceholder(/Tulis skenario/).fill("QA synthetic scenario");
    await page.getByPlaceholder(/Opsi A/).fill("Ask for help");
    await page.getByPlaceholder(/Opsi B/).fill("Wait");
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect
      .poll(async () =>
        Number(
          (
            await client.query(
              "SELECT COUNT(*) n FROM quiz_question WHERE category=$1",
              [category],
            )
          ).rows[0].n,
        ),
      )
      .toBe(1);
    await page
      .locator('input[placeholder^="Cari skenario"]:visible')
      .fill(category);
    await page.getByTitle("Edit", { exact: true }).first().click();
    await page.getByPlaceholder(/Tulis skenario/).fill("QA revised scenario");
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await client.query(
              "SELECT scenario FROM quiz_question WHERE category=$1",
              [category],
            )
          ).rows[0].scenario,
      )
      .toBe("QA revised scenario");
    await page.getByTitle("Hapus", { exact: true }).first().click();
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    expect(
      Number(
        (
          await client.query(
            "SELECT COUNT(*) n FROM quiz_question WHERE category=$1",
            [category],
          )
        ).rows[0].n,
      ),
    ).toBe(1);
    await page.getByTitle("Hapus", { exact: true }).first().click();
    await page
      .getByRole("button", { name: "Hapus", exact: true })
      .last()
      .click();
    await expect
      .poll(async () =>
        Number(
          (
            await client.query(
              "SELECT COUNT(*) n FROM quiz_question WHERE category=$1",
              [category],
            )
          ).rows[0].n,
        ),
      )
      .toBe(0);
  } finally {
    await client.query("DELETE FROM quiz_question WHERE category=$1", [
      category,
    ]);
    await client.end();
  }
});
test("QA-BB-028 admin edits toggles premium and deletes only a dummy user", async ({
  page,
}) => {
  const client = db();
  await client.connect();
  const id = `qa-ui-${randomUUID()}`,
    email = id + "@example.invalid";
  await client.query(
    'INSERT INTO "user" (id,name,email,"updatedAt") VALUES ($1,$2,$3,NOW())',
    [id, "QA UI User", email],
  );
  try {
    await admin(page);
    await page.goto(`/admin/users?search=${encodeURIComponent(email)}`, {
      waitUntil: "domcontentloaded",
    });
    const menu = () => page.getByTitle("Aksi", { exact: true }).first();
    await menu().click();
    await page.getByText("Edit User", { exact: true }).last().click();
    await page.getByPlaceholder(/misal: Andi/).fill("QA UI Revised");
    await page
      .getByRole("button", { name: "Simpan Perubahan", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await client.query('SELECT name FROM "user" WHERE id=$1', [id]))
            .rows[0].name,
      )
      .toBe("QA UI Revised");
    await menu().click();
    await page.getByText("Jadikan Premium", { exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await client.query('SELECT "isPremium" FROM "user" WHERE id=$1', [
              id,
            ])
          ).rows[0].isPremium,
      )
      .toBe(true);
    await menu().click();
    await page.getByText("Jadikan Basic", { exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await client.query('SELECT "isPremium" FROM "user" WHERE id=$1', [
              id,
            ])
          ).rows[0].isPremium,
      )
      .toBe(false);
    await menu().click();
    await page.getByText("Nonaktifkan", { exact: true }).click();
    await expect
      .poll(
        async () =>
          (await client.query('SELECT status FROM "user" WHERE id=$1', [id]))
            .rows[0].status,
      )
      .toBe("Nonaktif");
    await menu().click();
    await page.getByText("Hapus User", { exact: true }).last().click();
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    expect(
      (await client.query('SELECT id FROM "user" WHERE id=$1', [id])).rowCount,
    ).toBe(1);
    await menu().click();
    await page.getByText("Hapus User", { exact: true }).last().click();
    await page
      .getByRole("button", { name: /Hapus User/, exact: true })
      .last()
      .click();
    await expect
      .poll(
        async () =>
          (await client.query('SELECT id FROM "user" WHERE id=$1', [id]))
            .rowCount,
      )
      .toBe(0);
  } finally {
    await client.query('DELETE FROM "user" WHERE id=$1', [id]);
    await client.end();
  }
});
