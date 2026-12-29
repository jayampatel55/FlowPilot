FROM node:22-slim AS web
WORKDIR /web
COPY package*.json ./
RUN npm ci
COPY index.html main.tsx style.css tsconfig.json vite.config.mjs ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY agent.py app.py evaluate.py policies.json ./
COPY --from=web /web/dist dist
ENV FLOWPILOT_DB=/data/flowpilot.db
VOLUME /data
EXPOSE 8000
CMD ["uvicorn","app:app","--host","0.0.0.0"]
