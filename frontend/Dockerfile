FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

EXPOSE 5173

# Dev server (hot reload). For production, run `npm run build` and serve dist/.
CMD ["npm", "run", "dev"]
