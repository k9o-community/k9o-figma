# Figma API reference

Base: `<gateway-url>/@<project-slug>/extensions/figma/api`. Auth: an operator token with the project role PROJECT_ADMIN.

## files.get

`GET /files/:file_key`

Reads a file to the given depth.

| Query field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `depth` | integer | no | Default 1 |

Answer: `name`, `lastModified`, `version`, `document`.

## files.nodes

`GET /files/:file_key/nodes`

Reads chosen nodes of a file.

| Query field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ids` | string | yes | Comma-separated node ids |
| `depth` | integer | no | Levels below each node |

Answer: `nodes`.

## files.images

`GET /files/:file_key/images`

Exports nodes and answers an image address per node.

| Query field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ids` | string | yes | Comma-separated node ids |
| `format` | string | no | `png` (default), `jpg`, `svg`, `pdf` |
| `scale` | integer | no | 1 to 4, default 1 |

Answer: `images`.

## files.comments

`GET /files/:file_key/comments`

Lists the comments of a file.

Answer: `comments`.

## comments.create

`POST /files/:file_key/comments`

Posts one comment.

| Body field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `message` | string | yes | Comment text |
| `client_meta` | object | no | Figma's pin position |

Answer: `id`, `message`, `user`, `created_at`, `resolved_at`.

## comments.delete

`DELETE /files/:file_key/comments/:comment_id`

Deletes one comment.

Answer: `deleted`.

## versions.list

`GET /files/:file_key/versions`

Lists one page of file versions.

| Query field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `page_size` | integer | no | Versions in the page |
| `before` | integer | no | Version id to page before |

Answer: `versions`.

## projects.files

`GET /projects/:project_id/files`

Lists the files of a project.

Answer: `files`.

## Errors

Errors have the form `{ "error": { "code", "message", "context" } }`. No vendor response body is passed on.

| Code | Status | Meaning |
| --- | --- | --- |
| `FIGMA_VALIDATION_ERROR` | 400 | A field is missing or outside its rule. Nothing was sent. |
| `FIGMA_EXPORT_INVALID` | 400 | Figma refused the image export. |
| `K9O_ACCESS_DENIED` | 403 | The platform refused the request for the bound credential. |
| `FIGMA_NOT_FOUND` | 404 | Figma has no such resource. |
| `K9O_STATE_CONFLICT` | 409 | Reason `credential_not_bound`: no credential is bound. |
| `FIGMA_TOO_LARGE` | 413 | The request or the answer is over what one call carries. |
| `K9O_RATE_LIMITED` | 429 | The platform's limit on sends is reached. |
| `FIGMA_AUTH_FAILED` | 502 | Figma refused the bound credential. |
| `FIGMA_API_ERROR` | 502 | Figma answered with an error; `context.status` holds the status. |
| `K9O_UPSTREAM_UNAVAILABLE` | 502 | Figma could not be reached. |
| `FIGMA_RATE_LIMITED` | 503 | Figma's rate limit was reached. |
