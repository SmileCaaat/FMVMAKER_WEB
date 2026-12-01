FROM node:20-alpine
WORKDIR /app
COPY server.js ./
ENV PORT=3001 COURSES_DIR=/courses
EXPOSE 3001
CMD ["node", "server.js"]
