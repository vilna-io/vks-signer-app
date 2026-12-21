FROM node:26.14.0-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS build
WORKDIR /app
RUN apk add --no-cache git
COPY package.json package-lock.json ./
RUN npm ci
COPY LICENSE index.html vite.config.ts orval.config.ts tsconfig*.json ./
COPY public ./public
COPY src ./src
# Release builds pass MAJOR.MINOR.PATCH; other builds report 0.0.0.
ARG RELEASE_VERSION=0.0.0
RUN VITE_RELEASE_VERSION="$RELEASE_VERSION" npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
LABEL org.opencontainers.image.title="VKS Signer App" \
      org.opencontainers.image.description="Web interface for VKS Signer" \
      org.opencontainers.image.source="https://github.com/vilna-io/vks-signer-app" \
      org.opencontainers.image.vendor="Vilna LLC" \
      maintainer="Vilna LLC"
USER root
RUN apk add --no-cache \
      brotli-libs=1.2.1-r0 \
      curl=8.23.0-r0 \
      libcurl=8.23.0-r0 \
      jq=1.8.2-r0 \
      musl=1.2.6-r3 \
      musl-utils=1.2.6-r3 \
      zlib=1.4-r0
COPY build/nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 build/entrypoint.sh /usr/local/bin/signer-app-entrypoint
COPY --from=build /app/dist /usr/share/nginx/html
USER 101:101
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/signer-app-entrypoint"]
CMD ["nginx", "-g", "daemon off;"]
