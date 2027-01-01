# Bloodstat for many tenants: server.mjs in front, and the released program behind it.
#
#   docker build -t bloodstat-tenants tenants
#   docker run -p 7777:7777 -v bloodstat:/data -e TENANTS_KEY=$(openssl rand -hex 32) bloodstat-tenants
#
# compose.yaml starts it together with the panel.
FROM alpine:3 AS get
# The same version as in ../Dockerfile.
ARG VERSION=0.4.0
WORKDIR /get
RUN name=bloodstat-linux-$([ "$(uname -m)" = aarch64 ] && echo arm64 || echo x64) && from=https://github.com/ogentoai/bloodstat/releases/download/v$VERSION && \
    wget -q "$from/$name.tar.gz" "$from/SHA256SUMS" && grep " $name.tar.gz\$" SHA256SUMS | sha256sum -c && tar xzf "$name.tar.gz" --strip-components=1

FROM node:22-slim
COPY --from=get /get/bloodstat /usr/local/bin/bloodstat
# To know a Postgres by its certificate.
COPY --from=get /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
# The same number as in Bloodstat's own image, so that this one can go on with its volume.
RUN useradd --system --uid 999 --home-dir /data --create-home bloodstat
WORKDIR /app
COPY server.mjs fleet.mjs ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=7777 BLOODSTAT_DATA=/data
USER bloodstat
VOLUME /data
EXPOSE 7777
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.mjs"]
