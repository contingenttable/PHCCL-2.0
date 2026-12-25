#!/bin/bash
# Builds a scratch database per suite from the stub + every migration and runs the access-control suites.
#   PGHOST_DIR=/tmp PGPORT_T=54329 bash supabase/tests/run.sh          (needs a local PostgreSQL 15+ superuser "pgtest"; never point it at the real project)
cd "$(dirname "$0")" || exit 1
H=${PGHOST_DIR:-/tmp}; P=${PGPORT_T:-54329}; Q="psql -h $H -p $P -U pgtest -X -q -v ON_ERROR_STOP=1"; bad=0
for s in attack match-assignment owner-player studio; do
  db=phccl_${s//-/_}; export DBN=$db
  $Q -d postgres -c "drop database if exists $db" -c "create database $db" 2>/dev/null
  $Q -d $db -f stub-supabase.sql -c "create extension if not exists pgcrypto with schema extensions; grant usage on schema extensions to public" 2>/dev/null
  for f in ../migrations/0*.sql; do
    { echo "set search_path=public,extensions;"; sed "s/pw text:='CHANGE-ME-BEFORE-RUNNING'/pw text:='local-test-only-pass-1'/" "$f"; } | $Q -d $db -f - >/dev/null 2>/tmp/phccl-mig.err || { echo "MIGRATION FAILED $f"; head -5 /tmp/phccl-mig.err; exit 1; }
  done
  bash $s-suite.sh > /tmp/$db.log 2>&1; grep '^FAIL' /tmp/$db.log && bad=1; echo "$s: $(tail -1 /tmp/$db.log)"
done
exit $bad
