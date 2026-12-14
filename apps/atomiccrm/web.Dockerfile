FROM node:22-bookworm-slim AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 https://github.com/marmelab/atomic-crm.git .
RUN sed -i 's|const App = () => <CRM />;|const App = () => <CRM disableTelemetry />;|' src/App.tsx
ENV HUSKY=0 \
    CI=true \
    VITE_SUPABASE_URL=http://common.localhost/atomiccrm-api \
    VITE_SB_PUBLISHABLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0 \
    VITE_DISABLE_EMAIL_PASSWORD_AUTHENTICATION=true
RUN npm ci && npx vite build

FROM nginx:1.27-alpine
COPY web.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
