# Stage 1: Build JAR using Maven
FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /build

COPY pom.xml ./
COPY common ./common
COPY subscription-service ./subscription-service

# Strip multi-module aggregator block so Maven treats this as standalone parent
RUN sed -i '/<modules>/,/<\/modules>/d' pom.xml && \
    mvn -B -ntp -Dmaven.wagon.http.retryHandler.count=5 install -N -DskipTests && \
    mvn -B -ntp -Dmaven.wagon.http.retryHandler.count=5 install -f common/pom.xml -DskipTests && \
    mvn -B -ntp -Dmaven.wagon.http.retryHandler.count=5 package -f subscription-service/pom.xml -DskipTests

# Stage 2: Minimal Distroless / JRE Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S apishield && adduser -S apishield -G apishield
USER apishield

COPY --from=builder /build/subscription-service/target/subscription-service-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 8083
ENTRYPOINT ["java", "-XX:+EnableDynamicAgentLoading", "-jar", "app.jar"]
