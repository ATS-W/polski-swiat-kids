# Parent accounts and shared child profiles

## Product rules

- The public child-facing site has three top-level areas: Polish, English, and Parents.
- A child profile is not a login account. It is a learning profile managed by adults.
- Each child has one owner parent and may have a second parent/guardian on a separate account.
- Both linked adults see the same Polish and English progress for that child.
- The owner creates a child profile and invites the second adult. The second adult must sign in to their own account and accept a one-time invitation.
- A parent can have access to multiple child profiles.
- Do not use a child's email address. Use a nickname only; do not collect address, school, phone, photos, or precise location.

## Access model

Supabase Auth authenticates adult accounts. PostgreSQL Row Level Security (RLS) is the enforcement layer:
- A parent can read only child profiles for which a row exists in `child_guardians`.
- The first parent is recorded as `owner`; the invited second parent is recorded as `guardian`.
- Both roles can read and update learning progress.
- Only the owner can rename/delete a child profile and create invitations.
- Invitation tokens are random, single-use, time-limited, and stored only as SHA-256 hashes.
- The invite is accepted by an authenticated second parent; the database function checks expiry and consumes it atomically.
- The browser must never receive a Supabase service-role/secret key. Only the public publishable/anon key may be used in the client, with RLS enabled.

The schema is in `supabase/migrations/202612110001_parent_profiles.sql`.

## Device model

For the first version, a parent signs in on the child's tablet/computer, selects the child profile, and switches to child mode. The adult session stays on that device, while the parent area is protected by a separate parent-mode confirmation. Another parent can sign in on their own device and see the same profile through their own account.

The parent-mode screen lock is a usability safeguard, not a replacement for server-side RLS. A device session must be signed out when the family no longer controls the device.

## Progress model

Progress is keyed by `child_id + language + lesson/word`, not by browser storage:
- `word_progress`: seen count, first-try correct count, errors, streak, mastery.
- `lesson_progress`: started/completed state, stars, XP, completion timestamp.
- `language` is constrained to `pl` or `en`.

Legacy localStorage data must remain available until a parent explicitly chooses to import it into a selected child profile. Never silently assign old browser progress to a child.

## Setup and cost

Supabase Free currently includes 500 MB database storage and 50,000 monthly active users. Free projects may pause after a week of low activity, and automatic backups are not included. It is suitable for a small prototype, but it is not an uptime guarantee. Check current plan limits before relying on it for regular family use.

An adult account owner should create and administer the Supabase project. Do not put credentials in GitHub issues, chat messages, source files, or browser-visible environment variables. The Supabase project URL and public client key are browser-visible by design; RLS policies protect the data. A service-role/secret key must stay server-side and must never be added to a `VITE_` variable.
