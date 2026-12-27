FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json store.mjs access.mjs pages.mjs app.mjs server.mjs keys.mjs ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
