# ==============================================================================
# APIShield — Kubernetes Pod Log Inspector (Namespace: apishield)
# ==============================================================================
param (
    [string]$Service = "",
    [int]$Tail = 100,
    [switch]$Follow = $false,
    [string]$Namespace = "apishield"
)

$services = @(
    "api-gateway",
    "discovery-server",
    "user-service",
    "api-registry-service",
    "subscription-service",
    "api-key-service",
    "payment-service",
    "notification-service",
    "analytics-service",
    "frontend",
    "mysql",
    "redis",
    "kafka"
)

if ([string]::IsNullOrWhiteSpace($Service)) {
    Write-Host "`nSelect an APIShield service to inspect logs:" -ForegroundColor Cyan
    for ($i = 0; $i -lt $services.Count; $i++) {
        Write-Host ("  [{0}] {1}" -f ($i + 1), $services[$i])
    }
    $choice = Read-Host "`nEnter number (1-$($services.Count)) or deployment name"
    if ($choice -match '^\d+$') {
        $idx = [int]$choice - 1
        if ($idx -ge 0 -and $idx -lt $services.Count) {
            $Service = $services[$idx]
        } else {
            Write-Host "[ERROR] Invalid selection." -ForegroundColor Red
            exit 1
        }
    } else {
        $Service = $choice.Trim()
    }
}

Write-Host "`nShowing logs for deployment/$Service in namespace '$Namespace' (tail=$Tail)..." -ForegroundColor Yellow
if ($Follow) {
    & kubectl logs -n $Namespace "deployment/$Service" --tail=$Tail -f
} else {
    & kubectl logs -n $Namespace "deployment/$Service" --tail=$Tail
}
