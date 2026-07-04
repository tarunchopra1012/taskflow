# Stage 1 — Build
FROM node:22-alpine AS builder
WORKDIR /workspace

COPY package*.json ./
RUN npm ci --prefer-offline

COPY . .

RUN npx nx build users-service --configuration=production

# Stage 2 — Runtime (minimal image)
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /workspace/dist/apps/users-service ./
RUN npm ci --omit=dev --prefer-offline

EXPOSE 3003

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3003/users || exit 1

CMD ["node", "main.js"]
