# syntax=docker/dockerfile:1
# One Dockerfile for every service: docker build --build-arg SERVICE=order-service .
FROM maven:3.9-eclipse-temurin-21 AS build
ARG SERVICE
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2,sharing=locked mvn -q -B -pl ${SERVICE} -am package -DskipTests
RUN cp ${SERVICE}/target/app.jar /app.jar

FROM eclipse-temurin:21-jre-alpine
RUN adduser -D app
USER app
COPY --from=build /app.jar /app.jar
ENV JAVA_TOOL_OPTIONS="-Xmx256m"
ENTRYPOINT ["java", "-jar", "/app.jar"]
