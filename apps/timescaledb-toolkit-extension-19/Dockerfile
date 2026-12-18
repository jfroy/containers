# syntax=docker/dockerfile:1

ARG BASE=ghcr.io/cloudnative-pg/postgresql:19-minimal-trixie
FROM $BASE AS builder

ARG PG_MAJOR
ARG EXT_VERSION

USER 0

RUN apt-get update && \
    apt-get install -y --no-install-recommends wget gpg && \
    wget -qO /tmp/timescaledb.gpg https://packagecloud.io/timescale/timescaledb/gpgkey && \
    gpg --dearmor < /tmp/timescaledb.gpg > /usr/share/keyrings/timescaledb-archive-keyring.gpg && \
    echo "deb [signed-by=/usr/share/keyrings/timescaledb-archive-keyring.gpg] https://packagecloud.io/timescale/timescaledb/debian/ trixie main" > /etc/apt/sources.list.d/timescaledb.list && \
    apt-get update && \
    apt-get install -y --no-install-recommends "timescaledb-toolkit-postgresql-${PG_MAJOR}=1:${EXT_VERSION}~*"

FROM scratch
ARG PG_MAJOR

# Licenses
COPY --from=builder /usr/share/doc/timescaledb-toolkit-postgresql-${PG_MAJOR}/ /licenses/timescaledb-toolkit-postgresql-${PG_MAJOR}/

# Libraries
COPY --from=builder /usr/lib/postgresql/${PG_MAJOR}/lib/timescaledb_toolkit* /lib/

# Share
COPY --from=builder /usr/share/postgresql/${PG_MAJOR}/extension/timescaledb_toolkit* /share/extension/

USER 65532:65532
