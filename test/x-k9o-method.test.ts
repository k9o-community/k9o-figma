import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Every operation in openapi.yaml declares a handle method name, "<group>.<verb>".
const NAME = /^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*$/;
const FORBIDDEN = new Set(["then", "constructor", "prototype", "toString", "valueOf", "hasOwnProperty", "__proto__", "toJSON"]);
const HTTP = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);

const root = join(import.meta.dir, "..");

interface Op { route: string; method: string; operationId: string; declared: string | null }

// A minimal line-based reader: it walks the `paths:` block by indentation.
function operations(): Op[] {
  const lines = readFileSync(join(root, "openapi.yaml"), "utf8").split("\n");
  const ops: Op[] = [];
  let inPaths = false;
  let route = "";
  let cur: Op | null = null;
  for (const line of lines) {
    if (/^\S/.test(line)) { inPaths = /^paths:\s*$/.test(line); continue; }
    if (!inPaths) continue;
    const r = /^ {2}(\/\S*):\s*$/.exec(line);
    if (r) { route = r[1]!; cur = null; continue; }
    const m = /^ {4}([a-z]+):\s*$/.exec(line);
    if (m && HTTP.has(m[1]!)) { cur = { route, method: m[1]!, operationId: "", declared: null }; ops.push(cur); continue; }
    if (!cur) continue;
    const id = /^ {6}operationId:\s*(\S+)\s*$/.exec(line);
    if (id) cur.operationId = id[1]!;
    const x = /^ {6}x-k9o-method:\s*"?([^"\s]*)"?\s*$/.exec(line);
    if (x) cur.declared = x[1]!;
  }
  return ops;
}

describe("x-k9o-method", () => {
  const ops = operations();
  test("the spec has operations", () => {
    expect(ops.length).toBeGreaterThan(0);
  });
  test("every operation declares a name", () => {
    expect(ops.filter((o) => o.declared === null).map((o) => `${o.method} ${o.route}`)).toEqual([]);
  });
  test("every name is <group>.<verb> and neither part is forbidden", () => {
    for (const o of ops) {
      const name = o.declared ?? "";
      expect({ op: o.operationId, name, ok: NAME.test(name) }).toEqual({ op: o.operationId, name, ok: true });
      for (const part of name.split(".")) expect({ op: o.operationId, part, forbidden: FORBIDDEN.has(part) }).toEqual({ op: o.operationId, part, forbidden: false });
    }
  });
  test("no two operations share a name", () => {
    const names = ops.map((o) => o.declared).filter((n): n is string => n !== null);
    expect(names.length - new Set(names).size).toBe(0);
  });
});
