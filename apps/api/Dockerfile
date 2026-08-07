FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/package.json
COPY packages/agent-contracts/package.json packages/agent-contracts/package.json
COPY packages/ai-gateway/package.json packages/ai-gateway/package.json
RUN npm install --workspace=apps/api --include-workspace-root
COPY . .
RUN npm run build --workspace=packages/agent-contracts \
 && npm run build --workspace=packages/ai-gateway \
 && npm run build --workspace=apps/api
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
