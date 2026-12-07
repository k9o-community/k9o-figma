/**
 * k9o-figma: Figma operations for operators, through the platform's brokered send.
 *
 * The extension holds no Figma credential and names no host. The operator binds an exact https origin, an optional path
 * prefix and the secret to the `figma-api` role at install; each route is one `credentials.send` of a path on that role.
 * No tables, no settings, no webhooks.
 */

import type { Manifest } from "@k9o/extension-manifest";
import { MANIFEST_VERSION_V2_LAUNCH } from "@k9o/extension-manifest";

type ListingExtension = {
  listing: {
    documentation_url?: string;
    tagline: string;
    summary: string;
    description: string;
    categories_secondary: readonly string[];
    keywords: readonly string[];
  };
};

export const manifest: Manifest & ListingExtension = {
  manifest_version: MANIFEST_VERSION_V2_LAUNCH,
  slug: "figma",
  name: "Figma",
  version: "1.1.0",
  publisher: { name: "Kilimanjaro", url: "https://kilimanjaro.dev" },
  description: "Reads Figma files, nodes, versions and project files, exports images and manages file comments. The operator binds the token; the platform sends each call and the extension never holds it.",
  requires: [
    {
      role: "figma-api",
      shape: "bearer",
      issuer: "operator-endpoint",
      purpose: "The Figma REST API: https://api.figma.com (credential header x-figma-token)",
    },
  ],
  permissions: [
    { domain: "egress", action: "authenticated_send", qualifier: ["figma-api"] },
    // One content-free event per call.
    { domain: "audit", action: "write", qualifier: "_self" },
  ],
  external_endpoints: [
    { method: "GET", path: "/files/:file_key", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Reads a file to the given depth. One Figma call." },
    { method: "GET", path: "/files/:file_key/nodes", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Reads chosen nodes of a file. One Figma call." },
    { method: "GET", path: "/files/:file_key/images", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Exports nodes and answers an image address per node. One Figma call." },
    { method: "GET", path: "/files/:file_key/comments", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Lists the comments of a file. One Figma call." },
    { method: "POST", path: "/files/:file_key/comments", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Posts one comment. One Figma call." },
    { method: "DELETE", path: "/files/:file_key/comments/:comment_id", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Deletes one comment. One Figma call." },
    { method: "GET", path: "/files/:file_key/versions", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Lists one page of file versions. One Figma call." },
    { method: "GET", path: "/projects/:project_id/files", auth: "operator-jwt", min_role: "PROJECT_ADMIN", description: "Lists the files of a project. One Figma call." },
  ],
  surfaces: {
    console: null,
    runtime_api: { spec: "./openapi.yaml", function: "host" },
    background_logic: {
      runtime_tier: "wasm",
      functions: [{ name: "host", runtime: "bun", tier: "sandbox", entry_point: "function/main.ts", description: "Serves the Figma routes; stateless." }],
    },
  },
  attribution: { built_by: "Kilimanjaro",function_category: "developer-tool" },
  listing: {
    tagline: "Read Figma files, comments and versions, and export images.",
    summary: "Read Figma files, comments and versions, and export images.",
    description: "**Figma for Kilimanjaro.** Reads Figma files, nodes, versions and project files, exports images and manages file comments. The operator binds the token; the platform sends each call and the extension never holds it. One call carries at most 512 KiB. `files.get` reads to depth 1 unless `depth` says otherwise; read deeper parts with `files.nodes`; page versions with `page_size` and `before`. Every route needs the project role PROJECT_ADMIN.",
    categories_secondary: ["design", "developer-tools", "design-systems"],
    keywords: ["figma", "design", "design-systems", "comments", "files"],
  },
};
