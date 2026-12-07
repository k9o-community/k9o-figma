import { describe, expect, test } from "bun:test";
import {
  getFile,
  getFileComments,
  getFileNodes,
  getImages,
  postComment,
  deleteComment,
  getVersions,
  getProjectFiles,
  FIGMA_API_ROLE,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "../src/outbound.ts";
import { ExtensionError } from "../src/error.ts";

type Call = { role: string; request: SenderRequest };

function fakeSender(
  res: Partial<SenderResponse> | ((r: SenderRequest) => Partial<SenderResponse>),
): { sender: AuthenticatedSender; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    sender: {
      async send(role, request) {
        calls.push({ role, request });
        const r = typeof res === "function" ? res(request) : res;
        return { status: 200, headers: {}, body: "", ...r };
      },
    },
  };
}

const json = (v: unknown) => JSON.stringify(v);

async function err(p: Promise<unknown>): Promise<ExtensionError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ExtensionError);
    return e as ExtensionError;
  }
  throw new Error("expected rejection");
}

const FILE = {
  name: "Design System v3",
  lastModified: "2026-05-17T03:00:00Z",
  version: "1234567890",
  document: { type: "DOCUMENT", children: [] },
  extra: "dropped",
};

const COMMENTS = {
  comments: [
    { id: "c-1", message: "Looks good!", user: { id: "u-1", handle: "alice" }, created_at: "2026-05-17T01:00:00Z", resolved_at: null },
    { id: "c-2", message: "Tweak it", user: { id: "u-2", handle: "bob" }, created_at: "2026-05-17T02:00:00Z", resolved_at: "2026-05-17T02:30:00Z" },
  ],
};

describe("getFile", () => {
  test("request shape + response mapping", async () => {
    const { sender, calls } = fakeSender({ body: json(FILE) });
    const out = await getFile("abc123", sender);
    expect(calls).toHaveLength(1);
    expect(FIGMA_API_ROLE).toBe("figma-api");
    expect(calls[0]!.role).toBe("figma-api");
    const r = calls[0]!.request;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/files/abc123");
    expect(r.headers).toEqual({ Accept: "application/json" });
    expect(r.body).toBeUndefined();
    expect(Object.keys(r.headers!).map((h) => h.toLowerCase())).not.toContain("authorization");
    expect(out).toEqual({
      name: "Design System v3",
      lastModified: "2026-05-17T03:00:00Z",
      version: "1234567890",
      document: { type: "DOCUMENT", children: [] },
    });
  });

  test("fileKey is placed in the path", async () => {
    const { sender, calls } = fakeSender({ body: json(FILE) });
    await getFile("ab_1", sender);
    expect(calls[0]!.request.url).toBe("/v1/files/ab_1");
  });

  test("empty / blank / non-string fileKey rejected with no call", async () => {
    const { sender, calls } = fakeSender({ body: json(FILE) });
    for (const k of ["", "   ", undefined as never, 5 as never]) {
      const e = await err(getFile(k, sender));
      expect(e.code).toBe("FIGMA_VALIDATION_ERROR");
      expect(e.message).toContain("fileKey must be");
    }
    expect(calls).toHaveLength(0);
  });

  test("status mapping", async () => {
    const cases: Array<[Partial<SenderResponse>, string]> = [
      [{ status: 401 }, "FIGMA_AUTH_FAILED"],
      [{ status: 403 }, "FIGMA_AUTH_FAILED"],
      [{ status: 404 }, "FIGMA_NOT_FOUND"],
      [{ status: 429, headers: { "Retry-After": "30" } }, "FIGMA_RATE_LIMITED"],
      [{ status: 500, body: "boom" }, "FIGMA_API_ERROR"],
      [{ status: 302 }, "FIGMA_API_ERROR"],
      [{ status: 200, body: "<html>" }, "FIGMA_API_ERROR"],
      [{ status: 200, body: "[]" }, "FIGMA_API_ERROR"],
    ];
    for (const [res, want] of cases) {
      const { sender } = fakeSender(res);
      expect((await err(getFile("k", sender))).code).toBe(want);
    }
  });

  test("rate limit carries retry-after; 500 body truncated", async () => {
    const rl = await err(getFile("k", fakeSender({ status: 429, headers: { "retry-after": "12" } }).sender));
    expect(rl.message).toContain("12");
    expect(rl.details?.["retryAfter"]).toBe("12");
    const long = await err(getFile("k", fakeSender({ status: 500, body: "x".repeat(2000) }).sender));
    expect(long.details?.["body"]).toBeUndefined();
  });
});

