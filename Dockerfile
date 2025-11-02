# ---- Base image ----
FROM node:22-alpine AS base

# ---- Dependencies stage ----
FROM base AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat curl mongodb-tools
# APP_DIR allows you to change project root without editing Dockerfile
ARG APP_DIR=src
# Copy only package files from the app dir (your package.json is under ./src)
COPY ${APP_DIR}/package.json ${APP_DIR}/package-lock.json* ./
# Install production deps
RUN npm ci --only=production && npm cache clean --force

# ---- Runtime stage ----
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
# Non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S app -u 1001
RUN apk add --no-cache mongodb-tools curl

# Bring in deps
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./package.json

# Copy the actual application source from ./src into image
ARG APP_DIR=src
COPY ${APP_DIR}/ ./

# Create writable dirs and set ownership
RUN mkdir -p logs backups uploads && chown -R app:nodejs /app

USER app
EXPOSE 8000

# Healthcheck (tweak path/port if your app differs)
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8000/api/v1/health || exit 1

STOPSIGNAL SIGTERM
CMD ["node", "index.js"]
