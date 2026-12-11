FROM docker.io/library/node:24.23.0-bookworm-slim AS verifier

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git openjdk-17-jre-headless python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/eeh
RUN npm install --global --no-audit --no-fund --cache /tmp/eeh-npm typescript@6.0.3 \
    && npm install --no-audit --no-fund --cache /tmp/eeh-npm --save-exact fast-check@4.8.0 \
    && rm -rf /tmp/eeh-npm \
    && ln -s /opt/eeh/node_modules /node_modules \
    && python3 -m venv /opt/eeh/python \
    && /opt/eeh/python/bin/pip install --no-cache-dir hypothesis==6.150.3 sortedcontainers==2.4.0 \
    && curl --fail --location --silent --show-error https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar --output /opt/eeh/tla2tools.jar \
    && printf "%s  %s\n" 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88 /opt/eeh/tla2tools.jar | sha256sum --check \
    && mkdir -p /sandbox/home /workspace /input /transport
ENV PATH="/opt/eeh/python/bin:/usr/local/bin:/usr/bin:/bin" \
    PYTHONDONTWRITEBYTECODE="1" \
    HYPOTHESIS_STORAGE_DIRECTORY="/tmp/hypothesis"
COPY toolchain-probe.mjs /opt/eeh/
USER 65532:65532

FROM verifier AS codex-worker
USER root
RUN npm install --global --no-audit --no-fund --cache /tmp/eeh-npm @openai/codex@0.175.0 \
    && rm -rf /tmp/eeh-npm
COPY agent-entry.mjs isolation-canary.mjs /opt/eeh/
USER 65532:65532
