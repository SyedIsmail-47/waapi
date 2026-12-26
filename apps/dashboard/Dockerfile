# Build the Vite SPA, then serve via nginx with same-origin /api proxy.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY patches patches
COPY packages/shared/package.json packages/shared/
COPY apps/dashboard/package.json apps/dashboard/
RUN pnpm install --frozen-lockfile --filter @waapi/dashboard...

COPY packages/shared packages/shared
COPY apps/dashboard apps/dashboard
COPY tsconfig.base.json ./

ARG VITE_BRAND_NAME=waapi
ARG VITE_TURNSTILE_SITE_KEY=
ARG VITE_PUBLIC_SITE_URL=
ARG DASHBOARD_REQUIRE_PROD_ENV=0
ENV VITE_BRAND_NAME=$VITE_BRAND_NAME
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
ENV VITE_PUBLIC_SITE_URL=$VITE_PUBLIC_SITE_URL
ENV DASHBOARD_REQUIRE_PROD_ENV=$DASHBOARD_REQUIRE_PROD_ENV

RUN if [ "$DASHBOARD_REQUIRE_PROD_ENV" = "1" ]; then \
      if [ -z "$VITE_TURNSTILE_SITE_KEY" ]; then echo "VITE_TURNSTILE_SITE_KEY is required for production dashboard builds" >&2; exit 1; fi; \
      if [ -z "$VITE_PUBLIC_SITE_URL" ]; then echo "VITE_PUBLIC_SITE_URL is required for production dashboard builds" >&2; exit 1; fi; \
    fi \
  && pnpm --filter @waapi/shared build \
  && pnpm --filter @waapi/dashboard build

FROM nginx:1.27-alpine
COPY apps/dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
