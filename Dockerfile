FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY index.html doctor.html manifest.webmanifest sw.mjs ./
COPY server ./server
COPY scripts/serve.mjs scripts/family-speech.mjs scripts/voice-worker.mjs scripts/family_voice.py ./scripts/
COPY src ./src
COPY content ./content

RUN install -d -o node -g node /app/.data
USER node

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "scripts/serve.mjs", "--host", "0.0.0.0"]
