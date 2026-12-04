# ---------- Stage 1: build the static SPA ----------
FROM node:20-alpine AS build
WORKDIR /app

# No lockfile is committed, so `npm install` (not `npm ci`). Versions are pinned exactly in package.json.
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .

# Optional, demo-only cloud STT key. Empty by default, so the build works with no .env.
# WARNING: VITE_* values are baked into the public JS bundle. Never put a real production key here.
ARG VITE_OPENAI_API_KEY=""
ARG VITE_STT_ENDPOINT="https://api.openai.com/v1/audio/transcriptions"
ENV VITE_OPENAI_API_KEY=${VITE_OPENAI_API_KEY}
ENV VITE_STT_ENDPOINT=${VITE_STT_ENDPOINT}

RUN npm run build

# ---------- Stage 2: serve with nginx ----------
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
