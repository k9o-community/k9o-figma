/**
 * Figma REST operations: files, nodes, images, comments, versions, project files.
 *
 * Each operation builds a path-relative request and hands it to an `AuthenticatedSender` (credentials.ts), which is
 * one `k9o.credentials.send` on the role. The operator binds the origin and the credential; the platform attaches the
 * credential and sends. Nothing here reads, builds or sets a credential or a host. No vendor body is passed on.
 */

import { ExtensionError, FigmaErrorCode } from "./error.ts";

// ---------------------------------------------------------------------------
// Seam
// ---------------------------------------------------------------------------

/** Credential role name the install descriptor binds for Figma API calls. */
export const FIGMA_API_ROLE = "figma-api";

export type SenderRequest = {
  method: string;
  /**
   * Path-relative request target (e.g. `/v1/files/<key>`). The destination
   * host is bound by the install; a sender must ignore any host.
   */
  url: string;
  headers?: Record<string, string>;
  body?: string;
};

export type SenderResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

/** Mirrors the oracle verb `authenticated_send(role, request)`. */
export interface AuthenticatedSender {
  send(role: string, request: SenderRequest): Promise<SenderResponse>;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function invalid(message: string): ExtensionError {
  return new ExtensionError(FigmaErrorCode.VALIDATION_ERROR, message);
}

/** A path segment: letters, digits, `_` and `-` only, so it can neither traverse nor change the endpoint. */
const SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

function idSegment(value: unknown, name: string, op: string): string {
  if (typeof value !== "string" || !SEGMENT.test(value)) {
    throw invalid(`${op}: ${name} must be letters, digits, _ or - only.`);
  }
  return value;
}

function fileKeySegment(fileKey: unknown, op: string): string {
  return idSegment(fileKey, "fileKey", op);
}

function positive(value: number, name: string, op: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw invalid(`${op}: ${name} must be a positive integer.`);
  return value;
}

function nodeIdsParam(nodeIds: unknown, op: string): string {
  if (!Array.isArray(nodeIds) || nodeIds.length === 0) {
    throw invalid(`${op}: nodeIds must be a non-empty array.`);
  }
  for (const id of nodeIds) {
    if (typeof id !== "string" || id.trim() === "" || id.includes(",")) {
      throw invalid(`${op}: each node id must be a non-empty string without a comma.`);
    }
  }
  return encodeURIComponent((nodeIds as string[]).join(","));
}

// ---------------------------------------------------------------------------
// Request helper with centralised error mapping
// ---------------------------------------------------------------------------

function header(headers: Record<string, string>, name: string): string | undefined {
  const want = name.toLowerCase();
  for (const [k, v] of Object.entries(headers ?? {})) {
    if (k.toLowerCase() === want) return v;
  }
  return undefined;
}

async function callFigma(
  sender: AuthenticatedSender,
  op: string,
  path: string,
  opts: {
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
    /** 2xx response carries no usable JSON (DELETE): return {} without parsing. */
    ignoreBody?: boolean;
    /** Code for HTTP 400 (default FIGMA_API_ERROR). */
    badRequestCode?: string;
  } = {},
): Promise<Record<string, unknown>> {
  const request: SenderRequest = {
    method: opts.method ?? "GET",
    url: path,
    headers:
      opts.body === undefined
        ? { Accept: "application/json" }
        : { Accept: "application/json", "Content-Type": "application/json" },
  };
  if (opts.body !== undefined) request.body = JSON.stringify(opts.body);
  const res = await sender.send(FIGMA_API_ROLE, request);
  const status = res.status;

  if (status === 429) {
    const retryAfter = header(res.headers, "retry-after");
    throw new ExtensionError(
      FigmaErrorCode.RATE_LIMITED,
      `Figma rate limit reached; retry after ${retryAfter ?? "unknown"}`,
      { status, retryAfter: retryAfter ?? null, path },
    );
  }
  if (status === 401 || status === 403) {
    throw new ExtensionError(FigmaErrorCode.AUTH_FAILED, `Figma ${op} error ${status}: request rejected.`, {
      status,
      path,
    });
  }
  if (status === 404) {
    throw new ExtensionError(FigmaErrorCode.NOT_FOUND, `Figma ${op} error 404: resource not found.`, {
      status,
      path,
    });
  }
  if (status < 200 || status >= 300) {
    throw new ExtensionError(
      status === 400 && opts.badRequestCode ? opts.badRequestCode : FigmaErrorCode.API_ERROR,
      `Figma ${op} error ${status}`,
      { status },
    );
  }
  if (opts.ignoreBody) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(res.body);
  } catch {
    throw new ExtensionError(FigmaErrorCode.API_ERROR, `Figma ${op} returned a non-JSON response`, { status });
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ExtensionError(FigmaErrorCode.API_ERROR, `Figma ${op} returned no object.`, { status, path });
  }
  return parsed as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// getFile
// ---------------------------------------------------------------------------

export type FigmaFile = {
  name: string;
  lastModified: string;
  version: string;
  document: Record<string, unknown>;
};

export async function getFile(
  fileKey: string,
  sender: AuthenticatedSender,
  depth?: number,
): Promise<FigmaFile> {
  const seg = fileKeySegment(fileKey, "getFile");
  const query = depth === undefined ? "" : `?depth=${positive(depth, "depth", "getFile")}`;
  const json = await callFigma(sender, "getFile", `/v1/files/${seg}${query}`);
  return {
    name: json["name"] as string,
    lastModified: json["lastModified"] as string,
    version: json["version"] as string,
    document: json["document"] as Record<string, unknown>,
  };
}

// ---------------------------------------------------------------------------
// getFileComments
// ---------------------------------------------------------------------------

export type FigmaComment = {
  id: string;
  message: string;
  user: { id: string; handle: string };
  created_at: string;
  resolved_at: string | null;
};

type WireComment = {
  id: string;
  message: string;
  user: { id: string; handle: string };
  created_at: string;
  resolved_at: string | null;
};

export async function getFileComments(
  fileKey: string,
  sender: AuthenticatedSender,
): Promise<FigmaComment[]> {
  const seg = fileKeySegment(fileKey, "getFileComments");
  const json = await callFigma(sender, "getFileComments", `/v1/files/${seg}/comments`);
  const comments = (json["comments"] ?? []) as WireComment[];
  return comments.map((c) => ({
    id: c.id,
    message: c.message,
    user: { id: c.user.id, handle: c.user.handle },
    created_at: c.created_at,
    resolved_at: c.resolved_at,
  }));
}

// ---------------------------------------------------------------------------
// getFileNodes  (GET /v1/files/{key}/nodes?ids=...)
// ---------------------------------------------------------------------------

/** Pure type ported from root B. */
export type FigmaNode = {
  id: string;
  name: string;
  type: string;
  children?: readonly FigmaNode[];
};

export async function getFileNodes(
  fileKey: string,
  nodeIds: readonly string[],
  sender: AuthenticatedSender,
  depth?: number,
): Promise<Record<string, { document: FigmaNode }>> {
  const seg = fileKeySegment(fileKey, "getFileNodes");
  const ids = nodeIdsParam(nodeIds, "getFileNodes");
  const path = `/v1/files/${seg}/nodes?ids=${ids}${depth === undefined ? "" : `&depth=${positive(depth, "depth", "getFileNodes")}`}`;
  const json = await callFigma(sender, "getFileNodes", path);
  const nodes = json["nodes"];
  if (nodes === null || typeof nodes !== "object" || Array.isArray(nodes)) {
    throw new ExtensionError(FigmaErrorCode.API_ERROR, "Figma getFileNodes returned no nodes object.", {
      status: 200,
      path,
    });
  }
  return nodes as Record<string, { document: FigmaNode }>;
}

// ---------------------------------------------------------------------------
// getImages  (GET /v1/images/{key}?ids=...&format=...&scale=...)
// ---------------------------------------------------------------------------

/** Pure types ported from root B. */
export type FigmaExportFormat = "png" | "jpg" | "svg" | "pdf";
export type FigmaImageResult = Record<string, string | null>; // nodeId -> image URL

const EXPORT_FORMATS: readonly string[] = ["png", "jpg", "svg", "pdf"];
const EXPORT_SCALES: readonly number[] = [1, 2, 3, 4];

export async function getImages(
  fileKey: string,
  nodeIds: readonly string[],
  format: FigmaExportFormat = "png",
  scale: 1 | 2 | 3 | 4 = 1,
  sender: AuthenticatedSender,
): Promise<FigmaImageResult> {
  const seg = fileKeySegment(fileKey, "getImages");
  const ids = nodeIdsParam(nodeIds, "getImages");
  if (!EXPORT_FORMATS.includes(format)) {
    throw invalid(`getImages: format must be one of ${EXPORT_FORMATS.join(", ")}.`);
  }
  if (!EXPORT_SCALES.includes(scale)) {
    throw invalid("getImages: scale must be 1, 2, 3 or 4.");
  }
  const path = `/v1/images/${seg}?ids=${ids}&format=${format}&scale=${scale}`;
  const json = await callFigma(sender, "getImages", path, {
    badRequestCode: FigmaErrorCode.EXPORT_INVALID,
  });
  if (json["err"]) {
    throw new ExtensionError(FigmaErrorCode.EXPORT_INVALID, "Figma image export error.", {
      status: 200,
      path,
    });
  }
  const images = json["images"];
  if (images === null || typeof images !== "object" || Array.isArray(images)) {
    throw new ExtensionError(FigmaErrorCode.API_ERROR, "Figma getImages returned no images object.", {
      status: 200,
      path,
    });
  }
  return images as FigmaImageResult;
}

// ---------------------------------------------------------------------------
// postComment  (POST /v1/files/{key}/comments)
// ---------------------------------------------------------------------------

export type FigmaCommentClientMeta = {
  node_id?: string;
  node_offset?: { x: number; y: number };
};

export async function postComment(
  fileKey: string,
  message: string,
  options: { client_meta?: FigmaCommentClientMeta } = {},
  sender: AuthenticatedSender,
): Promise<FigmaComment> {
  const seg = fileKeySegment(fileKey, "postComment");
  if (typeof message !== "string" || message.trim() === "") {
    throw invalid("postComment: message is required.");
  }
  const body: Record<string, unknown> = { message };
  if (options.client_meta) body["client_meta"] = options.client_meta;
  const path = `/v1/files/${seg}/comments`;
  const json = await callFigma(sender, "postComment", path, { method: "POST", body });
  const user = json["user"] as { id?: unknown; handle?: unknown } | null | undefined;
  if (typeof json["id"] !== "string" || user === null || typeof user !== "object") {
    throw new ExtensionError(FigmaErrorCode.API_ERROR, "Figma postComment returned no comment.", {
      status: 200,
      path,
    });
  }
  return {
    id: json["id"],
    message: json["message"] as string,
    user: { id: user.id as string, handle: user.handle as string },
    created_at: json["created_at"] as string,
    resolved_at: (json["resolved_at"] ?? null) as string | null,
  };
}

// ---------------------------------------------------------------------------
// deleteComment  (DELETE /v1/files/{key}/comments/{id})
// ---------------------------------------------------------------------------

export async function deleteComment(
  fileKey: string,
  commentId: string,
  sender: AuthenticatedSender,
): Promise<void> {
  const seg = fileKeySegment(fileKey, "deleteComment");
  const cid = idSegment(commentId, "commentId", "deleteComment");
  await callFigma(sender, "deleteComment", `/v1/files/${seg}/comments/${cid}`, {
    method: "DELETE",
    ignoreBody: true,
  });
}

// ---------------------------------------------------------------------------
// getVersions  (GET /v1/files/{key}/versions)
// ---------------------------------------------------------------------------

/** Pure type ported from root B. */
export type FigmaVersion = {
  id: string;
  created_at: string;
  label: string | null;
  description: string | null;
  user: { handle: string };
};

export async function getVersions(
  fileKey: string,
  sender: AuthenticatedSender,
  page: { page_size?: number; before?: number } = {},
): Promise<readonly FigmaVersion[]> {
  const seg = fileKeySegment(fileKey, "getVersions");
  const query: string[] = [];
  if (page.page_size !== undefined) query.push(`page_size=${positive(page.page_size, "page_size", "getVersions")}`);
  if (page.before !== undefined) query.push(`before=${positive(page.before, "before", "getVersions")}`);
  const json = await callFigma(sender, "getVersions", `/v1/files/${seg}/versions${query.length > 0 ? `?${query.join("&")}` : ""}`);
  const versions = (json["versions"] ?? []) as Array<{
    id: string;
    created_at: string;
    label?: string | null;
    description?: string | null;
    user: { handle: string };
  }>;
  return versions.map((v) => ({
    id: v.id,
    created_at: v.created_at,
    label: v.label ?? null,
    description: v.description ?? null,
    user: { handle: v.user.handle },
  }));
}

// ---------------------------------------------------------------------------
// getProjectFiles  (GET /v1/projects/{id}/files)
// ---------------------------------------------------------------------------

export type FigmaProjectFile = {
  key: string;
  name: string;
  thumbnail_url: string | null;
  last_modified: string | null;
};

export async function getProjectFiles(
  projectId: string,
  sender: AuthenticatedSender,
): Promise<readonly FigmaProjectFile[]> {
  const seg = idSegment(projectId, "projectId", "getProjectFiles");
  const json = await callFigma(sender, "getProjectFiles", `/v1/projects/${seg}/files`);
  const files = (json["files"] ?? []) as Array<Record<string, unknown>>;
  return files.map((f) => ({
    key: f["key"] as string,
    name: f["name"] as string,
    thumbnail_url: (f["thumbnail_url"] ?? f["thumbnailUrl"] ?? null) as string | null,
    last_modified: (f["last_modified"] ?? f["lastModified"] ?? null) as string | null,
  }));
}
