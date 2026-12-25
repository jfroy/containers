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

FROM upstream
COPY --from=patched --chown=tracearr:nodejs /app/apps/server/dist/jobs/poller/processor.js /app/apps/server/dist/jobs/poller/
COPY --from=patched --chown=tracearr:nodejs /app/apps/server/dist/services/geoip.js /app/apps/server/dist/services/
COPY --chown=tracearr:nodejs scripts/siloPeerGeo.js /app/apps/server/dist/services/
RUN node --check apps/server/dist/services/siloPeerGeo.js
