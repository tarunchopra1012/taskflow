# Stage 1 — Build
FROM node:22-alpine AS builder
WORKDIR /workspace

# Copy package files first — Docker layer caches node_modules if no package changes
COPY package*.json ./
RUN npm ci --prefer-offline

# Copy full workspace
COPY . .

# Build only the auth-service (NX targeted build)
RUN npx nx build auth-service --configuration=production

# Stage 2 — Runtime (minimal image)
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

# Copy only the built output and its generated package.json
COPY --from=builder /workspace/dist/apps/auth-service ./
RUN npm ci --omit=dev --prefer-offline

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3001/health || exit 1

CMD ["node", "main.js"]
