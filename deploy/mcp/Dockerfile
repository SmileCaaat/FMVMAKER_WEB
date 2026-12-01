FROM node:20-alpine
WORKDIR /app
COPY server.js ./
ENV PORT=3002 COURSES_DIR=/courses
EXPOSE 3002
CMD ["node", "server.js"]
