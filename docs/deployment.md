# SudsFlow Production Deployment & Backup Guide

## 1. AWS / Docker Production Architecture
- **Database**: Amazon RDS PostgreSQL 16 (Multi-AZ, automated daily snapshots + 7-day PITR).
- **Cache / Queues**: Amazon ElastiCache Redis 7 for BullMQ reminder & daily report queues.
- **Storage**: Private S3 bucket (`STORAGE_PROVIDER=s3`) with pre-signed URLs for vehicle photos & receipts.
- **Compute**: ECS Fargate or EC2 running `docker/docker-compose.prod.yml` behind an HTTPS ALB (TLS 1.3).

## 2. Environment Validation
Set `NODE_ENV=production` and generate strong 64-char secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `COOKIE_SECRET`. The API validates all variables via Zod at startup and **refuses to start** if production uses default secrets.

## 3. Running Production Stack with Docker
```bash
cp .env.example .env
# Edit .env with RDS DATABASE_URL, REDIS_URL, WhatsApp Cloud API tokens, and strong JWT secrets
docker compose -f docker/docker-compose.prod.yml up -d --build
```

## 4. Database Backup & Restore
```bash
# Daily pg_dump backup
pg_dump "$DATABASE_URL" --format=custom --file="sudsflow-$(date +%F).dump"

# Restore verification
pg_restore --clean --if-exists --dbname="$TARGET_DATABASE_URL" "sudsflow-2026-12-05.dump"
```
