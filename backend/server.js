const WebSocket = require("ws");

const wss = new WebSocket.Server({
  host: "127.0.0.1", port: 3001, maxPayload: 128 * 1024,
  verifyClient: ({ origin }) => ["http://localhost:3000", "http://127.0.0.1:3000"].includes(origin),
});
let userCount = 0;

wss.on("connection", (socket) => {
  const userId = `user-${++userCount}`;
  socket.send(JSON.stringify({ type: "ASSIGN_USER", userId }));
  socket.on("error", () => {});
  socket.on("message", (input, binary) => {
    if (binary) return;
    try {
      const message = JSON.parse(input.toString("utf8"));
      const { content } = message;
      if (message.type !== "CONTENT_CHANGE" || !Array.isArray(content?.blocks) ||
          !content.blocks.every((block) => typeof block?.text === "string") ||
          !content.entityMap || typeof content.entityMap !== "object") return;
      const packet = JSON.stringify({ type: "CONTENT_UPDATE", userId, content });
      for (const client of wss.clients) {
        if (client !== socket && client.readyState === WebSocket.OPEN) client.send(packet);
      }
    } catch {
      // Ignore malformed input. Do not log documents.
    }
  });
});
console.log("Local editor WebSocket listening on ws://127.0.0.1:3001");
