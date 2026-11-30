# Stage 1: Build React SPA
FROM node:22-alpine AS web-builder
WORKDIR /app/web
COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web/ ./
RUN npm run build

# Stage 2: Build static Go binary with embedded SPA
FROM golang:1.26-alpine AS go-builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web-builder /app/web/dist ./web/dist
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /hardware-weather ./cmd/hardware-weather

# Stage 3: Minimal runtime
FROM alpine:3.21
RUN apk add --no-cache smartmontools nethogs ca-certificates wget
COPY --from=go-builder /hardware-weather /usr/local/bin/hardware-weather
ENV PORT=8100 \
    DB_PATH=/data/hardware-weather.db \
    RETENTION_DAYS=30 \
    HOST_PROC=/host/proc \
    HOST_SYS=/host/sys
EXPOSE 8100
ENTRYPOINT ["/usr/local/bin/hardware-weather"]
