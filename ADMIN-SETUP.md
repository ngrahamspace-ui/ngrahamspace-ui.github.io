# Wedding workspace

The shared admin is hosted at:
https://nick-belinda-wedding-workspace.urbanplum128.chatgpt.site/admin/

Open it and sign in with ChatGPT using an approved admin email. There is no Supabase project, database dashboard or separate admin password to set up. The two approved email addresses are held in hosted secrets. Both administrators use the same saved guest records.

The existing wedding website stays on GitHub Pages. Its `/admin/` page redirects to the hosted workspace. The public RSVP form calls the managed service; no service credentials are exposed in the website. The existing invitation password remains in place.

## Using the workspace

- **Guests:** add or edit names, invitation type, attendance, food and notes. New guests in a confirmed party become available for RSVP after saving.
- **RSVP parties:** drag names from the guest finder or another party onto their destination group. Select multiple names to drag them together. Search guests separately from destination parties. For touch or keyboard use, select names and choose **Move selected here**. Review estimated groups and mark each available for RSVP.
- **Overview:** total invited, received replies, attending, declining, awaiting replies, day/evening totals and outstanding details.
- **Food & drink:** starter, main and wine counts, children, missing choices and dietary/accessibility notes.
- **Seating:** round tables show ten numbered seats. Drag a guest onto an empty seat, onto another guest to swap places, or onto the table centre for the next free place. Drag several selected guests to a table centre to seat them together. Drag seated guests back to the unseated list to remove their places. Touch and keyboard users can select names and use the table controls or click an empty seat for a single guest. Pending places appear amber; declining or evening-only guests cannot occupy day seats. Changes save automatically, and a table cannot exceed ten.
- **Activity:** saved RSVPs and admin edits appear here. The dashboard refreshes every 30 seconds while open and idle; Refresh also checks immediately.
- **Exports:** named catering, seating, outstanding replies and JSON backups. Download backups regularly.

The supplied list contains **109 guests in 58 estimated RSVP parties**. Plus-one notes did not create invented names. Review spellings, group membership and day/evening invitations before confirming imported groups. Niamh and Erol were marked evening-only from the original notes.

A hosting-verification guest is archived and excluded from invitation and attendance totals. Its test response is retained in activity for an honest audit history.

## RSVP privacy and updates

Any exact active name in a confirmed party can locate that invitation. This returns only household names and invitation types. Name lookup is not strong identity verification. Duplicate names across parties are rejected. It never reveals saved dietary information, contact details or private notes.

The whole household response is validated and committed together. A private amendment link appears after submission; guests should save it. Each successful amendment replaces the previous link. Changing a party's roster invalidates older links. Administrators can also update records directly. Conflicting saves are rejected rather than overwriting newer changes.

The service rate-limits public requests in the database. Admin routes require a platform-verified identity whose email is in the server-side allowlist. Public access to the RSVP service does not make admin records public.

## Notifications

Dashboard activity works without an email account or email-service setup. Automatic Gmail emails are **off**. Guest confirmation messages are retained in a queue, but are not delivered. Guests can save the amendment link on the success screen. No Gmail inbox access, reminders or email sending is enabled.

If email delivery is added later, use a verified sending service. The requested Gmail `+RSVP` notification alias and backup recipient are recorded privately. This is optional and does not affect saving responses or dashboard statistics.

## Local preview

Run `npm.cmd run dev:admin`, then open:

- http://127.0.0.1:4173/admin/
- http://127.0.0.1:4173/rsvp-preview#rsvp

This is a separate, loopback-only SQLite sandbox at `.private/wedding-preview.sqlite`. Local edits do not change the hosted guest list. Use the HTTPS workspace above for real wedding planning. A `file:///` URL is unsuitable for testing the RSVP service.

## Maintenance

The managed Site has project ID `appgprj_6b27297a49888191aed5b8ba4ac5d06b`. Its own source repository is checked out at `.private/managed-wedding-admin`. Keep that Site ID and database binding `DB` on updates. `npm.cmd run build:managed` prepares its source from this repository. Publish that checkout through the Sites source helper and native deployment tools; a GitHub push updates only the wedding front end.

The database schema lives in ordered, immutable migrations under the managed checkout's `drizzle/` directory. Add migrations for later schema changes. Guest records are stored in the hosted database, not in source code. The temporary initial-import credential is removed after setup.

Run `npm.cmd test` for the wedding website and RSVP/admin checks, and `npm.cmd run test:managed` for D1 transaction, authorization and hosted UI checks. Hosted verification also exercised a saved guest RSVP, dashboard activity and anonymous admin rejection. No actual email delivery was tested or enabled.