describe("getFileComments", () => {
  test("request shape + response mapping", async () => {
    const { sender, calls } = fakeSender({ body: json(COMMENTS) });
    const out = await getFileComments("abc123", sender);
    const r = calls[0]!.request;
    expect(calls[0]!.role).toBe("figma-api");
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/files/abc123/comments");
    expect(r.headers).toEqual({ Accept: "application/json" });
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({
      id: "c-1", message: "Looks good!", user: { id: "u-1", handle: "alice" },
      created_at: "2026-05-17T01:00:00Z", resolved_at: null,
    });
    expect(out[1]!.resolved_at).toBe("2026-05-17T02:30:00Z");
  });

  test("missing comments array maps to empty list", async () => {
    const { sender } = fakeSender({ body: "{}" });
    expect(await getFileComments("k", sender)).toEqual([]);
  });

  test("fileKey placed in the path and validated", async () => {
    const { sender, calls } = fakeSender({ body: "{}" });
    await getFileComments("ab_1", sender);
    expect(calls[0]!.request.url).toBe("/v1/files/ab_1/comments");
    const e = await err(getFileComments("", sender));
    expect(e.code).toBe("FIGMA_VALIDATION_ERROR");
    expect(e.message).toContain("getFileComments: fileKey must be");
    expect(calls).toHaveLength(1);
  });

  test("status mapping", async () => {
    const cases: Array<[Partial<SenderResponse>, string]> = [
      [{ status: 401 }, "FIGMA_AUTH_FAILED"],
      [{ status: 404 }, "FIGMA_NOT_FOUND"],
      [{ status: 429 }, "FIGMA_RATE_LIMITED"],
      [{ status: 503 }, "FIGMA_API_ERROR"],
    ];
    for (const [res, want] of cases) {
      const { sender } = fakeSender(res);
      expect((await err(getFileComments("k", sender))).code).toBe(want);
    }
  });
});


// ---------------------------------------------------------------------------
// Ported from root B
// ---------------------------------------------------------------------------

