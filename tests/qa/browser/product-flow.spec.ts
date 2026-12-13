import { randomUUID, createHash } from "node:crypto";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { Client } from "pg";
const base = "http://127.0.0.1:3100",
  password = "QaFixture!2026";
function decoded(raw: string) {
  return raw
    .replace(/=\r?\n/g, "")
    .replace(/=([A-F\d]{2})/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replaceAll("&amp;", "&");
}
async function mailLink(
  request: APIRequestContext,
  email: string,
  kind: "verify" | "reset",
) {
  let link = "";
  await expect
    .poll(
      async () => {
        const r = await request.get("http://127.0.0.1:3181/inbox");
        const inbox = (await r.json()) as Array<{ raw: string }>;
        for (const mail of [...inbox].reverse())
          if (mail.raw.includes(email)) {
            const pattern =
              kind === "verify"
                ? /http:\/\/127\.0\.0\.1:3100\/api\/auth\/verify-email[^\s<>\"]+/
                : /http:\/\/127\.0\.0\.1:3100\/reset-password\?token=[^\s<>\"]+/;
            const hit = decoded(mail.raw).match(pattern);
            if (hit) {
              link = hit[0];
              break;
            }
          }
        return Boolean(link);
      },
      { timeout: 20000 },
    )
    .toBe(true);
  return link;
}
async function account(request: APIRequestContext) {
  const email = `qa-flow-${randomUUID()}@example.invalid`;
  const signup = await request.post("/api/auth/sign-up/email", {
    headers: { Origin: base },
    data: { name: "QA flow", email, password },
  });
  expect(signup.ok(), await signup.text()).toBe(true);
  const payload = await signup.json();
  const link = await mailLink(request, email, "verify");
  const verification = await request.get(link, { maxRedirects: 0 });
  expect([200, 302, 303]).toContain(verification.status());
  expect(
    (
      await request.post("/api/auth/sign-in/email", {
        headers: { Origin: base },
        data: { email, password },
      })
    ).ok(),
  ).toBe(true);
  return { email, id: payload.user.id as string };
}
function db() {
  if (
    process.env.QA_DATABASE_URL !==
    "postgresql://qa@127.0.0.1:55439/qa_temantumbuh"
  )
    throw new Error("QA_DATABASE_URL must identify disposable cluster");
  return new Client({ connectionString: process.env.QA_DATABASE_URL });
}
test("QA-BB auth email verification, profile, password reset and token reuse", async ({
  request,
}) => {
  const user = await account(request);
  expect(
    (
      await request.post("/api/auth/update-user", {
        headers: { Origin: base },
        data: {
          name: "QA revised",
          birthYear: 2005,
          gender: "Perempuan",
          profileFilled: true,
        },
      })
    ).ok(),
  ).toBe(true);
  expect((await request.get("/api/auth/get-session")).ok()).toBe(true);
  const reset = await request.post("/api/auth/request-password-reset", {
    headers: { Origin: base },
    data: { email: user.email, redirectTo: base + "/reset-password" },
  });
  expect(reset.ok(), await reset.text()).toBe(true);
  const url = await mailLink(request, user.email, "reset"),
    token = new URL(url).searchParams.get("token");
  const updated = await request.post("/api/auth/reset-password", {
    headers: { Origin: base },
    data: { token, newPassword: password + "New" },
  });
  expect(updated.ok(), await updated.text()).toBe(true);
  expect(
    (
      await request.post("/api/auth/reset-password", {
        headers: { Origin: base },
        data: { token, newPassword: password + "Other" },
      })
    ).ok(),
  ).toBe(false);
  expect(
    (
      await request.post("/api/auth/sign-in/email", {
        headers: { Origin: base },
        data: { email: user.email, password },
      })
    ).ok(),
  ).toBe(false);
  expect(
    (
      await request.post("/api/auth/sign-in/email", {
        headers: { Origin: base },
        data: { email: user.email, password: password + "New" },
      })
    ).ok(),
  ).toBe(true);
});
test("QA-BB baseline, mood, diary stream, ownership, signed payment and insight", async ({
  request,
  playwright,
}) => {
  const user = await account(request);
  const other = await playwright.request.newContext({ baseURL: base });
  await account(other);
  const client = db();
  await client.connect();
  try {
    await client.query(
      'UPDATE "user" SET "birthYear"=2010,"profileFilled"=true WHERE id=$1',
      [user.id],
    );
    const baseline = await request.post("/api/baseline", {
      data: {
        answers: [
          "Disagree",
          "Disagree",
          "Disagree",
          "Disagree",
          "Yes",
          "Yes",
          "Yes",
          "Yes",
        ],
      },
    });
    expect(baseline.ok(), await baseline.text()).toBe(true);
    expect(
      (
        await request.post("/api/baseline", { data: { answers: ["invalid"] } })
      ).status(),
    ).toBe(400);
    const mood = await request.post("/api/mood", {
      data: {
        moodScore: 3,
        note: "QA belajar hari ini",
        timezone: "Asia/Jakarta",
      },
    });
    expect(mood.ok(), await mood.text()).toBe(true);
    expect(
      (
        await request.post("/api/mood", {
          data: { moodScore: 6, timezone: "Asia/Jakarta" },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.post("/api/mood", {
          data: {
            moodScore: 3,
            note: Array(101).fill("word").join(" "),
            timezone: "Asia/Jakarta",
          },
        })
      ).status(),
    ).toBe(400);
    const stream = await request.post("/api/diary/chat/stream", {
      data: {
        entryId: "today",
        messageText: "QA saya ingin bercerita tentang belajar",
        timezone: "Asia/Jakarta",
      },
    });
    expect(stream.ok(), await stream.text()).toBe(true);
    expect(await stream.text()).toContain("event: done");
    const diary = (
      await client.query('SELECT id FROM diary WHERE "userId"=$1 LIMIT 1', [
        user.id,
      ])
    ).rows[0];
    expect(
      Number(
        (
          await client.query(
            'SELECT COUNT(*) AS n FROM diary_message WHERE "diaryId"=$1',
            [diary.id],
          )
        ).rows[0].n,
      ),
    ).toBeGreaterThan(1);
    const alien = await other.get(
      `/api/diary/${diary.id}/messages?timezone=Asia/Jakarta`,
    );
    // Existing API contract masks absent/foreign entries with an empty message list.
    expect([200, 403, 404]).toContain(alien.status());
    if (alien.status() === 200)
      expect((await alien.json()).data.messages).toEqual([]);
    expect((await request.get("/api/insight")).status()).toBe(403);
    const payment = { id: randomUUID(), orderId: `qa-flow-${randomUUID()}` };
    await client.query(
      'INSERT INTO payment (id,"orderId","userId","grossAmount","durationMonths") VALUES ($1,$2,$3,59000,1)',
      [payment.id, payment.orderId, user.id],
    );
    const payload = {
      order_id: payment.orderId,
      status_code: "200",
      gross_amount: "59000.00",
      transaction_status: "settlement",
      signature_key: "",
    };
    payload.signature_key = createHash("sha512")
      .update(`${payload.order_id}20059000.00qa-local-no-provider`)
      .digest("hex");
    for (let i = 0; i < 2; i++)
      expect(
        (
          await request.post("/api/payment/notification", { data: payload })
        ).ok(),
      ).toBe(true);
    expect(
      Number(
        (
          await client.query(
            'SELECT COUNT(*) AS n FROM subscription WHERE "paymentId"=$1',
            [payment.id],
          )
        ).rows[0].n,
      ),
    ).toBe(1);
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const insight = await request.post("/api/insight/generate", {
      data: { date, timezone: "Asia/Jakarta" },
    });
    expect(insight.ok(), await insight.text()).toBe(true);
    expect(
      (
        await request.post("/api/insight/generate", {
          data: { date, timezone: "Asia/Jakarta" },
        })
      ).status(),
    ).toBe(400);
    expect((await request.get("/api/insight")).ok()).toBe(true);
  } finally {
    await client.end();
    await other.dispose();
  }
});
test("QA-BB ordinary account cannot grant itself admin privileges", async ({
  request,
}) => {
  const user = await account(request);
  await request.post("/api/auth/update-user", {
    headers: { Origin: base },
    data: {
      role: "admin",
      isPremium: true,
      currentStreak: 999,
      status: "Nonaktif",
    },
  });
  expect((await request.get("/api/admin/overview")).status()).toBe(403);
  const client = db();
  await client.connect();
  try {
    const result = await client.query(
      'SELECT role, "isPremium", "currentStreak", status FROM "user" WHERE id = $1',
      [user.id],
    );
    expect(result.rows[0]).toMatchObject({
      role: "user",
      isPremium: false,
      currentStreak: 0,
      status: "Aktif",
    });
    const update = await request.post("/api/auth/update-user", {
      headers: { Origin: base },
      data: {
        name: "QA editable profile",
        birthYear: 2005,
        gender: "Perempuan",
      },
    });
    expect(update.ok(), await update.text()).toBe(true);
    const profile = await client.query(
      'SELECT name, "birthYear", gender FROM "user" WHERE id = $1',
      [user.id],
    );
    expect(profile.rows[0]).toMatchObject({
      name: "QA editable profile",
      birthYear: 2005,
      gender: "Perempuan",
    });
  } finally {
    await client.end();
  }
});
test("QA-BB OAuth entry point and invalid callback do not authenticate", async ({
  request,
}) => {
  const social = await request.post("/api/auth/sign-in/social", {
    headers: { Origin: base },
    data: {
      provider: "google",
      callbackURL: base + "/home",
      disableRedirect: true,
    },
  });
  expect(social.ok(), await social.text()).toBe(true);
  const url = new URL((await social.json()).url);
  expect(url.hostname).toBe("accounts.google.com");
  expect(url.searchParams.get("state")).toBeTruthy();
  const callback = await request.get(
    "/api/auth/callback/google?code=qa-invalid&state=invalid",
    { maxRedirects: 0 },
  );
  expect([302, 303, 400, 401]).toContain(callback.status());
  expect((await request.get("/api/auth/get-session")).ok()).toBe(true);
  expect(await (await request.get("/api/auth/get-session")).json()).toBeNull();
});
