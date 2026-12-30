FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
FROM base AS build
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci
COPY public public
COPY src src
COPY index.html ./
RUN npm run build

FROM base
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/* \
 && npm ci --omit=dev && npm cache clean --force \
 && mkdir /app/storage && chown node:node /app/storage
COPY --from=build /app/dist dist
COPY data data
COPY server server
COPY src/*.js src/flags.json src/
RUN chmod -R a+rX package*.json dist data server src
USER node
ENV NODE_ENV=production SECURE_COOKIE=0 PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server/index.js"]
