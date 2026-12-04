# APIShield — Kubernetes Deployment Guide (Minikube)

This directory contains all Kubernetes manifests, ConfigMaps, Secret templates, operational PowerShell scripts, and evaluation verification procedures to deploy the complete **APIShield** microservices platform on **Minikube** inside a dedicated `apishield` namespace.

> **Important Safety Guarantees**
> - All APIShield resources live strictly inside the `apishield` namespace.
> - Existing Minikube clusters and unrelated namespaces (such as `ms23cs063`) are never modified or deleted.
> - No real credentials or API secrets are stored in this directory.

---

## 1. Kubernetes Architecture

APIShield follows a cloud-native microservices architecture using Kubernetes Deployments, Services, ConfigMaps, Secrets, and PersistentVolumeClaims:

```text
                       [ Browser / curl ]
                               |
          +--------------------+--------------------+
          |                                         |
          v (NodePort 30080)                        v (NodePort 30088)
  +---------------+                         +---------------+
  |   frontend    | --- /api/, /gateway/ -->|  api-gateway  |
  |  (Nginx :80)  |                         | (Spring :8080)|
  +---------------+                         +-------+-------+
                                                    |
             +--------------------------------------+--------------------------------------+
             | Synchronous (HTTP/Eureka/Rest/WebClient)                                    | Asynchronous (Kafka)
             v                                                                             v
  +--------------------+    +----------------------+    +----------------------+    +-------------+
  |  discovery-server  |    |     user-service     |    | api-registry-service |    |    kafka    |
  |   (Eureka :8761)   |    |    (Port :8081)      |    |     (Port :8082)     |    | (KRaft 9092)|
  +--------------------+    +----------+-----------+    +----------+-----------+    +------+------+
                                       |                           |                       |
          +----------------------------+---------------------------+-----------------------+
          |                            |                           |                       |
          v                            v                           v                       v
  +--------------------+    +----------------------+    +----------------------+    +---------------------+
  |subscription-service|    |   api-key-service    |    |   payment-service    |    | notification-service|
  |    (Port :8083)    |    |     (Port :8084)     |    |     (Port :8085)     |    |     (Port :8086)    |
  +--------------------+    +----------------------+    +----------------------+    +---------------------+
                                                                                           |
                                                                                           v
                                                                                  +---------------------+
                                                                                  |  analytics-service  |
                                                                                  |     (Port :8087)    |
                                                                                  +---------------------+
          |
          +--> [ mysql:3306 (7 Logical Schemas + PVC) ]
          +--> [ redis:6379 (AOF Cache & Rate Limit + PVC) ]
```

---

## 2. How Each Service Communicates

### Synchronous Communication (HTTP / REST / Service Discovery)
- **Nginx Reverse Proxy (`frontend` $\rightarrow$ `api-gateway`)**: `frontend/nginx.conf` proxies `/api/` and `/gateway/` requests internally to `http://api-gateway:8080`.
- **Service Registry (`discovery-server`)**: All 8 backend services register their Pod IP (`HOST_IP` via Kubernetes Downward API) with Eureka at `http://discovery-server.apishield.svc.cluster.local:8761/eureka/`.
- **API Gateway Routing**:
  - Control Plane routes (`/api/v1/auth/**`, `/api/v1/users/**`, `/api/v1/apis/**`, `/api/v1/catalog/**`, `/api/v1/subscriptions/**`, `/api/v1/payments/**`, `/api/v1/keys/**`, `/api/v1/notifications/**`, `/api/v1/analytics/**`) route via Eureka `lb://<service-name>`.
  - Data Plane proxy (`/gateway/{apiSlug}/**`) calls `api-registry-service:8082` (`REGISTRY_SERVICE_URL`) to resolve API metadata (cached in Redis) and `api-key-service:8084` (`API_KEY_SERVICE_URL`) to verify API keys (cached in Redis), enforces RPS token-bucket rate limits and monthly quotas in Redis, signs internal origin headers (`X-Internal-Token`), and proxies to the upstream target backend.
