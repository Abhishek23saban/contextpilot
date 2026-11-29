FROM node:24-bookworm-slim AS web
WORKDIR /build/web
RUN npm install --global pnpm@11.25.0
COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

FROM python:3.12-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/server
COPY server/requirements.lock ./requirements.lock
RUN pip install --no-cache-dir -r requirements.lock \
    && useradd --create-home --uid 10001 contextpilot
COPY --chown=contextpilot:contextpilot server/ ./
COPY --from=web --chown=contextpilot:contextpilot /build/web/dist /app/web/dist
COPY --chown=contextpilot:contextpilot scripts/start.sh /app/start.sh
USER contextpilot
EXPOSE 8000
CMD ["sh", "/app/start.sh"]

