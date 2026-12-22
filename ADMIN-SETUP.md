# Wedding workspace

The shared admin is hosted at:
https://nick-belinda-wedding-workspace.urbanplum128.chatgpt.site/admin/

Open it and sign in with ChatGPT using an approved admin email. There is no Supabase project, database dashboard or separate admin password to set up. The two approved email addresses are held in hosted secrets. Both administrators use the same saved guest records.

The existing wedding website stays on GitHub Pages. Its `/admin/` page redirects to the hosted workspace. The public RSVP form calls the managed service; no service credentials are exposed in the website. The existing invitation password remains in place.

## Using the workspace

- **Guests:** add or edit names, invitation type, attendance, food and notes. Choose **Solo (own RSVP)** when a new guest does not share an invitation. New guests in a confirmed invitation become available for RSVP after saving.
- **RSVP groups & solos:** the Solo section lists people with individual RSVPs. Drag a guest from a group onto **Drop guests here for their own RSVP**, or select names and choose **Move selected to Solo**. Moving several people to Solo gives each their own invitation and preserves their saved details. Drag onto a group card or another solo guest to share an invitation. Search names using the Solo / All / Grouped filters. Review invitations before making them available for RSVP.
- **Overview:** total invited, received replies, attending, declining, awaiting replies, day/evening totals and outstanding details.
- **Food & drink:** starter, main and wine counts, children, missing choices and dietary/accessibility notes.
- **Seating:** nine guest tables show 12 numbered seats each, plus a sweetheart table with two seats. Drag a guest onto an empty seat, onto another guest to swap places, or onto the table centre for the next free place. Drag several selected guests to a table centre to seat them together. Drag seated guests back to the unseated list to remove their places. Touch and keyboard users can select names and use the table controls or click an empty seat for a single guest. Pending places appear amber; declining or evening-only guests cannot occupy day seats. Changes save automatically, and guest tables cannot exceed 12 and the sweetheart table cannot exceed two. Guests previously assigned to the removed tenth table or excess sweetheart seats return to the unseated list.
- **Activity:** saved RSVPs and admin edits appear here. The dashboard refreshes every 30 seconds while open and idle; Refresh also checks immediately.
- **Exports:** named catering, seating, outstanding replies and JSON backups. Download backups regularly.

The supplied list contains **109 guests in 58 estimated RSVP parties**. Plus-one notes did not create invented names. Review spellings, group membership and day/evening invitations before confirming imported groups. Niamh and Erol were marked evening-only from the original notes.

A hosting-verification guest is archived and excluded from invitation and attendance totals. Its test response is retained in activity for an honest audit history.

## RSVP privacy and updates

An exact active full name in a confirmed invitation can locate it. A first name or surname can also be used when it identifies exactly one active guest, including when the other part of a typed full name is misspelled. Conflicting first/surname matches are rejected. The guest must confirm **Is this you?** before a partial match opens an invitation. The server checks uniqueness and the invitation again at confirmation; the confirmation expires after ten minutes. Archived guests do not block a match. This is exact matching of name parts, rather than guessing similar spellings.

Solo guests see their own attendance and meal form and submit only their own RSVP. Group invitations return only household names and invitation types. Name lookup is not strong identity verification. Duplicate full names across invitations are rejected. It never reveals saved dietary information, contact details or private notes.

The whole household response is validated and committed together. A private amendment link appears after submission; guests should save it. Each successful amendment replaces the previous link. Changing a party's roster invalidates older links. Guest RSVPs and amendment links close at midnight starting 1 March 2027 (UK time), after the 28 February deadline. The server and database reject guest saves after the cutoff, including forms opened earlier. Administrators can still update records directly after the deadline. Conflicting saves are rejected rather than overwriting newer changes.

The service rate-limits public requests in the database. Admin routes require a platform-verified identity whose email is in the server-side allowlist. Public access to the RSVP service does not make admin records public.

## Notifications

Automatic RSVP emails are enabled through Resend using the verified sending domain `mail.nickandbelinda.com`. New guest submissions and amendments queue a confirmation with the latest private amendment link and a notification to the configured Gmail `+RSVP` recipient. The backup recipient is not enabled. No Gmail inbox access or reminders are configured.

Delivery settings are server secrets: `RESEND_API_KEY`, `RESEND_FROM`, `WEDDING_NOTIFICATION_EMAILS` and `WEDDING_EMAIL_ENABLED_AT`. Messages queued before delivery was enabled remain unsent. Failed deliveries remain visible in Activity and can be retried. Responses and dashboard totals are saved before email delivery, so an email failure cannot erase an RSVP. Guests should still save their amendment link from the success screen.

## Local preview

Run `npm.cmd run dev:admin`, then open:

- http://127.0.0.1:4173/admin/
- http://127.0.0.1:4173/rsvp-preview#rsvp

This is a separate, loopback-only SQLite sandbox at `.private/wedding-preview.sqlite`. Local edits do not change the hosted guest list. Use the HTTPS workspace above for real wedding planning. A `file:///` URL is unsuitable for testing the RSVP service.

## Maintenance

The managed Site has project ID `appgprj_6b27297a49888191aed5b8ba4ac5d06b`. Its own source repository is checked out at `.private/managed-wedding-admin`. Keep that Site ID and database binding `DB` on updates. `npm.cmd run build:managed` prepares its source from this repository. Publish that checkout through the Sites source helper and native deployment tools; a GitHub push updates only the wedding front end.

The database schema lives in ordered, immutable migrations under the managed checkout's `drizzle/` directory. Add migrations for later schema changes. Guest records are stored in the hosted database, not in source code. The temporary initial-import credential is removed after setup.

Run `npm.cmd test` for the wedding website and RSVP/admin checks, and `npm.cmd run test:managed` for D1 transaction, authorization and hosted UI checks. Hosted verification also exercised a saved guest RSVP, dashboard activity and anonymous admin rejection. Resend accepted a setup test addressed to the configured Gmail +RSVP recipient; inbox placement must be checked by the recipient.
