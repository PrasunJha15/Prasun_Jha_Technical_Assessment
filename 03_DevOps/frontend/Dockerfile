# syntax=docker/dockerfile:1

# Stage 1: Install frontend dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

# Stage 2: Build static production bundle
FROM deps AS builder
ARG VITE_API_BASE=""
ENV VITE_API_BASE=${VITE_API_BASE}
COPY index.html vite.config.js ./
COPY src ./src
RUN npm run build

# Stage 3: Unprivileged Nginx runtime serving static assets + API proxy
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
USER root
RUN apk upgrade --no-cache
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder --chown=nginx:nginx /app/dist /usr/share/nginx/html

USER nginx
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
