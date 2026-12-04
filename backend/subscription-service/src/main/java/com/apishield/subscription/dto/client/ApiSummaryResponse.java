package com.apishield.subscription.dto.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.*;

import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public class ApiSummaryResponse {

    private UUID apiId;
    private String name;
    private String slug;
    private String targetBackendUrl;
    private String status;
}
