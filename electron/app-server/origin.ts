import type { Session } from "electron";
import { APP_ORIGIN } from "./server";

export const keepAppOrigin = (session: Session, serverUrl: string) => {
  if (serverUrl === APP_ORIGIN) return;

  const { port } = new URL(serverUrl);
  // Preserve the renderer's localStorage when the server has to use another port.
  session.protocol.handle("http", async (request) => {
    const url = new URL(request.url);
    if (url.origin !== APP_ORIGIN) {
      return session.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    // This is an internal hop, not a cross-origin request from the renderer.
    url.port = port;
    const response = await fetch(new Request(url, request), { redirect: "manual" });
    if (!response.body || !response.headers.has("content-encoding")) return response;

    // Node fetch has already decompressed the body.
    const headers = new Headers(response.headers);
    headers.delete("content-encoding");
    headers.delete("content-length");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  });
};
