# Deployment Guide

## 1. Docker Setup Requirements
- Docker installed and running on your machine or server (Docker Desktop on Windows/macOS or Docker Engine on Linux).
- Internet access on first build to pull the `nginx:alpine` base image.
- Repository files up to date on `main` (including `Dockerfile`, `index.html`, `config.js`, and `assets/`).
- Available host port (for example, `8080`) mapped to container port `80`.

## 2. How to Build the Image
Run this command from the repository root (where `Dockerfile` is located):

~~~bash
docker build -t school-attendance-app .
~~~

## 3. How to Run the Container
Start the container and map port `8080` to Nginx port `80`:

~~~bash
docker run -d --name school-attendance-container -p 8080:80 school-attendance-app
~~~

Open `http://localhost:8080` in a browser to verify the application.

## 4. Required Environment Variables
- Static Nginx container: No required runtime environment variables are needed to serve the static frontend (`index.html`, `config.js`, and `assets/`).
- Application & hosting configuration: Any non-secret app or hosting settings are handled via `config.js` or your hosting platform's environment settings. Do not commit secrets, passwords, or API keys to GitHub.

## 5. How to Stop and Restart the Container
- Stop the container:
  ~~~bash
  docker stop school-attendance-container
  ~~~
- Restart the container:
  ~~~bash
  docker start school-attendance-container
  ~~~
- Remove the container (when rebuilding):
  ~~~bash
  docker rm school-attendance-container
  ~~~
  


## Live Hosting (Netlify)
- Static site deployment serves the application files (`index.html`, `config.js`, and `assets/`) to the public URL.
