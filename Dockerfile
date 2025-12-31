# Küçük ve güvenli base image
FROM node:20-alpine

# Uygulama için sistem kullanıcısı oluştur
# -S: system user
# -D: password yok
# -H: home yok
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Sadece package dosyaları (cache için iyi)
COPY package*.json ./

# Bağımlılıkları root olarak kur
RUN npm ci --omit=dev

# Kaynak kodu kopyala
COPY . .

# Dosya sahipliğini appuser'a ver
RUN chown -R appuser:appgroup /app

# Root'tan düş → ARTIK NON-ROOT
USER appuser

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "server.js"]
