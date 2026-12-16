FROM node:26-slim
ENV NODE_ENV=production DATA_DIR=/data REQUIRE_VOLUME=1
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
CMD ["node", "src/server.js"]
