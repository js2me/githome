import { Server } from "node:http";
import { expect, it, vi } from "vitest";
import { APP_ORIGIN, startAppServer } from "./server";

it.each(["EADDRINUSE", "EACCES"])("uses a free port after %s", async (code) => {
  const listen = vi.spyOn(Server.prototype, "listen").mockImplementationOnce(function (this: Server) {
    process.nextTick(() => this.emit("error", Object.assign(new Error(code), { code })));
    return this;
  });

  try {
    const server = await startAppServer("resources", "1.0.0");
    try {
      expect(listen).toHaveBeenNthCalledWith(1, Number(new URL(APP_ORIGIN).port), "127.0.0.1");
      expect(listen).toHaveBeenNthCalledWith(2, 0, "127.0.0.1");
      expect(server.url).not.toBe(APP_ORIGIN);
      const response = await fetch(new URL("/icon.png", server.url));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/png");
      await response.arrayBuffer();
    } finally {
      await server.close();
    }
  } finally {
    listen.mockRestore();
  }
});
