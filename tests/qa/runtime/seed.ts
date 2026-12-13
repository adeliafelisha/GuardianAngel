import { PrismaClient } from "../../../src/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const databaseUrl = process.env.QA_DATABASE_URL;
if (databaseUrl !== "postgresql://qa@127.0.0.1:55439/qa_temantumbuh")
  throw new Error("Only the disposable QA cluster is allowed");
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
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
async function main() {
  try {
    for (const role of ["user", "admin"]) {
      const email = `qa-${role}@example.invalid`;
      await db.user.deleteMany({ where: { email } });
      const response = await fetch(base + "/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ name: `QA ${role}`, email, password }),
      });
      if (!response.ok)
        throw new Error(
          `Signup ${role} failed: ${response.status} ${await response.text()}`,
        );
      let link: string | undefined;
      for (let attempt = 0; attempt < 50 && !link; attempt++) {
        const inbox = (await fetch("http://127.0.0.1:3181/inbox").then((r) =>
          r.json(),
        )) as Array<{ raw: string }>;
        for (const mail of inbox.reverse())
          if (mail.raw.includes(email))
            link = decoded(mail.raw).match(
              /http:\/\/127\.0\.0\.1:3100\/api\/auth\/verify-email[^\s<>\"]+/,
            )?.[0];
        if (!link) await new Promise((r) => setTimeout(r, 200));
      }
      if (!link) throw new Error(`No captured verification mail for ${role}`);
      const verify = await fetch(link, { redirect: "manual" });
      if (![200, 302, 303, 307].includes(verify.status))
        throw new Error(`Verification failed: ${verify.status}`);
      const user = await db.user.update({
        where: { email },
        data: {
          role,
          profileFilled: true,
          birthYear: 2005,
          gender: "Perempuan",
        },
      });
      if (!user.emailVerified)
        throw new Error("Email was not verified by real Better Auth");
      await db.moodLog.create({
        data: { userId: user.id, moodScore: 3, note: "QA fixture" },
      });
    }
    console.log(
      "QA User/Admin seeded through real signup and captured email verification",
    );
  } finally {
    await db.$disconnect();
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
