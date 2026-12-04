# ==============================================================================
# APIShield — Kubernetes Cluster Status Script (Namespace: apishield)
# ==============================================================================
param (
    [string]$Namespace = "apishield"
)

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host "           APIShield Kubernetes Status (Namespace: $Namespace)          " -ForegroundColor Cyan
Write-Host "========================================================================" -ForegroundColor Cyan

Write-Host "`n--- Pods ---" -ForegroundColor Yellow
& kubectl get pods -n $Namespace -o wide

Write-Host "`n--- Deployments ---" -ForegroundColor Yellow
& kubectl get deployments -n $Namespace

Write-Host "`n--- Services ---" -ForegroundColor Yellow
& kubectl get services -n $Namespace

Write-Host "`n--- PersistentVolumeClaims ---" -ForegroundColor Yellow
& kubectl get pvc -n $Namespace

Write-Host "`n--- Jobs ---" -ForegroundColor Yellow
& kubectl get jobs -n $Namespace

Write-Host "`n--- Recent Events (Last 20) ---" -ForegroundColor Yellow
& kubectl get events -n $Namespace --sort-by='.lastTimestamp' | Select-Object -Last 20
