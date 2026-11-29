# ABUD Server image (CPU). For in-process transformers on an NVIDIA GPU build with
#   --build-arg TORCH_INDEX=https://download.pytorch.org/whl/cu124
# vLLM runs in its own official container (see docker-compose.yml, profile "gpu").
FROM python:3.12-slim

ARG EXTRAS=""
ARG TORCH_INDEX=https://download.pytorch.org/whl/cpu
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    ABUD_HOST=0.0.0.0 ABUD_PORT=8765 ABUD_DATA_DIR=/data HF_HOME=/models HF_HUB_DISABLE_TELEMETRY=1

RUN useradd --create-home --uid 10001 abud && mkdir -p /data /models && chown abud /data /models
WORKDIR /app
COPY pyproject.toml ./
COPY abud_server ./abud_server
RUN if [ -n "$EXTRAS" ]; then pip install --index-url "$TORCH_INDEX" torch; fi \
 && pip install ".${EXTRAS:+[$EXTRAS]}"

USER abud
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request,sys;sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8765/health').status==200 else 1)"
CMD ["abud-server"]
