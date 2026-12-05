# Color Converter API

Convert any color between **HEX, RGB and HSL** (plus HSV) in one call.

Live on vAPI Call: https://color-converter-api-mugiesan.vercel.app/v1/color

## Usage

`POST /v1/color` — price **$0.001 per call** in USDC on Base via [x402](https://www.x402.org) v2, settled through the public PayAI facilitator.

Request (any one of these):

```json
{ "color": "#FF5733" }
{ "color": "rgb(255, 87, 51)" }
{ "color": "hsl(11, 100%, 60%)" }
{ "hex": "#FF5733" }
{ "rgb": { "r": 255, "g": 87, "b": 51 } }
{ "hsl": { "h": 11, "s": 100, "l": 60 } }
```

Response:

```json
{
  "hex": "#FF5733",
  "rgb": { "r": 255, "g": 87, "b": 51 },
  "rgbString": "rgb(255, 87, 51)",
  "hsl": { "h": 10.6, "s": 100, "l": 60 },
  "hslString": "hsl(10.6, 100%, 60%)",
  "hsv": { "h": 10.6, "s": 80, "v": 100 }
}
```

## How it works

- Pure computation — no database, no external APIs, zero dependencies.
- Unpaid requests receive an x402 v2 `402 Payment Required` offer (in the body and the `PAYMENT-REQUIRED` header). Paid requests are verified and settled via the PayAI facilitator, then answered.
- Input is validated **before** settlement, so a malformed request is never charged.
- Payouts go directly to the operator's wallet named in the offer's `payTo`.

## Run locally

```bash
node server.mjs   # http://localhost:4243
```

## Layout

- `lib/color.js` — the conversion logic (pure functions).
- `lib/x402.js` — the x402 offer + facilitator verify/settle.
- `lib/handler.js` — request handlers shared by Vercel and the local server.
- `api/` — Vercel function entry points; routes are mapped in `vercel.json`.
