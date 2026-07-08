FROM node:20-alpine

WORKDIR /app

# Install dependencies first for better layer caching
COPY package*.json ./
RUN npm install --omit=dev

# Copy application source
COPY . .

ENV NODE_ENV=production
EXPOSE 3000

# Default command runs the HTTP API. Override with
# `node src/queues/index.js` to run a dedicated worker container.
CMD ["node", "src/server.js"]
