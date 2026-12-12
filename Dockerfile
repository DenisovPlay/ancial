# syntax=docker/dockerfile:1
# Multistage Dockerfile for Next.js App (amd64 deployment)
# Uses Next.js output: 'standalone' for minimal production image

# Одна стадия «зависимости + сборка»: node_modules не копируется между стадиями (это занимало до 5 минут).
# Порядок слоёв важен для кэша: пока не менялись package.json/package-lock.json, apk и npm ci берутся из кэша,
# а при любом изменении кода пересобирается только COPY . . и next build.
FROM node:22-alpine AS builder
# python3/make/g++ — на случай нативных модулей; слой кэшируется, на скорость обычной сборки не влияет.
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

COPY package.json ./
COPY package-lock.json* ./

# Кэш npm между сборками (BuildKit): при смене package-lock скачивается только разница.
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund

COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Кэш компиляции Next между сборками (привязан к версии Next, чтобы при апгрейде не тянуть старый .next/cache).
RUN --mount=type=cache,id=next-cache-16.5,target=/app/.next/cache npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# standalone output: самодостаточный сервер с минимальными зависимостями
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
