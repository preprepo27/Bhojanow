#!/bin/bash
# Runs once, when the database volume is first created.
# Gives each service its own database and login.
set -euo pipefail

for name in users restaurants orders payments deliveries notifications; do
  psql -v ON_ERROR_STOP=1 -v name="$name" -v pass="$SERVICE_DB_PASSWORD" --username postgres <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'pass';
CREATE DATABASE :"name" OWNER :"name";
REVOKE CONNECT ON DATABASE :"name" FROM PUBLIC;
SQL
done
