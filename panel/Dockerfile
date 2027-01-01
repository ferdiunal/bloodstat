# The panel as an image. It shows the panel at /panel, and passes everything else on to your Bloodstat.
#
#   docker build -t bloodstat-panel panel
#   docker run -p 8080:8080 -e BLOODSTAT_URL=http://10.0.0.5:7777 bloodstat-panel
#
# compose.yaml starts it together with a Bloodstat.

# What is made here is the same for every kind of computer, so it is made on the one that builds.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /panel
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# serve.mjs needs nothing but Node.
FROM node:22-alpine
WORKDIR /panel
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 BLOODSTAT_URL=http://bloodstat:7777
COPY --from=build /panel/dist ./dist
COPY serve.mjs ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD wget -qO /dev/null "http://127.0.0.1:$PORT/panel/" || exit 1
CMD ["node", "serve.mjs"]
