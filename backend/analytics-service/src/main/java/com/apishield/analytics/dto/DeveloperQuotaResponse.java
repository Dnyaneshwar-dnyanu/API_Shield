package com.apishield.analytics.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DeveloperQuotaResponse {
    private String developerId;
    private long currentMonthUsage;
    private String period;
    private Map<String, Long> usageByApi;
}
