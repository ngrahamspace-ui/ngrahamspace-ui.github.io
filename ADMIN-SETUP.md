# Wedding admin

The admin lives at `/admin/`. It manages guests, invitation parties, individual RSVPs, menus, notes, notification status and a seating plan with ten seats per table.

## Run the local workspace

Use Node 24 or later:

```powershell
npm.cmd run dev:admin
```

Open <http://127.0.0.1:4173/admin/>. The guest form is at <http://127.0.0.1:4173/rsvp-preview>.

This loopback-only workspace saves data to `.private/wedding-preview.sqlite`. It is not a hosted admin service and must not be exposed using port forwarding or a public tunnel. The local server serves only approved website files, refuses other Host headers and requires a same-origin custom header for admin requests. The production app uses Supabase authentication and an explicit admin membership check.

The supplied 109 guests and 58 estimated parties are in `.private/guest-import.json`. The local server imports them on its first run. Original spellings and notes are retained. Groups are unconfirmed until reviewed. Niamh and Erol have evening invitations based on the supplied notes; review the remaining invitation types. Unspecified plus-ones were retained as notes, not invented as extra guests. The prepared source file is private and excluded from Git and Pages.

## Use the UI

- **Add guest:** type the name, choose an existing party or create a new one in the same save. A new party is available for RSVP by default. A guest added to an unconfirmed imported party becomes available when that party is confirmed.
- **Edit names:** Guests → Edit. Only the current name matches public lookup; the original entry remains in private notes.
- **Regroup guests:** select one or more names in Guests, choose the destination party and click Move guests. A guest always belongs to exactly one invitation.
- **Review estimates:** RSVP parties → Edit party → check the group and mark it available for RSVP.
- **Day/evening:** set each guest's invitation type. Evening-only attendees are excluded from seated-meal totals and the seating pool.
- **Manual replies:** edit attendance, meals and needs in the guest editor. Missing meal choices remain in Follow-ups.
- **Seat planning:** select unseated guests individually or by party, choose a table and assign them together. More than ten cannot be assigned. Pending guests are provisional. Archiving, declining or changing a guest to evening-only clears their seat.
- **Archive:** retains the record and activity history, but removes the guest from lookup and active totals. Restore through the Archived guests filter.
- **Export:** CSV lists for catering, meals, seating and outstanding replies. A JSON backup can be imported into an empty workspace. Caterer exports omit contact details and admin notes.

## Connect Supabase

The browser UI and edge function are implemented. A Supabase project and approved admin user are required before live data can be accepted. Until `scripts/rsvp-config.js` is configured, the public RSVP remains the existing sample-only trial and the hosted admin cannot sign in.

1. Create a Supabase project in your own organization. Apply `supabase/migrations/202612200001_wedding_admin.sql` using the connected Supabase tools or SQL editor. This creates private tables, a transaction function, rate limits, response sessions and a durable notification queue. No guest names or emails are embedded in the migration.
2. Create/invite each admin user through Supabase Auth. The account owner sets their own password. Add that user's Auth UUID to the allowlist using the SQL editor:

   ```sql
   insert into public.wedding_admins(user_id) values ('ADMIN-AUTH-USER-UUID');
   ```

   Auth sign-in alone never grants admin access. All admin operations verify both the JWT against Supabase Auth and membership in `wedding_admins`. Guest requests never receive table access or service credentials.
3. Deploy `supabase/functions/wedding-api/index.ts` as `wedding-api`, with gateway JWT verification disabled as declared in `supabase/config.toml`. The function handles anonymous guest requests and verifies admin authentication itself. Include its `_shared/application.mjs` and `scripts/wedding-model.mjs` relative imports in the deployment bundle. For CLI deployment, the documented command is `supabase functions deploy wedding-api --no-verify-jwt`; check the installed CLI's help for its target and confirmation options.
4. Configure the function's environment. Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; never copy the service key into browser settings.

   | Variable | Value |
   | --- | --- |
   | `WEDDING_ALLOWED_ORIGINS` | `https://nickandbelinda.com,https://www.nickandbelinda.com,https://ngrahamspace-ui.github.io` (retain only domains actually in use) |
   | `WEDDING_SITE_URL` | `https://nickandbelinda.com/` |
   | `WEDDING_ADMIN_EMAILS` | Comma-separated notification recipients from the private admin settings file |
   | `RESEND_API_KEY` | Sending-service credential, configured as a secret |
   | `WEDDING_FROM_EMAIL` | A sender on a domain verified with the sending service |

5. Set only `supabaseUrl` and `publishableKey` in `scripts/rsvp-config.js`. These are public connection settings. This file is loaded by both the existing invitation entry page and its source template; no preview password is needed to update backend connection settings.
6. Open `/admin/` and sign in. Import `.private/guest-import.json` through Exports, or import a JSON backup of any local edits. The import is atomic and only allowed in an empty workspace. Review the estimated groups, email addresses and day/evening designations.
7. Verify access with an unapproved account and anonymous requests, then test a disposable invitation end to end: lookup, RSVP, confirmation, amendment, dashboard totals and seating. Confirm the live database's table grants and RLS remain private. These hosted checks have not yet been run without a connected project.
8. Publish the website changes through the existing GitHub Pages workflow after the backend is verified. Never commit `.private/`, `outputs/`, database files or secret environment variables.

## RSVP behavior

Any exact active guest name in a confirmed party can locate the invitation. Name lookup is not strong identity verification; it only returns the party's names and invitation types, never saved responses or notes. Name collisions across parties are rejected rather than guessed. Initial guest sessions expire after 30 minutes, and public requests are rate-limited in the database. A full household response is validated and saved in one transaction.

After a party has replied, entering a name alone cannot amend or read the reply. A private amendment link is returned on the success screen and included in the confirmation email when sending is configured. Keep that link private. Each successful amendment replaces it. Changing a party's roster invalidates earlier sessions; the couple can make further changes through admin. Responses and meals are counted from the latest saved guest records, while previous versions remain in private activity history. Stale admin saves are rejected instead of overwriting newer data.

Emails are queued in the same transaction as the RSVP and sent after saving. Sending failures remain in Activity and can be retried by an admin. An email provider accepting a message is shown as Sent; this implementation does not ingest delivery/bounce webhooks or read Gmail. No reminder messages are sent automatically.

The requested admin addresses and notification recipients are recorded in `.private/admin-settings.json`, not in public source. Gmail's `+RSVP` alias delivers to the original inbox and can be filtered into a label; the normal address is used for admin sign-in.

## Verification

```powershell
npm.cmd test
```

The admin tests cover capacity and atomic assignment, archiving/restoring, live name lookup after edits, duplicate names, full response validation, token replay and amendments, authentication and origin rejection, stale saves, email failure persistence, HTML/CSV escaping, UI guest editing and seating, private-file blocking and SQLite restart persistence. Local tests do not establish hosted Supabase permissions or actual email delivery; complete step 7 before accepting real replies.

Official references: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Edge Functions](https://supabase.com/docs/guides/functions), [Resend sending API](https://resend.com/docs/api-reference/emails/send-email).
