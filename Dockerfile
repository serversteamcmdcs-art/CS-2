FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir -p data && chown node:node data
COPY --from=build /app/dist ./dist
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "dist/server.mjs", "--production"]
