# Figma connector

Reads Figma files, nodes, versions and project files, exports images and manages file comments. The operator binds the token; the platform sends each call and the extension never holds it.

## How it works

Each route is one Figma request that Kilimanjaro sends for the extension. The operator binds the `figma-api` role at install: the origin (`https://api.figma.com`, optionally with the path prefix `/v1/`, with the credential header set to `x-figma-token`) and the credential, a bearer-shaped secret (a Figma personal access token) carried in the `x-figma-token` header, which the operator sets as `credentialHeader` when binding. The extension names only a path; it never sees, stores or sets the credential. Every route needs a signed-in operator with the project role PROJECT_ADMIN, and each call writes one audit event (`extensions.figma.outbound_call`) holding the operation, the outcome and a byte count.

## Routes

| Method and path | SDK | Does |
| --- | --- | --- |
| `GET /files/:file_key` | `files.get` | Read a file |
| `GET /files/:file_key/nodes` | `files.nodes` | Read nodes |
| `GET /files/:file_key/images` | `files.images` | Export images |
| `GET /files/:file_key/comments` | `files.comments` | List comments |
| `POST /files/:file_key/comments` | `comments.create` | Post a comment |
| `DELETE /files/:file_key/comments/:comment_id` | `comments.delete` | Delete a comment |
| `GET /files/:file_key/versions` | `versions.list` | List versions |
| `GET /projects/:project_id/files` | `projects.files` | List project files |

One call carries at most 512 KiB. `files.get` reads to depth 1 unless `depth` says otherwise; read deeper parts with `files.nodes`; page versions with `page_size` and `before`.

## More

- [Usage guide](./usage-guide.md)
- [API reference](./api-reference.md)
