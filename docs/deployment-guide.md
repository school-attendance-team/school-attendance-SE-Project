# Deployment Guide

## Overview
Static web application for the school attendance system.

## Live Hosting (Netlify)
- Deployed as a static site on Netlify from `main`.
- Serves `index.html`, `config.js`, and `assets/`.

## Containerized Deployment (Docker + Nginx)
Root `Dockerfile` builds an `nginx:alpine` container:
- Copies `index.html`, `config.js`, and `assets/` to `/usr/share/nginx/html`.
- Exposes port `80` and runs `nginx -g "daemon off;"`.
