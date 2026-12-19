# Stage 1: Install & build monolith (server + client)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY server/package.json server/tsconfig.json ./server/
COPY client/package.json client/tsconfig.json ./client/

RUN npm ci

COPY server/src ./server/src
COPY client/index.html client/vite.config.ts ./client/
COPY client/src ./client/src

RUN npm run build

# Stage 2: Production runtime
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --omit=dev

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD sh -c 'wget -qO- "http://localhost:${PORT:-5000}/api/health" || exit 1'

CMD ["node", "server/dist/index.js"]
