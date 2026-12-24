FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci
COPY tsconfig.json vite.config.ts ./
COPY server ./server
COPY test ./test
COPY web ./web
RUN npm run build

FROM --platform=$BUILDPLATFORM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/dev-huiya/file-share" \
      org.opencontainers.image.description="Self-hosted file and text sharing between phone and PC" \
      org.opencontainers.image.licenses="AGPL-3.0-only"
RUN apk add --no-cache su-exec
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json LICENSE ./
COPY server ./server
COPY docker-entrypoint.sh /usr/local/bin/
COPY --from=web /app/dist ./dist
# docker compose exec file-share reset-password
RUN printf '#!/bin/sh\nexec docker-entrypoint.sh node /app/server/reset-password.ts\n' > /usr/local/bin/reset-password \
 && chmod +x /usr/local/bin/docker-entrypoint.sh /usr/local/bin/reset-password
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
ENV NODE_ENV=production DATA_DIR=/data PORT=8080 PUID=1000 PGID=1000
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:$PORT/api/health || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/index.ts"]
