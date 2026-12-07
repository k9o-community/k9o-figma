import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { manifest } from "../manifest.ts";
import * as main from "../src/main.ts";
import {
  normaliseWebhookEvent,
} from "../src/main.ts";
import { ExtensionError, FigmaErrorCode } from "../src/error.ts";

async function refusal(p: Promise<unknown>): Promise<ExtensionError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ExtensionError);
    return e as ExtensionError;
  }
  throw new Error("expected rejection");
}

describe("figma manifest", () => {
  test("slug, no pricing block (the Trailblazer flag is platform-assigned, so the manifest omits it)", () => {
    expect(manifest.slug).toBe("figma");
    expect(manifest.attribution?.trailblazer).toBeUndefined();
    expect("pricing" in manifest).toBe(false);
  });

  test("🔴 declares no webhooks grant (no webhooks grant)", () => {
    expect(manifest.permissions.some((p) => p.domain === "webhooks")).toBe(false);
  });



});


describe("normaliseWebhookEvent (pure)", () => {
  test("normalises FILE_UPDATE payload", () => {
    const event = normaliseWebhookEvent({
      event_type: "FILE_UPDATE",
      file_key: "abc-123",
      file_name: "Design System",
      timestamp: "2026-05-17T03:00:00Z",
      triggered_by: { id: "u-1", handle: "alice" },
    });
    expect(event.eventType).toBe("FILE_UPDATE");
    expect(event.fileKey).toBe("abc-123");
    expect(event.fileName).toBe("Design System");
    expect(event.timestamp).toBe("2026-05-17T03:00:00Z");
    expect(event.triggeredBy).toEqual({ id: "u-1", handle: "alice" });
  });

  test("defaults for absent optional fields", () => {
    const event = normaliseWebhookEvent({ event_type: "FILE_COMMENT", file_key: "x" });
    expect(event.fileName).toBe("");
    expect(event.triggeredBy).toEqual({ id: "unknown", handle: "unknown" });
  });

  test("throws on non-object payload", () => {
    expect(() => normaliseWebhookEvent("x")).toThrow("not an object");
    expect(() => normaliseWebhookEvent(null)).toThrow("not an object");
  });

  test("throws on unknown event_type", () => {
    expect(() => normaliseWebhookEvent({ event_type: "MYSTERY_EVENT", file_key: "abc" })).toThrow(
      "Unknown Figma event_type",
    );
  });

  test("throws on missing file_key", () => {
    expect(() => normaliseWebhookEvent({ event_type: "FILE_UPDATE" })).toThrow("file_key missing");
  });

  test("accepts all four event types", () => {
    for (const t of ["FILE_UPDATE", "FILE_VERSION_UPDATE", "FILE_COMMENT", "LIBRARY_PUBLISH"]) {
      const got: string = normaliseWebhookEvent({ event_type: t, file_key: "x" }).eventType;
      expect(got).toBe(t);
    }
  });
});

describe("credential custody: source text", () => {
  const dir = join(import.meta.dir, "..", "src");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));

  test("src has files to scan", () => {
    expect(files).toContain("outbound.ts");
    expect(files).toContain("main.ts");
  });

  for (const needle of ["kibo", "client_secret", "refresh_token", "access_token", "Authorization", "process.env"]) {
    test(`no src file contains '${needle}'`, () => {
      for (const f of files) {
        const text = readFileSync(join(dir, f), "utf8").toLowerCase();
        expect({ file: f, found: text.includes(needle.toLowerCase()) }).toEqual({ file: f, found: false });
      }
    });
  }

  test("no vendor token endpoint, no createExtensionClient / fetch in src", () => {
    for (const f of files) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text).not.toMatch(/oauth\/token|createExtensionClient|\bfetch\s*\(|\.fetch\b/);
    }
  });
});