- **Direct Inter-Service Clients**:
  - `subscription-service` $\rightarrow$ `api-registry-service:8082` (`REGISTRY_SERVICE_URL`)
  - `api-key-service` $\rightarrow$ `subscription-service:8083` (`SUBSCRIPTION_SERVICE_URL`)
  - `payment-service` $\rightarrow$ `subscription-service:8083` and `api-registry-service:8082`
  - `analytics-service` $\rightarrow$ `api-registry-service:8082` (`REGISTRY_SERVICE_URL` / `services.registry-service.url`) to isolate analytics by owner.

### Asynchronous Communication (Apache Kafka KRaft)
The `kafka-init-topics` Kubernetes Job creates 7 canonical topics:
- `apishield.user.events` (3 partitions)
- `apishield.registry.events` (3 partitions)
- `apishield.subscription.events` (3 partitions)
- `apishield.payment.events` (3 partitions)
- `apishield.apikey.events` (3 partitions)
- `apishield.notification.events` (3 partitions)
- `apishield.gateway.analytics` (6 partitions)

Producers & Consumers:
- `api-gateway` produces telemetry events $\rightarrow$ `apishield.gateway.analytics` $\rightarrow$ consumed by `analytics-service`.
- `payment-service` produces payment verification events $\rightarrow$ `apishield.payment.events` $\rightarrow$ consumed by `subscription-service` (activating subscriptions) and `notification-service`.
- `user-service`, `api-registry-service`, `subscription-service`, `api-key-service` publish domain lifecycle events consumed by `notification-service` and `api-key-service`.

---

## 3. Deployments Overview

| Deployment | Image | Port | Purpose |
|---|---|---:|---|
| `mysql` | `mysql:8.0` | 3306 | Single MySQL server hosting 7 separate logical microservice databases |
| `redis` | `redis:7.2-alpine` | 6379 | API metadata cache, API key cache, token-bucket rate limiting, monthly quotas |
| `kafka` | `apache/kafka:3.7.0` | 9092/9093 | Single-broker KRaft event bus for telemetry and domain events |
| `kafka-init-topics` (Job) | `apache/kafka:3.7.0` | — | Pre-creates all 7 APIShield Kafka topics |
| `discovery-server` | `docker-discovery-server:latest` | 8761 | Eureka service registry (`register-with-eureka: false`) |
| `user-service` | `docker-user-service:latest` | 8081 | Registration, login, JWT issuance/refresh, user profiles (`apishield_user`) |
| `api-registry-service` | `docker-api-registry-service:latest` | 8082 | API catalog, plans, endpoints, SSRF validation (`apishield_registry`) |
| `subscription-service` | `docker-subscription-service:latest` | 8083 | Developer subscriptions & payment-event activation (`apishield_subscription`) |
| `api-key-service` | `docker-api-key-service:latest` | 8084 | SHA-256 hashed API key issuance, rotation, revocation (`apishield_apikey`) |
| `payment-service` | `docker-payment-service:latest` | 8085 | Razorpay order creation, signature & webhook verification (`apishield_payment`) |
| `notification-service` | `docker-notification-service:latest` | 8086 | Event-driven user notifications (`apishield_notification`) |
| `analytics-service` | `docker-analytics-service:latest` | 8087 | Kafka telemetry ingestion, request logs, owner analytics (`apishield_analytics`) |
| `api-gateway` | `docker-api-gateway:latest` | 8080 | Edge Spring Cloud Gateway for Control Plane and Data Plane |
| `frontend` | `docker-frontend:latest` | 80 | Production React SPA served via Nginx reverse proxy |
| `prometheus` *(optional)* | `prom/prometheus:v2.51.0` | 9090 | Optional metrics scraper (`monitoring/`) |
| `grafana` *(optional)* | `grafana/grafana:10.4.0` | 3000 | Optional dashboard UI (`monitoring/`) |

