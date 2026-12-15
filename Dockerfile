FROM mcr.microsoft.com/playwright:v1.51.1-noble

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV PORT=3600

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY src ./src
COPY docs ./docs

RUN mkdir -p /app/data/sessions /app/data/batches

EXPOSE 3600

CMD ["node", "src/server.js"]
