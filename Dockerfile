# syntax=docker/dockerfile:1

# ---------- 依赖安装 ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- 静态构建 ----------
FROM node:22-alpine AS builder
WORKDIR /app

ARG NEXT_PUBLIC_BASE_PATH=/jifen
ARG NEXT_PUBLIC_APP_VERSION=20261154.008
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NEXT_PUBLIC_APP_VERSION=$NEXT_PUBLIC_APP_VERSION
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- 运行：纯静态，Nginx 只读托管 ----------
FROM nginx:1.27-alpine AS runner

ENV TZ=Asia/Shanghai

COPY --from=builder /app/out /usr/share/nginx/html/jifen
COPY deploy/nginx-jifen-static.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
