// Illustrative: shows the shape of the call. Replace the placeholders for your project.
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const figma = k9o.extensions.get("figma");

try {
  console.log(await figma.files.get({ pathParam: { fileKey: "<file-key>" }, query: { depth: 2 } }));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
}
