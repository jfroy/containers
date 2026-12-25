# syntax=docker/dockerfile:1

ARG VERSION
FROM ghcr.io/connorgallopo/tracearr:${VERSION} AS upstream

FROM upstream AS patched
USER root
# hadolint ignore=DL3018
RUN apk add --no-cache patch
USER tracearr
WORKDIR /app/apps/server/dist
RUN --mount=type=bind,source=scripts,target=/patches \
    patch --batch --forward --fuzz=0 -p0 < /patches/silo-peer-geo.patch && \
    node --check jobs/poller/processor.js && node --check services/geoip.js

USER root
WORKDIR /app/apps/web/dist
RUN --mount=type=bind,source=scripts,target=/patches \
    mkdir -p /web-update/assets && node /patches/patch-web.mjs

FROM upstream
COPY --from=patched --chown=tracearr:nodejs /web-update/ /app/apps/web/dist/
COPY --from=patched --chown=tracearr:nodejs /app/apps/server/dist/routes/sessions/index.js /app/apps/server/dist/routes/sessions/
COPY --from=patched --chown=tracearr:nodejs /app/apps/server/dist/jobs/poller/processor.js /app/apps/server/dist/jobs/poller/
COPY --from=patched --chown=tracearr:nodejs /app/apps/server/dist/services/geoip.js /app/apps/server/dist/services/
COPY --chown=tracearr:nodejs scripts/siloPeerGeo.js /app/apps/server/dist/services/
RUN node --check apps/server/dist/services/siloPeerGeo.js
