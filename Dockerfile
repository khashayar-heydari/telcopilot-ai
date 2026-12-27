FROM node:24-slim AS frontend
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY app/scope.json app/decline.json app/termination.json app/catalogue.json /app/
COPY web/ .
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m demo && chown demo /srv
COPY app/ app/
COPY --from=frontend /web/dist web/dist
USER demo
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0"]
