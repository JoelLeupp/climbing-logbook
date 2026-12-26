FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY app/package.json app/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --ignore-scripts
COPY shared shared
COPY app app
RUN npm run build

FROM node:24-alpine
WORKDIR /srv
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DATA_DIR=/data
COPY package.json package-lock.json ./
COPY app/package.json app/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --omit=dev --ignore-scripts --workspace=server --workspace=shared && npm cache clean --force
COPY shared shared
COPY server/src server/src
COPY --from=build /src/app/dist app/dist
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8787/api/health || exit 1
CMD ["node", "server/src/main.ts"]
