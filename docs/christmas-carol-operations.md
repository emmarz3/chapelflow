# ChapelFlow Christmas Edition and University Carol Operations

## Event configuration

1. Create the official Chrisland University Carol event using the existing ChapelFlow Events module.
2. Mark the event public and create its event schedule occurrence.
3. Enter only confirmed venue, start and end information. When the organisers have not confirmed a time, leave the time unset; the Carol Hub displays **Time to be announced** and uses a date-only countdown.
4. Keep the event attached to the correct Chapel branch. The Carol programme and attendance session inherit that branch and event identity.

## Build and publish the official programme

1. Open **Christmas / Carol Hub** while signed in with an account that has event-management access.
2. Connect the public Carol event and create the programme as a draft.
3. Add sections and items in the approved order of service. Add hymn verses, chorus, scripture references, readers, performers and approved media only after the organisers provide the official content.
4. For any item containing lyrics, chorus or audio, confirm that the content is original, public-domain or appropriately licensed before publishing it. The API rejects publication without this confirmation.
5. Preview the complete draft. Check hymn numbering, section order, spelling, readings, presentation titles and the content on a phone.
6. A Chapel organiser with the required MFA setup must approve the reviewed programme. Publish only after approval.
7. Any edit to programme information, sections or items withdraws the public version and invalidates approval. Review, approve and publish the new version again.

The public programme is available at `/christmas/carol`. Visitors can open it or scan the QR code without creating a ChapelFlow account. The page exposes published content only.

## Carol-day live operation

- Start Live Carol only after the public programme has been approved and published and the event has actually started.
- Select a published programme item, then use Previous / Next, Pause / Resume, live message and End Live controls as the service progresses.
- Participant pages refresh live state automatically and retain the current position when the organiser pauses the programme.
- Publish event announcements only after the programme is approved and public. Publishing uses ChapelFlow's existing notification queue, communication preferences and opted-in push delivery.
- Do not configure a livestream until the organisers provide the official YouTube or Vimeo link.

## Voluntary Carol attendance

Carol attendance uses the existing ChapelFlow attendance engine and remains **OPTIONAL**. It does not create an absence for a non-attendee and does not change ordinary Sunday attendance.

1. The Carol's event must have a valid schedule occurrence.
2. During the event window, an authorised attendance administrator opens **Carol QR attendance** from the Carol Hub.
3. The Hub creates or reuses the event-specific OPTIONAL attendance session.
4. Open the existing usher scanner from the success panel. The link includes the Carol session ID.
5. Open the usher's QR Codes side panel and confirm that the Attendance QR label shows the University Carol and **OPTIONAL** before scanning.
6. The existing identity scanner and offline grant are bound to that exact session. A different branch or a closed session is rejected.
7. The Carol-specific attendance register shows only records linked to the Carol event and can be exported as CSV.

The session is created with the event schedule's actual start/end window. Do not change the expectation to REQUIRED.

## Christmas media and Upper Room

- Upload approved media through the existing ChapelFlow **Media** workflow using the Media Unit's permissions.
- Attach an existing approved upload to a Christmas resource. External media links also require Media Unit access.
- Before publishing any attached file or media URL, confirm publication rights and the required consent for identifiable people. The API rejects publication without this attestation.
- Existing published media without a recorded confirmation is moved back to draft by the rights migration; the file and resource record are retained.
- Published Christmas devotionals, sermons, scripture, worship recordings and other resources appear in the Upper Room collection. Approved Carol photographs and recordings remain available in the post-event memories area and the Chapel Gallery.

## Prayer wall and outreach

- Prayer submissions are private by default. Public display requires the author's explicit consent and approval by an authorised Chapel moderator.
- Signed-in users can submit a private report against a public prayer. Reports are visible only to branch-authorised moderators, who can remove the prayer from public display or dismiss the report.
- Outreach initiatives should contain verified organisers, location, participation instructions and approved contacts. Do not publish donation/payment instructions until the Chapel has verified and authorised them.

## Christmas Mode controls

The Super Admin controls Christmas Mode from the Carol Hub settings:

- Enable or disable seasonal appearance.
- Set the seasonal start and end dates.
- Enable or disable snowfall and festive decorations.
- Enable or disable the homepage banner and Carol Hub.
- Enable or disable the countdown.
- Control public event visibility.

These settings do not change authentication, attendance rules or account permissions. Hiding the public Carol Hub does not delete programme or attendance records.

## Offline and mobile behaviour

- The latest published public programme is cached locally after it has been loaded online. Previously loaded sections, hymns and scripture can be reopened offline on that device.
- Live status, announcements, attendance, media streaming and new programme updates still require a connection.
- Test the full experience at 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels. Check that lyrics wrap without horizontal scrolling, tap targets remain accessible, QR controls fit the viewport, modals fit short screens and the public route works without login.
- Respect reduced-motion settings. No snow or intro animation should block sign-in or dashboard access.

## Release and verification

From the backend directory:

```bash
python manage.py migrate
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest tests apps -q
```

From the frontend root:

```bash
npm ci
npm run typecheck
npm run build
```

Complete an event rehearsal with the actual organisers and ushers before the Carol. Verify the live frontend, backend migrations, public link, QR session selection, announcement delivery, optional attendance report and export. The official programme, venue, start time, hymn texts, media and livestream must come from the organisers; this implementation intentionally does not invent them.
