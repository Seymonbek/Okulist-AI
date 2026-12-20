FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY . .
ARG VITE_API_BASE_URL=""
ARG VITE_KIOSK_ID="kiosk-01"
ARG VITE_TELEGRAM_BOT_USERNAME="okulistAI_bot"
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_KIOSK_ID=$VITE_KIOSK_ID
ENV VITE_TELEGRAM_BOT_USERNAME=$VITE_TELEGRAM_BOT_USERNAME

RUN npm run build

FROM nginx:1.27-alpine
RUN apk add --no-cache ca-certificates
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
