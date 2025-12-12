# Multi-stage build for frontend
FROM node:18-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ .
RUN npm run build

# Backend with Sharp dependencies
FROM node:18-alpine AS backend
WORKDIR /app

# Install dependencies for Sharp
RUN apk add --no-cache \
    vips-dev \
    python3 \
    make \
    g++

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install

COPY backend/ .
COPY --from=frontend-builder /app/frontend/dist ./public

# Expose port
EXPOSE 5000

# Start server
CMD ["node", "server.js"]

