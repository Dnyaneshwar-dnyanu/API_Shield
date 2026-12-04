package com.apishield.subscription.dto;

import com.apishield.subscription.model.SubscriptionStatus;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SubscriptionResponse {

    private UUID id;
    private String developerId;
    private String apiId;
    private String apiName;
    private String apiSlug;
    private String planId;
    private String planName;
    private String planType;
    private Integer priceCents;
    private Double monthlyPrice;
    private String billingCycle;
    private Integer rateLimitRps;
    private Integer quotaMonthly;
    private SubscriptionStatus status;
    private Instant currentPeriodStart;
    private Instant currentPeriodEnd;
    private Instant cancelledAt;
    private Instant createdAt;
}
