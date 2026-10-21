# ---------------------------------------------------------------------------
# TuitionBondhu production image
#
# The image contains the compiled API and the compiled web application. The
# API serves the web application in production, so a single container is
# enough for a small deployment. PostgreSQL runs as its own service (see
# docker-compose.yml).
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV NODE_ENV=production
WORKDIR /app

# Dependencies are installed in their own layer so a source change does not
# reinstall them.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --omit=dev --ignore-scripts || npm ci --omit=dev

FROM deps AS build
ENV NODE_ENV=development
COPY . .
RUN npm ci --ignore-scripts
RUN npx prisma generate --schema prisma/schema.prisma
RUN npm run build -w @tuitionbondhu/api && npm run build -w @tuitionbondhu/web

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=4000

# The runtime user does not own the installation.
RUN groupadd --system --gid 1001 tuitionbondhu \
  && useradd --system --uid 1001 --gid tuitionbondhu tuitionbondhu

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/package.json ./apps/web/package.json
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/scripts ./scripts

# Uploaded logos and photos live here. Mount a volume on this path.
RUN mkdir -p /app/storage && chown -R tuitionbondhu:tuitionbondhu /app/storage
VOLUME ["/app/storage"]

USER tuitionbondhu
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
