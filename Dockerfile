# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
# Cache the Korean-English model in the image. The server can retry on first use.
COPY src/lib/album-translation.ts ./src/lib/
RUN node --import tsx -e "require('./src/lib/album-translation.ts').prepareAlbumTranslator()" \
  || echo "Album translation model will be downloaded on first use"

FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Must be production during next build. A host/Railway NODE_ENV=development
# makes React resolve inconsistently and crashes prerender of /_global-error.
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS=--max-old-space-size=4096
ENV UPLOAD_ROOT=/tmp/build-uploads
# Prisma requires DATABASE_URL at build; runtime Railway var overrides this.
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"
# package.json build already runs prisma generate
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV UPLOAD_ROOT=/data
RUN apt-get update -y && apt-get install -y --no-install-recommends \
    openssl ca-certificates libreoffice-writer-nogui poppler-utils fonts-noto-cjk fonts-liberation2 \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src/data ./src/data
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json

RUN chmod +x ./scripts/railway-start.sh

# Run as root so Railway volume at /data is writable, then start app
EXPOSE 3700
CMD ["./scripts/railway-start.sh"]
