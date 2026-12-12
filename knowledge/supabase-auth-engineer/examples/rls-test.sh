#!/bin/bash
# Creates a throwaway local database, runs rls-test.sql, drops it. Needs a local Postgres (psql).
set -e
cd "$(dirname "$0")"
DB=leadfinder_rls_test_$$
createdb "$DB"
trap 'dropdb "$DB"' EXIT
psql -q -X -d "$DB" -f rls-test.sql
