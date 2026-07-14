# Use official Node.js LTS image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy dependency files first (layer caching)
COPY package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# Copy the rest of the app
COPY . .

# Expose the port Fly.io will assign via $PORT
EXPOSE 8080

# Start the server
CMD ["node", "server.js"]
