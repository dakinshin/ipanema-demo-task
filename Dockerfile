FROM node:22-alpine

WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
ARG DATABASE_URL="postgresql://booking_app:build_only@db:5432/booking?schema=public"
ENV DATABASE_URL=$DATABASE_URL
RUN pnpm db:generate && pnpm build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "pnpm db:deploy && pnpm start"]
