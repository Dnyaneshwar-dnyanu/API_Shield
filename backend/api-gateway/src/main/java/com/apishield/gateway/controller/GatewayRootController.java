package com.apishield.gateway.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class GatewayRootController {

    @GetMapping("/")
    public ResponseEntity<Map<String, Object>> root() {
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "service", "APIShield Edge API Gateway",
                "message", "APIShield Edge Gateway is operational. Access the developer and owner dashboard at http://localhost:5173",
                "dashboardUrl", "http://localhost:5173",
                "endpoints", Map.of(
                        "dataPlaneProxy", "/gateway/{apiSlug}/**",
                        "controlPlaneApi", "/api/v1/**",
                        "actuatorHealth", "/actuator/health"
                )
        ));
    }
}
