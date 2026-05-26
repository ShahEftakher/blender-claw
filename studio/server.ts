import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.STUDIO_PORT ?? "3000", 10);

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  const io = new SocketIOServer(httpServer, {
    cors: { origin: "*" },
  });

  io.on("connection", (socket) => {
    console.log("[studio] client connected:", socket.id);

    socket.on("instruction", (data: { text: string }) => {
      console.log("[studio] instruction:", data.text);
      // TODO: forward to MCP bridge / Blender
      socket.emit("ack", { received: data.text, ts: Date.now() });
    });

    socket.on("disconnect", () => {
      console.log("[studio] client disconnected:", socket.id);
    });
  });

  httpServer.listen(port, () => {
    console.log(`[studio] ready on http://localhost:${port} (${dev ? "dev" : "prod"})`);
  });
});
