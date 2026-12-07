/** The routes. Each is one Figma call and answers a closed set of fields. */
import { deleteComment, getFile, getFileComments, getFileNodes, getImages, getProjectFiles, getVersions, postComment, type FigmaCommentClientMeta, type FigmaExportFormat } from "./outbound.ts";
import { bodyOf, queryOf, type Route } from "./serve.ts";

type Req = Parameters<Route["run"]>[0];
const num = (req: Req, name: string): number | undefined => {
  const v = queryOf(req, name);
  return v === undefined ? undefined : /^[0-9]+$/.test(v) ? Number(v) : Number.NaN;
};
const ids = (req: Req): string[] => queryOf(req, "ids")?.split(",") ?? [];
const fileKey = (req: Req): string => req.params["file_key"]!;

export const ROUTES: readonly Route[] = [
  // `depth` defaults to 1 (the pages), so a large file stays under the size one call carries.
  { method: "GET", path: "/files/:file_key", operation: "files.get", run: (req, send) => getFile(fileKey(req), send, num(req, "depth") ?? 1) },
  { method: "GET", path: "/files/:file_key/nodes", operation: "files.nodes", run: async (req, send) => ({ nodes: await getFileNodes(fileKey(req), ids(req), send, num(req, "depth")) }) },
  {
    method: "GET",
    path: "/files/:file_key/images",
    operation: "files.images",
    run: async (req, send) => ({
      images: await getImages(fileKey(req), ids(req), (queryOf(req, "format") ?? "png") as FigmaExportFormat, (num(req, "scale") ?? 1) as 1, send),
    }),
  },
  { method: "GET", path: "/files/:file_key/comments", operation: "files.comments", run: async (req, send) => ({ comments: await getFileComments(fileKey(req), send) }) },
  {
    method: "POST",
    path: "/files/:file_key/comments",
    operation: "comments.create",
    run: (req, send) => {
      const b = bodyOf(req);
      const meta = b["client_meta"] as FigmaCommentClientMeta | undefined;
      return postComment(fileKey(req), b["message"] as string, meta === undefined ? {} : { client_meta: meta }, send);
    },
  },
  {
    method: "DELETE",
    path: "/files/:file_key/comments/:comment_id",
    operation: "comments.delete",
    run: async (req, send) => {
      await deleteComment(fileKey(req), req.params["comment_id"]!, send);
      return { deleted: true };
    },
  },
  {
    method: "GET",
    path: "/files/:file_key/versions",
    operation: "versions.list",
    run: async (req, send) => {
      const size = num(req, "page_size");
      const before = num(req, "before");
      return { versions: await getVersions(fileKey(req), send, { ...(size !== undefined ? { page_size: size } : {}), ...(before !== undefined ? { before } : {}) }) };
    },
  },
  { method: "GET", path: "/projects/:project_id/files", operation: "projects.files", run: async (req, send) => ({ files: await getProjectFiles(req.params["project_id"]!, send) }) },
];
