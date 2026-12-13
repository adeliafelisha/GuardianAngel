/* eslint-disable @typescript-eslint/no-require-imports -- Local test fixtures use the Node CommonJS runtime. */
const net = require("node:net");
const http = require("node:http");
const inbox = [];
const smtp = net.createServer((socket) => {
  let buffer = "",
    data = false,
    lines = [],
    authStep = 0;
  socket.write("220 QA local SMTP\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk.toString();
    while (buffer.includes("\r\n")) {
      const pos = buffer.indexOf("\r\n"),
        line = buffer.slice(0, pos);
      buffer = buffer.slice(pos + 2);
      if (data) {
        if (line === ".") {
          inbox.push({ raw: lines.join("\n"), at: Date.now() });
          lines = [];
          data = false;
          socket.write("250 queued\r\n");
        } else lines.push(line);
        continue;
      }
      if (authStep) {
        authStep++;
        socket.write(
          authStep === 2 ? "334 UGFzc3dvcmQ6\r\n" : "235 authenticated\r\n",
        );
        if (authStep > 2) authStep = 0;
        continue;
      }
      if (/^EHLO|^HELO/i.test(line))
        socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
      else if (/^AUTH LOGIN/i.test(line)) {
        authStep = 1;
        socket.write("334 VXNlcm5hbWU6\r\n");
      } else if (/^AUTH/i.test(line)) socket.write("235 authenticated\r\n");
      else if (/^DATA/i.test(line)) {
        data = true;
        socket.write("354 End with dot\r\n");
      } else if (/^QUIT/i.test(line)) {
        socket.end("221 bye\r\n");
      } else socket.write("250 OK\r\n");
    }
  });
  socket.on("error", () => {});
});
const api = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.url === "/health") return res.end('{"ok":true}');
  if (req.url === "/inbox") return res.end(JSON.stringify(inbox));
  if (req.url === "/inbox/clear" && req.method === "POST") {
    inbox.length = 0;
    return res.end('{"ok":true}');
  }
  if (req.url === "/v1/chat/completions") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body),
      text = JSON.stringify(request.messages || []);
    const insight = /averageScore/.test(text);
    const content = insight
      ? {
          averageScore: 3,
          analysisText: "Hari yang cukup stabil",
          cognitivePattern: "Membutuhkan jeda",
          affirmation: "Kamu berharga",
          recommendations: [
            {
              priority: "SEDANG",
              label: "Istirahat",
              desc: "Ambil jeda singkat",
            },
          ],
        }
      : {
          reply: "Aku mendengarkan. Apa yang paling ingin kamu ceritakan?",
          topics: ["AKADEMIK_SEKOLAH"],
          conversationState: "EXPLORATION",
          conversationSummary: null,
          proactiveSuggestion: null,
          actionOptions: [],
          safety: {
            flag: false,
            riskLevel: "NONE",
            category: null,
            summary: null,
          },
        };
    return res.end(
      JSON.stringify({
        id: "qa-local",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: JSON.stringify(content) },
            finish_reason: "stop",
          },
        ],
      }),
    );
  }
  res.statusCode = 404;
  res.end('{"error":"not found"}');
});
smtp.listen(2526, "127.0.0.1");
api.listen(3181, "127.0.0.1", () =>
  console.log(
    "QA inbox/LLM 3181; SMTP 2526 (local fixtures, not live providers)",
  ),
);
process.on("SIGINT", () => {
  smtp.close();
  api.close();
  process.exit(0);
});
