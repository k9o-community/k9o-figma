/**
 * k9o-figma: credential-free webhook helpers.
 *
 * Only the payload normaliser lives here: it is wired to no entry point, and this extension holds no webhook secret and
 * verifies no signature.
 */

export type FigmaWebhookEvent = {
  eventType: "FILE_UPDATE" | "FILE_VERSION_UPDATE" | "FILE_COMMENT" | "LIBRARY_PUBLISH";
  fileKey: string;
  fileName: string;
  timestamp: string;
  triggeredBy: { id: string; handle: string };
  raw: Record<string, unknown>;
};

const ALLOWED_EVENT_TYPES: ReadonlyArray<FigmaWebhookEvent["eventType"]> = [
  "FILE_UPDATE", "FILE_VERSION_UPDATE", "FILE_COMMENT", "LIBRARY_PUBLISH",
];

export function normaliseWebhookEvent(payload: unknown): FigmaWebhookEvent {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("normaliseWebhookEvent: payload is not an object.");
  }
  const obj = payload as Record<string, unknown>;
  const eventType = String(obj["event_type"] ?? "");
  if (!ALLOWED_EVENT_TYPES.includes(eventType as FigmaWebhookEvent["eventType"])) {
    throw new Error(`Unknown Figma event_type: '${eventType}'`);
  }
  const fileKey = String(obj["file_key"] ?? "");
  if (fileKey.length === 0) throw new Error("normaliseWebhookEvent: file_key missing.");
  const triggeredByRaw = obj["triggered_by"] as { id?: string; handle?: string } | undefined;
  return {
    eventType: eventType as FigmaWebhookEvent["eventType"],
    fileKey,
    fileName: String(obj["file_name"] ?? ""),
    timestamp: String(obj["timestamp"] ?? new Date().toISOString()),
    triggeredBy: {
      id: String(triggeredByRaw?.id ?? "unknown"),
      handle: String(triggeredByRaw?.handle ?? "unknown"),
    },
    raw: obj,
  };
}
