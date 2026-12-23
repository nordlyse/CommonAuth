FROM alpine:3.21 AS dist
ARG TARGETARCH
RUN apk add --no-cache curl tar ca-certificates
COPY fetch.sh /fetch.sh
COPY book /book
RUN sh /fetch.sh /opt/mdbook /book /dist

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY boot.js /etc/nginx/mdbook-boot.js
COPY --from=dist /dist /usr/share/nginx/html
EXPOSE 8080