---

## 4. Services Overview

- **Internal Only (`ClusterIP`)**: `mysql`, `redis`, `kafka`, `discovery-server`, `user-service`, `api-registry-service`, `subscription-service`, `api-key-service`, `payment-service`, `notification-service`, `analytics-service`, and optional `prometheus` / `grafana`.
- **Exposed Entry Points (`NodePort`)**:
  - `frontend`: Port `80` $\rightarrow$ NodePort `30080`
  - `api-gateway`: Port `8080` $\rightarrow$ NodePort `30088`

---

## 5. ConfigMaps and Secrets

- **`configmaps/application-config.yaml` (`apishield-app-config`)**: Stores non-sensitive cluster DNS URLs (`DB_HOST`, `REDIS_HOST`, `KAFKA_BOOTSTRAP_SERVERS`, `EUREKA_SERVER_URL`, internal service URLs) and memory-tuned `JAVA_TOOL_OPTIONS` (`-Xms64m -Xmx160m -XX:+UseSerialGC`).
- **`configmaps/kafka-config.yaml` (`kafka-config` & `kafka-init-config`)**: Configures KRaft listeners (`PLAINTEXT://0.0.0.0:9092`, advertised as `kafka.apishield.svc.cluster.local:9092`) and holds `init-topics.sh`.
- **`configmaps/mysql-init-config.yaml` (`mysql-init-config`)**: Initializes all 7 logical databases (`01-init-databases.sql`) and creates the application MySQL user from Secret environment variables (`02-init-users.sh`).
- **`configmaps/redis-config.yaml` (`redis-config`)**: Sets `maxmemory 128mb`, `volatile-lru`, and AOF persistence.
- **`secrets/secrets.example.yaml` (`apishield-secrets`)**: Placeholder template for `DB_ROOT_PASSWORD`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `GATEWAY_INTERNAL_SECRET`, Razorpay keys, and `GRAFANA_ADMIN_PASSWORD`. Never commit real secrets.

---

## 6. Persistent Storage

Three `ReadWriteOnce` PersistentVolumeClaims preserve data across pod restarts (paired with `strategy: type: Recreate` so RWO volumes never deadlock during updates):
- `mysql-pvc` (`1Gi`) $\rightarrow$ `/var/lib/mysql`
- `redis-pvc` (`256Mi`) $\rightarrow$ `/data`
- `kafka-pvc` (`1Gi`) $\rightarrow$ `/var/lib/kafka/data`

---

## 7. Building & Loading Images into Minikube

Existing `docker-*` images built on `2026-11-23` predate recent application fixes (Razorpay UPI QR/Intent configuration, ₹99 paise pricing, owner analytics filtering, Kafka event fixes, and gateway redirect handling). **Rebuild all 10 application images and load both application and infrastructure images into Minikube before deploying:**

```powershell
# 1. Rebuild all 10 application images with the latest source code
docker compose -f infrastructure/docker/docker-compose.yml build `
  discovery-server user-service api-registry-service subscription-service `
  api-key-service payment-service notification-service analytics-service `
  api-gateway frontend

# 2. Load infrastructure images into Minikube
minikube image load mysql:8.0
minikube image load redis:7.2-alpine
minikube image load apache/kafka:3.7.0

