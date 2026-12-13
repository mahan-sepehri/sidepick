# Used by Glama (glama.ai) to start the MCP server and list its tools.
# Sidepick itself runs from the VS Code / Cursor extension; the browser tools
# need its engine and Chrome on your machine, which this image does not have.
FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY mcp ./mcp
COPY daemon ./daemon
CMD ["node", "mcp/server.js"]
