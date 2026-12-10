package com.apishield.userservice.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

@Service
public class ServiceHealthService {

    private static final Map<String, Integer> SERVICE_PORTS = Map.of(
            "api-gateway", 8080,
            "discovery-server", 8761,
            "user-service", 8081,
            "api-registry-service", 8082,
            "subscription-service", 8083,
            "api-key-service", 8084,
            "payment-service", 8085,
            "notification-service", 8086,
            "analytics-service", 8087
    );

    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();
    private final ObjectMapper objectMapper;
    private final boolean useComposeHosts;

    public ServiceHealthService(ObjectMapper objectMapper,
                                @Value("${apishield.health.use-compose-hosts:false}") boolean useComposeHosts) {
        this.objectMapper = objectMapper;
        this.useComposeHosts = useComposeHosts;
    }

    public CompletableFuture<Map<String, String>> getStatuses() {
        var probes = new LinkedHashMap<String, CompletableFuture<String>>();
        SERVICE_PORTS.forEach((service, port) -> probes.put(service, checkHealth(service, port)));

        return CompletableFuture.allOf(probes.values().toArray(CompletableFuture<?>[]::new))
                .thenApply(ignored -> {
                    var statuses = new LinkedHashMap<String, String>();
                    probes.forEach((service, probe) -> statuses.put(service, probe.join()));
                    return statuses;
                });
    }

    private CompletableFuture<String> checkHealth(String service, int port) {
        String host = useComposeHosts ? service : "127.0.0.1";
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://" + host + ":" + port + "/actuator/health"))
                .header("Accept", "application/json")
                .timeout(Duration.ofSeconds(3))
                .build();

        return client.sendAsync(request, HttpResponse.BodyHandlers.ofString())
                .orTimeout(3, TimeUnit.SECONDS)
                .thenApply(this::readStatus)
                .exceptionally(error -> "UNREACHABLE");
    }

    private String readStatus(HttpResponse<String> response) {
        if (response.statusCode() != 200 && response.statusCode() != 503) {
            return "UNKNOWN";
        }

        try {
            var status = objectMapper.readTree(response.body()).path("status");
            return status.isString() && !status.asString().isBlank() ? status.asString() : "UNKNOWN";
        } catch (tools.jackson.core.JacksonException error) {
            return "UNKNOWN";
        }
    }
}
