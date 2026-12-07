import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { manifest } from "../manifest.ts";

// The public text states only what the code does: it builds Figma requests for a platform-supplied sender and normalises webhook payloads.
// These phrases came from the earlier listing and described an install flow, webhook handling and token storage the code does not have.
const REMOVED_CLAIMS = [
  "oauth", "hmac", "kibo", "pathmaker", "subscription", "refresh token", "signature verification",
  "pattern b", "bidirectional", "8/8", "inbound webhook", "webhook-driven", "install +",
];

const root = join(import.meta.dir, "..");

function publicText(): string {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { description?: string };
  // openapi: free text only (summaries and descriptions), not route or operation names.
  const api = readFileSync(join(root, "openapi.yaml"), "utf8")
    .split("\n").filter((l) => /^\s*(summary|description):/.test(l)).join("\n");
  return [manifest.description, JSON.stringify(manifest.listing), pkg.description, api].join("\n").toLowerCase();
}

describe("listing text matches the code", () => {
  test("none of the removed claims appear", () => {
    const text = publicText();
    for (const w of REMOVED_CLAIMS) expect({ w, found: text.includes(w) }).toEqual({ w, found: false });
  });
  test("the tagline is at most 64 characters", () => {
    expect(manifest.listing.tagline.length).toBeGreaterThan(0);
    expect(manifest.listing.tagline.length).toBeLessThanOrEqual(64);
  });
});
