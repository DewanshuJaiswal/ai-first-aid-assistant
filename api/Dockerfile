FROM node:20-alpine

WORKDIR /app

# Install deps first for better layer caching
COPY package.json ./
RUN npm install --omit=dev

# Source is bind-mounted in dev via docker-compose; copy for standalone builds
COPY . .

EXPOSE 3001

CMD ["node", "src/index.js"]
