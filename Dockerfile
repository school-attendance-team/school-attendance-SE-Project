FROM nginx:alpine
WORKDIR /usr/share/nginx/html
RUN rm -rf ./*
COPY index.html config.js START-HERE.html ./
COPY assets/ ./assets/
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
