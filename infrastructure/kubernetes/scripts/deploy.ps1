# ==============================================================================
# APIShield — Minikube Kubernetes Deployment Script
# Deploys ONLY to the dedicated 'apishield' namespace.
# Does NOT modify or delete existing Minikube cluster or other namespaces.
# ==============================================================================
param (
    [switch]$IncludeMonitoring = $false,
    [switch]$SkipImageCheck = $false
)

$ErrorActionPreference = "Stop"
$K8sDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Namespace = "apishield"

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host "            APIShield — Kubernetes Deployment (Minikube)                " -ForegroundColor Cyan
Write-Host "========================================================================" -ForegroundColor Cyan

# 1. Verify CLI tools
foreach ($cmd in @("kubectl", "minikube")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "[ERROR] Required CLI '$cmd' is not installed or not in PATH." -ForegroundColor Red
        exit 1
    }
}

# 2. Verify Minikube is running and context is minikube
Write-Host "`n[1/7] Checking Minikube and Kubernetes context..." -ForegroundColor Yellow
$minikubeHost = (& minikube status --format='{{.Host}}' 2>$null)
if ($LASTEXITCODE -ne 0 -or $minikubeHost -ne "Running") {
    Write-Host "[ERROR] Minikube is not running. Start it with 'minikube start' without deleting your cluster." -ForegroundColor Red
    exit 1
}

$ctx = (& kubectl config current-context 2>$null).Trim()
if ($ctx -ne "minikube") {
    Write-Host "[WARN] Current context is '$ctx' (expected 'minikube'). Switching context..." -ForegroundColor Yellow
    & kubectl config use-context minikube
    if ($LASTEXITCODE -ne 0) { exit 1 }
}
Write-Host "  [OK] Minikube is running and context is set to 'minikube'." -ForegroundColor Green

# 3. Ensure namespace exists
Write-Host "`n[2/7] Ensuring namespace '$Namespace'..." -ForegroundColor Yellow
& kubectl apply -f (Join-Path $K8sDir "namespace.yaml")
if ($LASTEXITCODE -ne 0) { exit 1 }

# 4. Verify Secrets exist or apply secrets.yaml
Write-Host "`n[3/7] Verifying Kubernetes Secret 'apishield-secrets'..." -ForegroundColor Yellow
$secretsYaml = Join-Path $K8sDir "secrets\secrets.yaml"
& kubectl get secret apishield-secrets -n $Namespace *> $null
$secretExistsInCluster = ($LASTEXITCODE -eq 0)

if (Test-Path $secretsYaml) {
    Write-Host "  -> Applying $secretsYaml..." -ForegroundColor DarkGray
    & kubectl apply -f $secretsYaml
    if ($LASTEXITCODE -ne 0) { exit 1 }
} elseif (-not $secretExistsInCluster) {
    Write-Host "[ERROR] Secret 'apishield-secrets' does not exist in namespace '$Namespace' and '$secretsYaml' was not found." -ForegroundColor Red
    Write-Host "  Create it first by copying secrets.example.yaml -> secrets.yaml and setting real values," -ForegroundColor Yellow
    Write-Host "  or create it via 'kubectl create secret generic apishield-secrets -n apishield ...' (see README.md)." -ForegroundColor Yellow
    exit 1
} else {
    Write-Host "  [OK] Secret 'apishield-secrets' already present in namespace '$Namespace'." -ForegroundColor Green
}

# 5. Verify required images are available in Minikube
if (-not $SkipImageCheck) {
    Write-Host "`n[4/7] Verifying container images in Minikube..." -ForegroundColor Yellow
    $loadedImagesRaw = (& minikube image ls 2>$null) -join "`n"
    $requiredImages = @(
        "mysql:8.0",
        "redis:7.2-alpine",
        "apache/kafka:3.7.0",
        "docker-discovery-server:latest",
        "docker-user-service:latest",
        "docker-api-registry-service:latest",
        "docker-subscription-service:latest",
        "docker-api-key-service:latest",
        "docker-payment-service:latest",
        "docker-notification-service:latest",
        "docker-analytics-service:latest",
        "docker-api-gateway:latest",
        "docker-frontend:latest"
    )
    if ($IncludeMonitoring) {
        $requiredImages += @("prom/prometheus:v2.51.0", "grafana/grafana:10.4.0")
    }

    $missing = @()
    foreach ($img in $requiredImages) {
        if ($loadedImagesRaw -notmatch [regex]::Escape($img)) {
            $missing += $img
        }
    }

    if ($missing.Count -gt 0) {
        Write-Host "[ERROR] The following required images are missing inside Minikube:" -ForegroundColor Red
        foreach ($m in $missing) {
            Write-Host "  - $m" -ForegroundColor Red
        }
        Write-Host "`nLoad them first with 'minikube image load <image>' (or run with -SkipImageCheck to allow external pulls for infra images)." -ForegroundColor Yellow
        exit 1
    }
    Write-Host "  [OK] All required container images are loaded in Minikube." -ForegroundColor Green
} else {
    Write-Host "`n[4/7] Skipping local image verification (-SkipImageCheck)." -ForegroundColor DarkYellow
}

