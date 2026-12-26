# Portable production image for Render Docker runtime and self-managed VPS hosts.
# Keep runtime and build stages on the same Bun major version.
FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM oven/bun:1 AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV BUN_RUNTIME_TRANSPILER_CACHE_PATH=/tmp/bun-cache

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist

EXPOSE 3000
USER bun
CMD ["bun", "server.ts"]
