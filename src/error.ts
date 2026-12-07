/**
 * ExtensionError: typed error envelope.
 *
 * Extension-emitted errors carry a typed `<SLUG_SCREAMING>_*` code. Gateway
 * substrate errors use the `K9O_*` prefix (the extension does not emit those).
 * ExtensionError extends Error and preserves the message, so
 * `.rejects.toThrow("<message>")` continues to work.
 */

export class ExtensionError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? code);
    this.name = "ExtensionError";
  }
}

/** FIGMA_* codes emitted by this package. */
export const FigmaErrorCode = {
  VALIDATION_ERROR: "FIGMA_VALIDATION_ERROR",
  AUTH_FAILED: "FIGMA_AUTH_FAILED",
  NOT_FOUND: "FIGMA_NOT_FOUND",
  RATE_LIMITED: "FIGMA_RATE_LIMITED",
  API_ERROR: "FIGMA_API_ERROR",
  EXPORT_INVALID: "FIGMA_EXPORT_INVALID",
} as const;