const noCredential = (r: SenderRequest) => {
  const names = Object.keys(r.headers ?? {}).map((h) => h.toLowerCase());
  for (const bad of ["authorization", "x-figma-token", "x-api-key", "cookie"]) {
    expect(names).not.toContain(bad);
  }
  expect(r.url.startsWith("/v1/")).toBe(true);
  expect(r.url).not.toMatch(/^[a-z]+:\/\//i);
};

const STATUS_CASES: Array<[Partial<SenderResponse>, string]> = [
  [{ status: 401 }, "FIGMA_AUTH_FAILED"],
  [{ status: 403 }, "FIGMA_AUTH_FAILED"],
  [{ status: 404 }, "FIGMA_NOT_FOUND"],
  [{ status: 429, headers: { "retry-after": "5" } }, "FIGMA_RATE_LIMITED"],
  [{ status: 500, body: "boom" }, "FIGMA_API_ERROR"],
];

async function expectStatuses(call: (s: AuthenticatedSender) => Promise<unknown>) {
  for (const [res, want] of STATUS_CASES) {
    const { sender } = fakeSender(res);
    expect((await err(call(sender))).code).toBe(want);
  }
}

describe("getFileNodes", () => {
  test("request shape + mapping", async () => {
    const nodes = { "1:2": { document: { id: "1:2", name: "Frame", type: "FRAME" } } };
    const { sender, calls } = fakeSender({ body: json({ name: "x", nodes }) });
    const out = await getFileNodes("abc", ["1:2", "3:4"], sender);
    const r = calls[0]!.request;
    expect(calls[0]!.role).toBe("figma-api");
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/files/abc/nodes?ids=1%3A2%2C3%3A4");
    expect(r.headers).toEqual({ Accept: "application/json" });
    expect(r.body).toBeUndefined();
    noCredential(r);
    expect(out).toEqual(nodes);
  });

  test("fileKey encoded", async () => {
    const { sender, calls } = fakeSender({ body: json({ nodes: {} }) });
    await getFileNodes("ab_1", ["1"], sender);
    expect(calls[0]!.request.url).toBe("/v1/files/ab_1/nodes?ids=1");
  });

  test("validation rejects with no call", async () => {
    const { sender, calls } = fakeSender({ body: json({ nodes: {} }) });
    const bad: Array<[string, unknown]> = [
      ["", ["1"]], ["k", []], ["k", "1" as never], ["k", [""]], ["k", ["a,b"]], ["k", [5 as never]],
    ];
    for (const [k, ids] of bad) {
      expect((await err(getFileNodes(k, ids as never, sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    }
    expect(calls).toHaveLength(0);
  });

  test("status mapping and missing nodes object", async () => {
    await expectStatuses((s) => getFileNodes("k", ["1"], s));
    const e = await err(getFileNodes("k", ["1"], fakeSender({ body: "{}" }).sender));
    expect(e.code).toBe("FIGMA_API_ERROR");
    const e2 = await err(getFileNodes("k", ["1"], fakeSender({ body: json({ nodes: [] }) }).sender));
    expect(e2.code).toBe("FIGMA_API_ERROR");
  });
});

describe("getImages", () => {
  test("defaults, request shape, mapping", async () => {
    const images = { "1:2": "https://cdn/x.png", "3:4": null };
    const { sender, calls } = fakeSender({ body: json({ images }) });
    const out = await getImages("abc", ["1:2", "3:4"], undefined, undefined, sender);
    const r = calls[0]!.request;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/images/abc?ids=1%3A2%2C3%3A4&format=png&scale=1");
    expect(r.headers).toEqual({ Accept: "application/json" });
    noCredential(r);
    expect(out).toEqual(images);
  });

  test("explicit format and scale; key in the path", async () => {
    const { sender, calls } = fakeSender({ body: json({ images: {} }) });
    await getImages("ab_1", ["1"], "svg", 3, sender);
    expect(calls[0]!.request.url).toBe("/v1/images/ab_1?ids=1&format=svg&scale=3");
  });

  test("validation rejects with no call", async () => {
    const { sender, calls } = fakeSender({ body: json({ images: {} }) });
    expect((await err(getImages("", ["1"], "png", 1, sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    expect((await err(getImages("k", [], "png", 1, sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    expect((await err(getImages("k", ["1"], "gif" as never, 1, sender))).message).toContain("format");
    expect((await err(getImages("k", ["1"], "png", 5 as never, sender))).message).toContain("scale");
    expect(calls).toHaveLength(0);
  });

  test("status mapping; 400 and err field are export-invalid", async () => {
    await expectStatuses((s) => getImages("k", ["1"], "png", 1, s));
    expect((await err(getImages("k", ["1"], "png", 1, fakeSender({ status: 400 }).sender))).code).toBe(
      "FIGMA_EXPORT_INVALID",
    );
    const e = await err(
      getImages("k", ["1"], "png", 1, fakeSender({ body: json({ err: "bad node", images: {} }) }).sender),
    );
    expect(e.code).toBe("FIGMA_EXPORT_INVALID");
    expect(e.message).not.toContain("bad node");
    expect((await err(getImages("k", ["1"], "png", 1, fakeSender({ body: "{}" }).sender))).code).toBe(
      "FIGMA_API_ERROR",
    );
  });
});

describe("postComment", () => {
  const WIRE = {
    id: "c-9", message: "hello", user: { id: "u-1", handle: "alice", img_url: "x" },
    created_at: "2026-05-17T01:00:00Z", resolved_at: null, file_key: "abc",
  };

  test("request shape + mapping", async () => {
    const { sender, calls } = fakeSender({ body: json(WIRE) });
    const out = await postComment("abc", "hello", {}, sender);
    const r = calls[0]!.request;
    expect(r.method).toBe("POST");
    expect(r.url).toBe("/v1/files/abc/comments");
    expect(r.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json" });
    expect(JSON.parse(r.body!)).toEqual({ message: "hello" });
    noCredential(r);
    expect(out).toEqual({
      id: "c-9", message: "hello", user: { id: "u-1", handle: "alice" },
      created_at: "2026-05-17T01:00:00Z", resolved_at: null,
    });
  });

  test("client_meta forwarded; key in the path", async () => {
    const { sender, calls } = fakeSender({ body: json(WIRE) });
    const meta = { node_id: "1:2", node_offset: { x: 1, y: 2 } };
    await postComment("ab_1", "m", { client_meta: meta }, sender);
    expect(calls[0]!.request.url).toBe("/v1/files/ab_1/comments");
    expect(JSON.parse(calls[0]!.request.body!)).toEqual({ message: "m", client_meta: meta });
  });

  test("validation rejects with no call", async () => {
    const { sender, calls } = fakeSender({ body: json(WIRE) });
    expect((await err(postComment("", "m", {}, sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    for (const m of ["", "  ", undefined as never, 3 as never]) {
      const e = await err(postComment("k", m, {}, sender));
      expect(e.code).toBe("FIGMA_VALIDATION_ERROR");
      expect(e.message).toContain("message is required");
    }
    expect(calls).toHaveLength(0);
  });

  test("status mapping and malformed response", async () => {
    await expectStatuses((s) => postComment("k", "m", {}, s));
    expect((await err(postComment("k", "m", {}, fakeSender({ body: "{}" }).sender))).code).toBe("FIGMA_API_ERROR");
  });
});

describe("deleteComment", () => {
  test("request shape; empty and JSON 2xx both succeed", async () => {
    const a = fakeSender({ status: 204, body: "" });
    expect(await deleteComment("abc", "c-1", a.sender)).toBeUndefined();
    const r = a.calls[0]!.request;
    expect(r.method).toBe("DELETE");
    expect(r.url).toBe("/v1/files/abc/comments/c-1");
    expect(r.headers).toEqual({ Accept: "application/json" });
    expect(r.body).toBeUndefined();
    noCredential(r);
    const b = fakeSender({ status: 200, body: json({ status: 200, error: false }) });
    expect(await deleteComment("abc", "c-1", b.sender)).toBeUndefined();
  });

  test("both segments in the path", async () => {
    const { sender, calls } = fakeSender({ status: 204 });
    await deleteComment("ab_1", "c-1", sender);
    expect(calls[0]!.request.url).toBe("/v1/files/ab_1/comments/c-1");
  });

  test("validation rejects with no call", async () => {
    const { sender, calls } = fakeSender({ status: 204 });
    expect((await err(deleteComment("", "c", sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    const e = await err(deleteComment("k", " ", sender));
    expect(e.code).toBe("FIGMA_VALIDATION_ERROR");
    expect(e.message).toContain("commentId must be");
    expect(calls).toHaveLength(0);
  });

  test("status mapping", async () => {
    await expectStatuses((s) => deleteComment("k", "c", s));
    expect((await err(deleteComment("k", "c", fakeSender({ status: 302 }).sender))).code).toBe("FIGMA_API_ERROR");
  });
});

describe("getVersions", () => {
  test("request shape + mapping (extras dropped, nulls defaulted)", async () => {
    const body = json({
      versions: [
        { id: "v1", created_at: "t1", label: "L", description: "D", user: { handle: "al", id: "u", img_url: "i" }, thumbnail_url: "z" },
        { id: "v2", created_at: "t2", user: { handle: "bo" } },
      ],
    });
    const { sender, calls } = fakeSender({ body });
    const out = await getVersions("ab_1", sender);
    const r = calls[0]!.request;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/files/ab_1/versions");
    expect(r.headers).toEqual({ Accept: "application/json" });
    noCredential(r);
    expect(out).toEqual([
      { id: "v1", created_at: "t1", label: "L", description: "D", user: { handle: "al" } },
      { id: "v2", created_at: "t2", label: null, description: null, user: { handle: "bo" } },
    ]);
  });

  test("missing versions -> []; validation; status", async () => {
    expect(await getVersions("k", fakeSender({ body: "{}" }).sender)).toEqual([]);
    const { sender, calls } = fakeSender({ body: "{}" });
    expect((await err(getVersions("", sender))).code).toBe("FIGMA_VALIDATION_ERROR");
    expect(calls).toHaveLength(0);
    await expectStatuses((s) => getVersions("k", s));
  });
});

describe("getProjectFiles", () => {
  test("request shape + mapping", async () => {
    const body = json({
      files: [
        { key: "k1", name: "One", thumbnail_url: "https://t/1", last_modified: "2026-01-01T00:00:00Z" },
        { key: "k2", name: "Two" },
      ],
    });
    const { sender, calls } = fakeSender({ body });
    const out = await getProjectFiles("p-1", sender);
    const r = calls[0]!.request;
    expect(r.method).toBe("GET");
    expect(r.url).toBe("/v1/projects/p-1/files");
    expect(r.headers).toEqual({ Accept: "application/json" });
    noCredential(r);
    expect(out).toEqual([
      { key: "k1", name: "One", thumbnail_url: "https://t/1", last_modified: "2026-01-01T00:00:00Z" },
      { key: "k2", name: "Two", thumbnail_url: null, last_modified: null },
    ]);
  });

  test("missing files -> []; validation; status", async () => {
    expect(await getProjectFiles("p", fakeSender({ body: "{}" }).sender)).toEqual([]);
    const { sender, calls } = fakeSender({ body: "{}" });
    const e = await err(getProjectFiles(" ", sender));
    expect(e.code).toBe("FIGMA_VALIDATION_ERROR");
    expect(e.message).toContain("projectId must be");
    expect(calls).toHaveLength(0);
    await expectStatuses((s) => getProjectFiles("p", s));
  });
});

describe("path segments", () => {
  test("a key or id that could traverse or change the endpoint is refused with no call", async () => {
    const { sender, calls } = fakeSender({});
    for (const bad of ["..", ".", "a/b", "a?b", "a#b", "%2e%2e", "a b"]) {
      await err(getFile(bad, sender));
      await err(deleteComment("k", bad, sender));
      await err(getProjectFiles(bad, sender));
    }
    expect(calls.length).toBe(0);
  });
});
