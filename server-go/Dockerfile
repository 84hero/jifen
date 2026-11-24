# syntax=docker/dockerfile:1

FROM golang:1.24-alpine AS build
WORKDIR /src

ENV CGO_ENABLED=0 \
    GOPROXY=https://goproxy.cn,direct \
    GOTOOLCHAIN=local

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN go build -trimpath -ldflags="-s -w" -o /out/family-points-api .

FROM alpine:3.20

RUN apk add --no-cache ca-certificates tzdata

WORKDIR /app
COPY --from=build /out/family-points-api /app/family-points-api

ENV PORT=8080 \
    DB_PATH=/app/data/family.db \
    TZ=Asia/Shanghai \
    APP_VERSION=20261154.007

EXPOSE 8080
USER 1000:1000

CMD ["/app/family-points-api"]
