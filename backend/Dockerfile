FROM node:18-alpine
WORKDIR /app
RUN mkdir -p logs
COPY package*.json ./
RUN npm ci --only=production
COPY src/ ./src/
EXPOSE 5000
CMD ["node", "src/server.js"]