# 6. Apply ConfigMaps and Infrastructure
Write-Host "`n[5/7] Applying ConfigMaps and Core Infrastructure (MySQL, Redis, Kafka)..." -ForegroundColor Yellow
& kubectl apply -f (Join-Path $K8sDir "configmaps\")
if ($LASTEXITCODE -ne 0) { exit 1 }

foreach ($infra in @("mysql", "redis")) {
    & kubectl apply -f (Join-Path $K8sDir "infrastructure\$infra\")
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

& kubectl apply -f (Join-Path $K8sDir "infrastructure\kafka\pvc.yaml")
& kubectl apply -f (Join-Path $K8sDir "infrastructure\kafka\service.yaml")
& kubectl apply -f (Join-Path $K8sDir "infrastructure\kafka\deployment.yaml")
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "  -> Waiting for MySQL, Redis, and Kafka to become ready..." -ForegroundColor DarkGray
& kubectl wait --for=condition=available deployment/mysql deployment/redis deployment/kafka -n $Namespace --timeout=300s
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "  -> Running Kafka topic initialization job..." -ForegroundColor DarkGray
& kubectl delete job kafka-init-topics -n $Namespace --ignore-not-found | Out-Null
& kubectl apply -f (Join-Path $K8sDir "infrastructure\kafka\init-topics-job.yaml")
& kubectl wait --for=condition=complete job/kafka-init-topics -n $Namespace --timeout=180s
if ($LASTEXITCODE -ne 0) { exit 1 }

# 7. Deploy Discovery Server, Microservices, Gateway, and Frontend
Write-Host "`n[6/7] Deploying Eureka Discovery Server and Microservices..." -ForegroundColor Yellow
& kubectl apply -f (Join-Path $K8sDir "services\discovery-server\")
if ($LASTEXITCODE -ne 0) { exit 1 }
Write-Host "  -> Waiting for discovery-server..." -ForegroundColor DarkGray
& kubectl wait --for=condition=available deployment/discovery-server -n $Namespace --timeout=240s
if ($LASTEXITCODE -ne 0) { exit 1 }

$coreServices = @(
    "user-service",
    "api-registry-service",
    "subscription-service",
    "api-key-service",
    "payment-service",
    "notification-service",
    "analytics-service"
)

# Create all Services first so Kubernetes DNS records exist immediately (including api-gateway for Nginx)
foreach ($svc in ($coreServices + @("api-gateway"))) {
    & kubectl apply -f (Join-Path $K8sDir "services\$svc\service.yaml")
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

foreach ($svc in $coreServices) {
    & kubectl apply -f (Join-Path $K8sDir "services\$svc\deployment.yaml")
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "  -> Waiting for core microservices to become available..." -ForegroundColor DarkGray
& kubectl wait --for=condition=available deployment/user-service deployment/api-registry-service deployment/subscription-service deployment/api-key-service deployment/payment-service deployment/notification-service deployment/analytics-service -n $Namespace --timeout=360s
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "`n[7/7] Deploying API Gateway and Frontend..." -ForegroundColor Yellow
& kubectl apply -f (Join-Path $K8sDir "services\api-gateway\deployment.yaml")
& kubectl apply -f (Join-Path $K8sDir "frontend\")
if ($LASTEXITCODE -ne 0) { exit 1 }

& kubectl wait --for=condition=available deployment/api-gateway deployment/frontend -n $Namespace --timeout=300s
if ($LASTEXITCODE -ne 0) { exit 1 }

if ($IncludeMonitoring) {
    Write-Host "`n[Optional] Deploying Prometheus and Grafana..." -ForegroundColor Yellow
    & kubectl apply -f (Join-Path $K8sDir "monitoring\")
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "`n========================================================================" -ForegroundColor Green
Write-Host "               APIShield Deployment Complete!                           " -ForegroundColor Green
Write-Host "========================================================================" -ForegroundColor Green
& kubectl get pods,svc,pvc -n $Namespace

Write-Host "`nAccess APIShield Frontend via:" -ForegroundColor Cyan
Write-Host "  minikube service frontend -n apishield" -ForegroundColor White
Write-Host "Or open port-forward:" -ForegroundColor Cyan
Write-Host "  kubectl port-forward -n apishield svc/frontend 5173:80" -ForegroundColor White
Write-Host "  kubectl port-forward -n apishield svc/api-gateway 8080:8080" -ForegroundColor White
