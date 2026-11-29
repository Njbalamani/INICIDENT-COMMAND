FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 procps \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --shell /bin/sh app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip \
    && pip install -r requirements.txt

COPY backend/ /app/backend/
COPY backend-entrypoint.sh /usr/local/bin/backend-entrypoint.sh

RUN mkdir -p /app/backend/private_media /app/backend/staticfiles \
    && chmod +x /usr/local/bin/backend-entrypoint.sh \
    && chown -R app:app /app

USER app
WORKDIR /app/backend

EXPOSE 8000

ENTRYPOINT ["backend-entrypoint.sh"]
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "config.asgi:application"]
