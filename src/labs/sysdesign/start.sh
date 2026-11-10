#!/bin/sh
# Starts the three lab containers on localhost-only ports. Stop with ./stop.sh
set -e
docker network create sdlab >/dev/null 2>&1 || true
docker run -d --name sdlab-postgres --network sdlab -p 127.0.0.1:55432:5432 \
  -e POSTGRES_DB=margin -e POSTGRES_USER=margin -e POSTGRES_PASSWORD=localdev postgres:17-alpine
docker run -d --name sdlab-redis --network sdlab -p 127.0.0.1:56379:6379 redis:7.4-alpine
docker run -d --name sdlab-redpanda --network sdlab -p 127.0.0.1:59092:9092 redpandadata/redpanda:v26.2.4 \
  redpanda start --mode dev-container --smp 1 --kafka-addr 0.0.0.0:9092 --advertise-kafka-addr localhost:59092
until docker exec sdlab-postgres pg_isready -U margin >/dev/null 2>&1; do sleep 1; done
docker ps --filter name=sdlab --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'
