# Illustrative: shows the shape of the call. Replace the placeholders for your project.

# Export images.
curl -X GET "<gateway-url>/@<project-slug>/extensions/figma/api/files/<file-key>/images?ids=<ids>" \
  -H "Authorization: Bearer <operator-token>"
