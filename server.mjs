// Local test server (not deployed). Routes mirror vercel.json rewrites.
import { createServer } from "node:http";
import { colorHandler, openApiHandler, wellKnownHandler, indexHandler, sendJson } from "./lib/handler.js";

const server = createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "POST, GET, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type, PAYMENT-SIGNATURE, X-PAYMENT");
  res.setHeader("access-control-expose-headers", "PAYMENT-REQUIRED, PAYMENT-RESPONSE");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/v1/color" && req.method === "POST") return await colorHandler(req, res);
    if (url.pathname === "/openapi.json") return openApiHandler(req, res);
    if (url.pathname === "/.well-known/x402") return wellKnownHandler(req, res);
    if (url.pathname === "/") return indexHandler(req, res);
    return sendJson(res, 404, { error: "Not found" });
  } catch (e) {
    return sendJson(res, 500, { error: e.message });
  }
});

server.listen(process.env.PORT || 4243, () => {
  console.log(`color-converter-api local server on http://localhost:${process.env.PORT || 4243}`);
});
