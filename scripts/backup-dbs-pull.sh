#!/bin/bash
# The nightly iCloud backup (plans/railway-cutover.md, Phase 4 step 9).
# Production runs on Railway, so this downloads Railway's own nightly snapshot
# into iCloud:
#
#   <iCloud>/Backups/central-flock/<date>/central-flock.db
#   <iCloud>/Backups/central-flock/<date>/uploads.tar.gz
#
# Run by launchd (cc.cgen.central-flock-backup) at 03:00, or by hand:
#
#   bash scripts/backup-dbs-pull.sh
#
# 1. Waits (up to WAIT_SECONDS) for tonight's snapshot: Railway takes it at
#    03:00 New York time, writing .tmp files and renaming them when complete,
#    so a night counts once both final files are in its folder.
# 2. Downloads both files with the Railway CLI (no ssh needed).
# 3. Checks the DB's integrity before it replaces anything in iCloud.
# 4. Keeps the newest KEEP dated folders, without listing
#    the iCloud folder (see the note at step 4).
# 5. Loads the same copy into staging and redeploys it (RUNBOOK → "Load real
#    data into staging"), so staging starts each day on last night's data.
#    STAGING_REFRESH=0 skips it.
# Alerts n8n when the snapshot is stale, missing or broken, when the
# Railway volume is VOLUME_ALERT_PCT (default 80) percent full or more, and
# when the staging refresh fails.
#
# Uses the Railway CLI's saved login (railway login, as this Mac user).
# BACKUP_DEST overrides the iCloud folder (for testing).

set -euo pipefail

RAILWAY="${RAILWAY_BIN:-/opt/homebrew/bin/railway}"
REPO=/Users/cgen01/repos/cgen/central-flock
VOLUME=central-flock-volume
DEST="${BACKUP_DEST:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/Backups/central-flock}"
KEEP=5
WAIT_SECONDS="${WAIT_SECONDS:-1800}"
ALERT_URL=https://workflows.cgen.cc/webhook/3a5d87df-b435-4ac8-831c-e729a3632af0

cd "$REPO" # the CLI finds the linked project from this folder
log() { echo "[backup-pull $(date '+%Y-%m-%d %H:%M:%S')] $*"; }

alert() {
  local event=$1 message=$2
  log "ALERT: $message"
  curl -fsS -X POST -H 'Content-Type: application/json' --max-time 15 \
    -d "{\"source\": \"central-flock-backup\", \"host\": \"$(hostname -s)\", \"timestamp\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\", \"event\": \"$event\", \"message\": \"$message\"}" \
    "$ALERT_URL" >/dev/null || log "Alert webhook failed (non-fatal)."
}

vol() { "$RAILWAY" volume files --volume "$VOLUME" "$@" 2>/dev/null; }

# Newest dated folder whose snapshot is complete (both final files present).
newest_complete() {
  local days day
  days=$(vol list /backups --json | grep -o '"name": "20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]"' | grep -o '20[0-9-]*' | sort -r) || return 0
  for day in $days; do
    local files
    files=$(vol list "/backups/$day" --json) || continue
    if echo "$files" | grep -q '"name": "central-flock.db"' && echo "$files" | grep -q '"name": "uploads.tar.gz"'; then
      echo "$day"
      return 0
    fi
  done
}

# --- 0. Volume usage ----------------------------------------------------------
# Railway has no usage alerts for a service volume, so check it here, before
# anything that can exit early. Never fails the backup; a CLI error just skips it.
VOLUME_ALERT_PCT="${VOLUME_ALERT_PCT:-80}"
check_volume_usage() {
  local json used size pct
  json=$("$RAILWAY" volume list --json 2>/dev/null) || { log "Volume usage: railway volume list failed; skipped."; return 0; }
  # || true: under set -e + pipefail a grep with no match would abort the whole backup.
  used=$(echo "$json" | grep -o '"currentSizeMB": *[0-9.]*' | head -1 | awk -F: '{print int($2)}' || true)
  size=$(echo "$json" | grep -o '"sizeMB": *[0-9.]*' | head -1 | awk -F: '{print int($2)}' || true)
  if [ -z "$used" ] || [ -z "$size" ] || [ "$size" -le 0 ]; then
    log "Volume usage: could not read sizes; skipped."
    return 0
  fi
  pct=$((used * 100 / size))
  log "Volume usage: $VOLUME at $pct% ($used of $size MB)."
  if [ "$pct" -ge "$VOLUME_ALERT_PCT" ]; then
    alert volume_usage_high "Railway volume $VOLUME is at $pct% ($used of $size MB; alert at $VOLUME_ALERT_PCT%). Nightly snapshots in /data/backups are most of it. Grow the volume or lower KEEP_DAYS in server/services/db-snapshot.ts."
  fi
  return 0
}
check_volume_usage

# --- 1. Wait for tonight's snapshot ---------------------------------------
TODAY=$(TZ=America/New_York date +%Y-%m-%d)
deadline=$(($(date +%s) + WAIT_SECONDS))
while :; do
  DAY=$(newest_complete)
  [ "$DAY" = "$TODAY" ] && break
  [ "$(date +%s)" -ge "$deadline" ] && break
  sleep 60
done

if [ -z "$DAY" ]; then
  alert backup_pull_failed "No complete snapshot on Railway (or the CLI is not logged in). Nothing pulled."
  exit 1
