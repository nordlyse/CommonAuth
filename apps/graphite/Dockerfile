FROM alpine:3.21 AS dist
RUN apk add --no-cache curl unzip ca-certificates
COPY fetch.sh /fetch.sh
RUN sh /fetch.sh /dist

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY boot.js /etc/nginx/graphite-boot.js
COPY --from=dist /dist /usr/share/nginx/html
EXPOSE 8080
