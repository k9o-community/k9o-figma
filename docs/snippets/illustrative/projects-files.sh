# Illustrative: shows the shape of the call. Replace the placeholders for your project.

# List project files.
curl -X GET "<gateway-url>/@<project-slug>/extensions/figma/api/projects/<project-id>/files" \
  -H "Authorization: Bearer <operator-token>"
