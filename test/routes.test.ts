/** Each route makes exactly the one vendor request it names. */
import { describe, expect, test } from "bun:test";
import { ROUTES } from "../src/routes.ts";
import { mount, ok } from "./harness.ts";

const CASES: Array<[string, string, Parameters<ReturnType<typeof mount>["call"]>[2], string, string]> = [
  ["GET", "/files/:file_key", { params: { file_key: "k1" } }, "GET", "/v1/files/k1?depth=1"],
  ["GET", "/files/:file_key/nodes", { params: { file_key: "k1" }, query: { ids: "1:2" } }, "GET", "/v1/files/k1/nodes?ids=1%3A2"],
  ["GET", "/files/:file_key/images", { params: { file_key: "k1" }, query: { ids: "1:2" } }, "GET", "/v1/images/k1?ids=1%3A2&format=png&scale=1"],
  ["GET", "/files/:file_key/comments", { params: { file_key: "k1" } }, "GET", "/v1/files/k1/comments"],
  ["POST", "/files/:file_key/comments", { params: { file_key: "k1" }, body: { message: "hi" } }, "POST", "/v1/files/k1/comments"],
  ["DELETE", "/files/:file_key/comments/:comment_id", { params: { file_key: "k1", comment_id: "9" } }, "DELETE", "/v1/files/k1/comments/9"],
  ["GET", "/files/:file_key/versions", { params: { file_key: "k1" }, query: { page_size: "5", before: "8" } }, "GET", "/v1/files/k1/versions?page_size=5&before=8"],
  ["GET", "/projects/:project_id/files", { params: { project_id: "3" } }, "GET", "/v1/projects/3/files"],
];

describe("routes", () => {
  test("every route has a case", () => {
    expect(CASES.map((c) => `${c[0]} ${c[1]}`).sort()).toEqual(ROUTES.map((r) => `${r.method} ${r.path}`).sort());
  });

  test.each(CASES)("%s %s", async (method, path, opts, vendorMethod, vendorPath) => {
    const m = mount([ok({ id: "1", user: {}, images: {}, nodes: {} })]);
    expect((await m.call(method, path, opts)).status).toBe(200);
    expect(m.sent.map((s) => [s.method, s.path])).toEqual([[vendorMethod, vendorPath]]);
    expect(m.audits.map((a) => a.outcome)).toEqual(["200"]);
  });
});
