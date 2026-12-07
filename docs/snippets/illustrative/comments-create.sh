# Illustrative: shows the shape of the call. Replace the placeholders for your project.

# Post a comment.
curl -X POST "<gateway-url>/@<project-slug>/extensions/figma/api/files/<file-key>/comments" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
  "message": "<message>"
}'
