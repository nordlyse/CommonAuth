FROM postgres:17-alpine
RUN apk add --no-cache git \
 && git clone --depth 1 https://github.com/marmelab/atomic-crm.git /src \
 && mkdir -p /migrations \
 && cp /src/supabase/migrations/*.sql /migrations/ \
 && rm -rf /src \
 && apk del git
COPY migrate.sh /migrate.sh
COPY allow-portal-users.sql /allow-portal-users.sql
RUN chmod +x /migrate.sh
ENTRYPOINT ["/bin/sh", "/migrate.sh"]
