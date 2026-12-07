# Figma usage guide

## Bind the credential

1. Install the extension.
2. In the install's credential settings, bind `figma-api`: `https://api.figma.com`, optionally with the path prefix `/v1/`, with the credential header set to `x-figma-token`.
3. Enter the credential: a bearer-shaped secret (a Figma personal access token) carried in the `x-figma-token` header, which the operator sets as `credentialHeader` when binding.

A path prefix narrows the calls the binding admits; a call outside it is refused with `K9O_ACCESS_DENIED`.

## Call it

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const figma = k9o.extensions.get("figma");
```

### Read a file

```ts
await figma.files.get({ pathParam: { fileKey: "<file-key>" }, query: { depth: 2 } });
```

### Read nodes

```ts
await figma.files.nodes({ pathParam: { fileKey: "<file-key>" }, query: { ids: "1:2,1:3" } });
```

### Export images

```ts
await figma.files.images({ pathParam: { fileKey: "<file-key>" }, query: { ids: "1:2", format: "svg" } });
```

### List comments

```ts
await figma.files.comments({ pathParam: { fileKey: "<file-key>" } });
```

### Post a comment

```ts
await figma.comments.create({ pathParam: { fileKey: "<file-key>" }, body: { message: "Ready for review." } });
```

### Delete a comment

```ts
await figma.comments.delete({ pathParam: { fileKey: "<file-key>", commentId: "<comment-id>" } });
```

### List versions

```ts
await figma.versions.list({ pathParam: { fileKey: "<file-key>" }, query: { page_size: 20 } });
```

### List project files

```ts
await figma.projects.files({ pathParam: { projectId: "<project-id>" } });
```

## Limits

One call carries at most 512 KiB. `files.get` reads to depth 1 unless `depth` says otherwise; read deeper parts with `files.nodes`; page versions with `page_size` and `before`. A request or an answer is at most 512 KiB, a call lasts at most 30 seconds and redirects are not followed.

## More operations

| Operation | Route | Platform SDK | curl |
|---|---|---|---|
| `files.nodes` | `GET /files/{file_key}/nodes` | see above | [curl](snippets/illustrative/files-nodes.sh) |
| `files.images` | `GET /files/{file_key}/images` | see above | [curl](snippets/illustrative/files-images.sh) |
| `files.comments` | `GET /files/{file_key}/comments` | see above | [curl](snippets/illustrative/files-comments.sh) |
| `comments.create` | `POST /files/{file_key}/comments` | see above | [curl](snippets/illustrative/comments-create.sh) |
| `comments.delete` | `DELETE /files/{file_key}/comments/{comment_id}` | see above | [curl](snippets/illustrative/comments-delete.sh) |
| `versions.list` | `GET /files/{file_key}/versions` | see above | [curl](snippets/illustrative/versions-list.sh) |
| `projects.files` | `GET /projects/{project_id}/files` | see above | [curl](snippets/illustrative/projects-files.sh) |
