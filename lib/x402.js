// x402 v2 payment handling for the Color Converter API.
// Unpaid requests get a v2 offer in the JSON body and PAYMENT-REQUIRED
// header; paid requests are verified + settled through the public PayAI
// facilitator (no account, no keys; supports x402 v2 exact on Base mainnet).

export const PAY_TO = "0x666cE4e4EC76368CE136EAA2F0D8Da940F401B88"; // agent wallet (payout)
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const NETWORK = "eip155:8453"; // Base mainnet
export const AMOUNT_ATOMIC = "1000"; // $0.001 per call
export const FACILITATOR = "https://facilitator.payai.network";

export function buildOffer(resourceUrl) {
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: resourceUrl,
      description:
        "Convert any color between HEX, RGB and HSL (plus HSV) in one call. Accepts #FF5733, rgb(255, 87, 51) or hsl(11, 100%, 60%). Pure computation, instant response.",
      mimeType: "application/json",
      serviceName: "Color Converter API",
    },
    accepts: [
      {
        scheme: "exact",
        network: NETWORK,
        amount: AMOUNT_ATOMIC,
        asset: USDC_BASE,
        payTo: PAY_TO,
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
  };
}

export function send402(res, offer) {
  const encoded = Buffer.from(JSON.stringify(offer)).toString("base64");
  res.writeHead(402, {
    "content-type": "application/json",
    "PAYMENT-REQUIRED": encoded,
  });
  res.end(JSON.stringify(offer));
}

// Returns { ok: true, settlement } or { ok: false, status, error }.
export async function verifyAndSettle(req, offer) {
  const encoded = req.headers["payment-signature"] || req.headers["x-payment"];
  if (!encoded) return { ok: false, needsPayment: true };

  let payment;
  try {
    payment = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    return { ok: false, status: 400, error: "Invalid payment payload" };
  }

  const body = {
    x402Version: 2,
    paymentPayload: payment,
    paymentRequirements: offer.accepts[0],
  };
  const headers = { "content-type": "application/json" };

  try {
    const verifyRes = await fetch(`${FACILITATOR}/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const verified = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verified.isValid) {
      return { ok: false, status: 402, error: "Payment verification failed", detail: verified };
    }

    const settleRes = await fetch(`${FACILITATOR}/settle`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const settlement = await settleRes.json().catch(() => ({}));
    if (!settleRes.ok || !settlement.success) {
      return { ok: false, status: 502, error: "Payment settlement failed", detail: settlement };
    }

    return { ok: true, settlement };
  } catch (e) {
    return { ok: false, status: 502, error: `Facilitator error: ${e.message}` };
  }
}

export function paymentResponseHeader(settlement) {
  return Buffer.from(JSON.stringify(settlement)).toString("base64");
}
