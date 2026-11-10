#!/bin/sh
docker rm -f sdlab-postgres sdlab-redis sdlab-redpanda
docker network rm sdlab
