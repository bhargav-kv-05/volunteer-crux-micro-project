# syntax=docker/dockerfile:1

FROM node:24.22.3-slim AS builder
WORKDIR /app

# Install full dependencies (including devDependencies for server TypeScript compilation)
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source
COPY . .

# Optional build-time Socket URL (falls back to same-origin auto-discovery if unset)
ARG NEXT_PUBLIC_SOCKET_URL
ENV NEXT_PUBLIC_SOCKET_URL=$NEXT_PUBLIC_SOCKET_URL
ENV NEXT_TELEMETRY_DISABLED=1

# Build Next.js production bundle and compile custom server.ts -> dist/server.js
RUN npm run build

FROM node:24.22.3-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8000

# Install production dependencies only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy build artifacts and static assets with ownership for the non-root node user
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/next.config.mjs ./next.config.mjs

USER node

EXPOSE 8000

CMD ["node", "dist/server.js"]
