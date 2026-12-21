FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY server ./server
COPY bot ./bot

RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=3001
ENV DATA_DIR=/app/server/data

VOLUME ["/app/server/data"]
EXPOSE 3001

CMD ["node", "server/index.mjs"]