# 3. Load all 10 rebuilt APIShield images into Minikube
$appImages = @(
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
foreach ($img in $appImages) {
  Write-Host "Loading $img into Minikube..." -ForegroundColor Cyan
  minikube image load $img
}

# 4. Verify loaded images inside Minikube
minikube image ls | Select-String "docker-|mysql|redis|kafka"
```

---

## 8. Exact Deployment Commands

### Step 1: Prepare Secrets (do not commit `secrets.yaml`)
Option A — copy template and edit values:
```powershell
Copy-Item infrastructure\kubernetes\secrets\secrets.example.yaml infrastructure\kubernetes\secrets\secrets.yaml
notepad infrastructure\kubernetes\secrets\secrets.yaml
```

Option B — create secret directly from your local `.env` or parameters without writing plaintext files:
```powershell
kubectl apply -f infrastructure\kubernetes\namespace.yaml
kubectl create secret generic apishield-secrets -n apishield `
  --from-literal=DB_ROOT_PASSWORD="<your_root_password>" `
  --from-literal=DB_USERNAME="apishield" `
  --from-literal=DB_PASSWORD="<your_db_password>" `
  --from-literal=JWT_SECRET="<your_jwt_secret>" `
  --from-literal=GATEWAY_INTERNAL_SECRET="<your_internal_secret>" `
  --from-literal=RAZORPAY_KEY_ID="<your_razorpay_key_id>" `
  --from-literal=RAZORPAY_KEY_SECRET="<your_razorpay_key_secret>" `
  --from-literal=RAZORPAY_WEBHOOK_SECRET="<your_razorpay_webhook_secret>" `
  --from-literal=GRAFANA_ADMIN_PASSWORD="<your_grafana_password>"
```

### Step 2: Deploy Core Platform
```powershell
.\infrastructure\kubernetes\scripts\deploy.ps1
```
*(Optional monitoring stack if extra RAM is available: `.\infrastructure\kubernetes\scripts\deploy.ps1 -IncludeMonitoring`)*

---

## 9. Exact Verification Commands

```powershell
# Check all pods, services, PVCs, and events
.\infrastructure\kubernetes\scripts\status.ps1

# Verify Eureka registered services
kubectl port-forward -n apishield svc/discovery-server 8761:8761
# Open http://localhost:8761 in browser (or query /eureka/apps)
```

---

## 10. Accessing the Frontend

```powershell
# Recommended on Windows Minikube Docker driver:
minikube service frontend -n apishield

# Or via stable localhost port-forward:
kubectl port-forward -n apishield svc/frontend 5173:80
# Then open http://localhost:5173
```

---

## 11. Accessing Eureka Dashboard

```powershell
kubectl port-forward -n apishield svc/discovery-server 8761:8761
# Open http://localhost:8761
```

---

## 12. Inspecting Logs

```powershell
# Interactive selector
.\infrastructure\kubernetes\scripts\logs.ps1

# Direct service log tail / follow
.\infrastructure\kubernetes\scripts\logs.ps1 -Service api-gateway -Tail 150
.\infrastructure\kubernetes\scripts\logs.ps1 -Service analytics-service -Follow
```

---

## 13. Stopping & Restarting APIShield

To pause deployments without losing PVC data (`mysql-pvc`, `redis-pvc`, `kafka-pvc`):
```powershell
# Scale down application workloads to 0
kubectl scale deployment --all --replicas=0 -n apishield

# Restart infrastructure first, then discovery and services:
.\infrastructure\kubernetes\scripts\deploy.ps1 -SkipImageCheck
```

---

## 14. Cleanup (APIShield Namespace Only)

Removes **only** the `apishield` namespace and its resources. Your Minikube cluster and `ms23cs063` remain completely untouched:
```powershell
.\infrastructure\kubernetes\scripts\cleanup.ps1
```

---

## 15. Demonstrating All 5 Evaluation Criteria

### Criterion 1: Deploy Application on Minikube (5 Marks)
```powershell
.\infrastructure\kubernetes\scripts\status.ps1
kubectl get pods -n apishield
```
Show all pods `Running` and `READY 1/1` in namespace `apishield`, and open the Frontend via `minikube service frontend -n apishield`.

### Criterion 2: Separate Database for Each Service (4 Marks)
Verify all 7 logical schemas exist inside MySQL and each microservice populates its own Flyway tables in its own database:
```powershell
$mysqlPod = kubectl get pod -n apishield -l app=mysql -o jsonpath='{.items[0].metadata.name}'
kubectl exec -n apishield $mysqlPod -- sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "SHOW DATABASES;"'
kubectl exec -n apishield $mysqlPod -- sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema LIKE '\''apishield_%'\'' ORDER BY table_schema, table_name;"'
```

### Criterion 3: Synchronous & Asynchronous Communication (4 Marks)
First forward the API Gateway port in a separate PowerShell terminal:
```powershell
kubectl port-forward -n apishield svc/api-gateway 8080:8080
```
- **Synchronous Test** (Gateway $\rightarrow$ `api-registry-service` / `user-service`):
  ```powershell
  curl.exe -s http://localhost:8080/
  curl.exe -s http://localhost:8080/api/v1/catalog
  ```
- **Asynchronous Test** (Kafka Topics + Gateway/Payment Events $\rightarrow$ `analytics-service` / `notification-service`):
  1. Verify all 7 topics in Kafka:
     ```powershell
     $kafkaPod = kubectl get pod -n apishield -l app=kafka -o jsonpath='{.items[0].metadata.name}'
     kubectl exec -n apishield $kafkaPod -- /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list
     ```
  2. Call a published API via `/gateway/{apiSlug}/...` using a valid `X-API-Key`, then inspect logs showing async telemetry production and consumption:
     ```powershell
     .\infrastructure\kubernetes\scripts\logs.ps1 -Service api-gateway -Tail 30
     .\infrastructure\kubernetes\scripts\logs.ps1 -Service analytics-service -Tail 30
     ```

### Criterion 4: Resilience — One Service Down While Others Keep Working (4 Marks)
1. Scale down a non-critical downstream service (e.g., `notification-service` or `analytics-service`):
   ```powershell
   kubectl scale deployment notification-service -n apishield --replicas=0
   kubectl get pods -n apishield -l app=notification-service
   ```
2. Verify other independent services (`user-service`, `api-registry-service`, `api-gateway`) continue serving requests normally:
   ```powershell
   curl.exe -i http://localhost:8080/api/v1/catalog
   ```
3. Restore the scaled-down service:
   ```powershell
   kubectl scale deployment notification-service -n apishield --replicas=1
   kubectl wait --for=condition=available deployment/notification-service -n apishield --timeout=120s
   ```

### Criterion 5: Authentication at API Gateway (3 Marks)
- **Data Plane API Key Enforcement (`/gateway/{apiSlug}/**`)**:
  ```powershell
  # 1. Missing X-API-Key -> 401 Unauthorized
  curl.exe -i "http://localhost:8080/gateway/<your-api-slug>/<endpoint>"

  # 2. Invalid X-API-Key -> 401 Unauthorized
  curl.exe -i "http://localhost:8080/gateway/<your-api-slug>/<endpoint>" -H "X-API-Key: ash_live_invalid_key"

  # 3. Valid X-API-Key -> 200 OK (proxied upstream response)
  curl.exe -i "http://localhost:8080/gateway/<your-api-slug>/<endpoint>" -H "X-API-Key: <your-valid-api-key>"
  ```
- **Control Plane JWT Enforcement via Gateway (`/api/v1/users/me` & `/api/v1/admin/**`)**:
  ```powershell
  # 1. Unauthenticated request -> 401 Unauthorized
  curl.exe -i http://localhost:8080/api/v1/users/me

  # 2. Login to obtain JWT accessToken
  $loginResp = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"<user-email>","password":"<user-password>"}'
  $token = $loginResp.accessToken

  # 3. Authenticated request with Bearer JWT -> 200 OK
  curl.exe -i http://localhost:8080/api/v1/users/me -H "Authorization: Bearer $token"

  # 4. Role-protected admin endpoint with non-admin JWT -> 403 Forbidden
  curl.exe -i http://localhost:8080/api/v1/admin/users -H "Authorization: Bearer $token"
  ```
