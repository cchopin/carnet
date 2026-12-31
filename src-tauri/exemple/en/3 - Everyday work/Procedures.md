---
type: procedure
base: ATLAS
server: srv-atlas-02
file:
---
# Procedures

This note is itself a procedure. Its header declares three values, `base`, `server` and `file`: fill them in the fields above, and they take their place wherever the note writes their name between two pairs of braces.

The "Run" button, at the top right, makes a dated copy of it and shows its steps one by one. The time of each step is written for you. This note itself does not change.

## Before starting

- [ ] Tell the team that {{base}} will be stopped

## Steps

1. Stop the application on {{server}}

   ```bash
   ssh {{server}} sudo systemctl stop atlas
   ```

2. Restore the backup

   ```bash
   pg_restore --clean --dbname={{base}} "{{file}}"
   ```

3. Start the application again

   ```bash
   ssh {{server}} sudo systemctl start atlas
   ```

## Checks

- [ ] Sign in and open a record

## Rollback

1. Restore the backup from the day before

These fallback steps are not counted in the run. See also [[Incident - failed backup]].

Next: [[Tables]].
