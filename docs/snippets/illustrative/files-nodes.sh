# Illustrative: shows the shape of the call. Replace the placeholders for your project.

# Read nodes.
curl -X GET "<gateway-url>/@<project-slug>/extensions/figma/api/files/<file-key>/nodes?ids=<ids>" \
  -H "Authorization: Bearer <operator-token>"