fi
[ "$DAY" != "$TODAY" ] && alert backup_pull_stale "Tonight's Railway snapshot is missing; pulling the newest, $DAY."

# --- 2. Download ------------------------------------------------------------
mkdir -p "$DEST"
# Not a dot name: iCloud Drive marks dot-named items hidden while they sync, and
# the flag stayed on the dated folder after the rename, hiding it in Finder.
TMP="$DEST/$DAY.partial"
rm -rf "$TMP"
mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT

vol download "/backups/$DAY/central-flock.db" "$TMP/central-flock.db" --overwrite >/dev/null
vol download "/backups/$DAY/uploads.tar.gz" "$TMP/uploads.tar.gz" --overwrite >/dev/null

# --- 3. Check before replacing anything -------------------------------------
if [ "$(/usr/bin/sqlite3 "$TMP/central-flock.db" 'pragma integrity_check' 2>&1)" != "ok" ]; then
  alert backup_pull_failed "Railway snapshot $DAY failed its integrity check. Previous iCloud backups kept."
  exit 1
fi
if ! /usr/bin/tar -tzf "$TMP/uploads.tar.gz" >/dev/null 2>&1; then
  alert backup_pull_failed "Railway snapshot $DAY has an unreadable uploads.tar.gz. Previous iCloud backups kept."
  exit 1
fi
PEOPLE=$(/usr/bin/sqlite3 "$TMP/central-flock.db" 'select count(*) from people')
# Opening the WAL-mode copy above leaves empty -wal/-shm files beside it; the .db alone is complete.
rm -f "$TMP/central-flock.db-wal" "$TMP/central-flock.db-shm"

rm -rf "$DEST/$DAY"
mv "$TMP" "$DEST/$DAY"
trap - EXIT
log "Pulled $DAY: $(du -h "$DEST/$DAY/central-flock.db" | cut -f1) DB ($PEOPLE people), $(du -h "$DEST/$DAY/uploads.tar.gz" | cut -f1) uploads"

# --- 4. Keep the newest KEEP ------------------------------------------------
# Under launchd, macOS's iCloud Drive privacy rules let /bin/bash look up a
# path and change folders this job created, but not list $DEST (find and globs
# fail with "Operation not permitted") or change folders another app created.
# So probe each dated name in the last WINDOW days instead of listing.
WINDOW=60
dated_folders() {
  local i day
  for ((i = 0; i <= WINDOW; i++)); do
    day=$(date -j -v-"${i}"d -f %Y-%m-%d "$TODAY" +%Y-%m-%d)
    [ -d "$DEST/$day" ] && echo "$DEST/$day"
  done
  return 0
}

ALL=$(dated_folders)
PRUNE_FAILED=0
while IFS= read -r OLD; do
  [ -n "$OLD" ] || continue
  log "Pruning old backup: $OLD"
  rm -rf -- "$OLD" || PRUNE_FAILED=1
done < <(printf '%s\n' "$ALL" | tail -n +$((KEEP + 1)))
[ "$PRUNE_FAILED" = 1 ] &&
  alert backup_prune_failed "central-flock prune could not remove an old iCloud backup. Folders another app made must be deleted by hand in Finder."

FINAL_COUNT=$(dated_folders | grep -c . || true)
[ "$FINAL_COUNT" -ge 10 ] && alert backup_folder_count_exceeded "central-flock prune appears to be failing: $FINAL_COUNT dated backup folders found."
log "Done. $FINAL_COUNT dated folder(s) kept."

# --- 5. Refresh staging -----------------------------------------------------
# Staging imports <volume>/preview/incoming at boot (server/db/incoming-import.ts),
# running any migrations staging has that production hasn't yet, so a migration
# that breaks on real data fails staging's deploy the morning after it merges.
# -e must come right after `railway volume`: staging's volume has the same name
# as production's, and without -e the CLI targets the linked environment.
# A failure here alerts but never fails the backup, which is already safe in iCloud.
# The DB alone triggers the import (uploads are optional), so it goes up last:
# a half-done upload must never leave a DB that a later boot pairs with the
# wrong uploads. On any upload failure both incoming files are removed, which
# also clears a pair left by an earlier night whose redeploy failed.
staging_vol() { "$RAILWAY" volume -e staging files --volume "$VOLUME" "$@" >/dev/null 2>&1; }
if [ "${STAGING_REFRESH:-1}" = 1 ]; then
  uploaded=1
  for f in uploads.tar.gz central-flock.db; do
    staging_vol upload "$DEST/$DAY/$f" "/preview/incoming/$f" --overwrite || { uploaded=0; break; }
  done
  if [ "$uploaded" = 0 ]; then
    staging_vol delete /preview/incoming/central-flock.db --yes || true
    staging_vol delete /preview/incoming/uploads.tar.gz --yes || true
    alert staging_refresh_failed "Could not upload the $DAY backup to staging, so staging keeps its older data. Steps: RUNBOOK.md, Load real data into staging."
  elif "$RAILWAY" redeploy --environment staging --service central-flock --yes >/dev/null 2>&1; then
    log "Staging: loaded $DAY and redeployed."
  else
    alert staging_refresh_failed "Uploaded the $DAY backup to staging but the redeploy failed. It loads at staging's next deploy; redeploy it from Railway to load it now."
  fi
fi
