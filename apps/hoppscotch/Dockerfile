FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY gate.js ./
EXPOSE 8080
CMD ["node", "gate.js"]
