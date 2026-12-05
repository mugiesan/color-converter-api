// Shared request handler for POST /v1/color (used by the Vercel function
// and by the local test server). Works on raw Node req/res objects.
import { buildOffer, send402, verifyAndSettle, paymentResponseHeader } from "./x402.js";
import { convertColor } from "./color.js";

export function publicUrl(req, path) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${proto}://${host}${path}`;
}

export async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const e = new Error("Request body is not valid JSON.");
    e.status = 400;
    throw e;
  }
}

export function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, { "content-type": "application/json", ...extraHeaders });
  res.end(JSON.stringify(obj));
}

export async function colorHandler(req, res) {
  const offer = buildOffer(publicUrl(req, "/v1/color"));

  // No payment header -> always answer 402 (this is also what the vAPI
  // conformance probe sends: a bodyless unpaid request).
  const hasPayment = req.headers["payment-signature"] || req.headers["x-payment"];
  if (!hasPayment) return send402(res, offer);

  let result;
  try {
    const input = await readJsonBody(req);
    // Validate BEFORE settling so a malformed request is never charged.
    result = convertColor(input);
  } catch (e) {
    return sendJson(res, e.status || 400, { error: e.message });
  }

  const payment = await verifyAndSettle(req, offer);
  if (!payment.ok) {
    return sendJson(res, payment.status || 402, {
      error: payment.error,
      detail: payment.detail,
    });
  }

  return sendJson(res, 200, result, {
    "PAYMENT-RESPONSE": paymentResponseHeader(payment.settlement),
  });
}

export function openApiHandler(req, res) {
  const offer = buildOffer(publicUrl(req, "/v1/color"));
  return sendJson(res, 200, {
    openapi: "3.0.3",
    info: {
      title: "Color Converter API",
      version: "1.0.0",
      description:
        "Convert any color between HEX, RGB and HSL (plus HSV) in one paid call. $0.001 per call in USDC on Base via x402.",
    },
    paths: {
      "/v1/color": {
        post: {
          summary: "Convert a color (hex | rgb | hsl input)",
          "x-payment-info": offer.accepts[0],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    color: { type: "string", example: "#FF5733" },
                    hex: { type: "string", example: "#FF5733" },
                    rgb: {
                      type: "object",
                      properties: {
                        r: { type: "integer", example: 255 },
                        g: { type: "integer", example: 87 },
                        b: { type: "integer", example: 51 },
                      },
                    },
                    hsl: {
                      type: "object",
                      properties: {
                        h: { type: "number", example: 11.1 },
                        s: { type: "number", example: 100 },
                        l: { type: "number", example: 60 },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "The color in HEX, RGB, HSL and HSV" },
            "402": { description: "Payment required" },
          },
        },
      },
    },
  });
}

export function wellKnownHandler(req, res) {
  return sendJson(res, 200, {
    x402Version: 2,
    resources: [`POST ${publicUrl(req, "/v1/color")}`],
  });
}

export function indexHandler(req, res) {
  return sendJson(res, 200, {
    name: "Color Converter API",
    description:
      "POST /v1/color with {color: '#FF5733'} (or hex/rgb/hsl fields). Returns HEX, RGB, HSL and HSV. $0.001 per call, USDC on Base, x402 v2.",
    openapi: publicUrl(req, "/openapi.json"),
    endpoint: publicUrl(req, "/v1/color"),
  });
}
