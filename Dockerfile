# Build stage
FROM docker.m.daocloud.io/library/node:22-alpine AS builder

WORKDIR /app

COPY . .

RUN cd ws-bento-sdk && npm ci
RUN cd slides && npm ci && npm run build

# Serve stage
FROM docker.m.daocloud.io/library/nginx:stable-alpine

COPY --from=builder /app/slides/dist/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
