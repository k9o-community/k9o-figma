/** Public surface: the outbound operations, the sender types, the error types and the (unwired) webhook normaliser. */

export { normaliseWebhookEvent, type FigmaWebhookEvent } from "./webhook.ts";

export {
  getFile,
  getFileComments,
  getFileNodes,
  getImages,
  postComment,
  deleteComment,
  getVersions,
  getProjectFiles,
  FIGMA_API_ROLE,
  type FigmaFile,
  type FigmaComment,
  type FigmaNode,
  type FigmaVersion,
  type FigmaImageResult,
  type FigmaExportFormat,
  type FigmaCommentClientMeta,
  type FigmaProjectFile,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "./outbound.ts";
export { ExtensionError, FigmaErrorCode } from "./error.ts";
