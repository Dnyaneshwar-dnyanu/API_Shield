# ==============================================================================
# APIShield — Safe Cleanup Script (ONLY Namespace: apishield)
# NEVER deletes Minikube cluster or unrelated namespaces such as 'ms23cs063'.
# ==============================================================================
param (
    [switch]$KeepNamespace = $false
)

$Namespace = "apishield"

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Yellow
Write-Host "        APIShield Kubernetes Cleanup (Namespace: $Namespace only)       " -ForegroundColor Yellow
Write-Host "========================================================================" -ForegroundColor Yellow

$ctx = (& kubectl config current-context 2>$null).Trim()
if ($ctx -ne "minikube") {
    Write-Host "[ERROR] Current kubectl context is '$ctx', expected 'minikube'. Aborting for safety." -ForegroundColor Red
    exit 1
}

& kubectl get namespace $Namespace *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Namespace '$Namespace' does not exist. Nothing to clean up." -ForegroundColor Green
    exit 0
}

if ($KeepNamespace) {
    Write-Host "Deleting all APIShield workloads, services, jobs, configmaps, and PVCs inside '$Namespace'..." -ForegroundColor Yellow
    & kubectl delete deployments,services,jobs,pvc,configmap -n $Namespace --all --ignore-not-found
} else {
    Write-Host "Deleting namespace '$Namespace' and all APIShield resources inside it..." -ForegroundColor Yellow
    & kubectl delete namespace $Namespace --ignore-not-found
}

Write-Host "`n[OK] APIShield cleanup completed. Other namespaces remain untouched:" -ForegroundColor Green
& kubectl get namespaces
