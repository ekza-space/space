# My Space and the ecosystem roadmap

January 2027 · Product plan. Check the [change log](../CHANGELOG.md) for what has shipped.

Can a player make a place worth coming back to, invite someone, and find the same place together tomorrow? Start with that loop before expanding the economy.

## Visit your island

![A guest and the owner on a furnished island with a hand-drawn heart](./my-space-visit.jpg)

1. Open [My Space](https://space.ekza.io/space/1#my-space), or select the house in Portal Hall. Sign in with your Ekza email. Check that the confirmation code matches in both tabs and return to Space.
2. Select **Furnish**. Choose a Hub prop, move or rotate it and press **Save room**. You can place up to 18 objects. Select **Paint wall** and **Save to wall** to replace the sailboat with a painting. Changes stay on the server after you leave.
3. Choose **Invite** and copy the link, or use **Share** where available. Send the link privately. Anyone who receives it can enter and see the island at any time. There is no link rotation or guest list in this version. Never add anything sensitive to the wall.
4. Sign in to the same Ekza profile on another device and choose **My Space** to return. If you see a conflict, reopen the editor to get the latest saved version before making changes again. If a save times out, check what the island shows after reconnecting.

Guests can try the editor through **Planets**. Its one-hour demo studios have separate storage and their contents expire. The personal island stays with its owner.

## Meet a friend

1. Sign in to Space. Open **Friends** in Portal Hall or on your island. The header shows your @handle and permanent #number. Under the lock icon, turn on **Show my name, handle and number in search** if you want people to find you.
2. Select **Find people** and search by name, @handle or #number. Check the number if names look alike, then choose **Add friend**. You can also open a signed-in player's card when you are together in a room.
3. The other player can **Accept** or **Decline** under **Requests**. You can cancel outgoing requests there. A pending request gives no access to online status or a personal island.
4. After acceptance, open **Friends** and choose **Visit**. To meet there, the owner opens **My Space**. Friends can explore even when the owner is away. Only the owner can edit.

### Play together

Choose **Friends** in Portal Hall or on a personal island. Select **Play together** next to an online friend. Pick a game to send an invitation and enter. Your friend can tap the invitation or open **Friends → Requests**, then choose **Join game** or **Decline**. Closing the notification leaves the invitation in Requests.

| Game | Where you meet | How to start |
| --- | --- | --- |
| Tower Duel | A two-player arena hidden from the public lobby | Accept to join the same duel and take turns. Leaving ends the duel. |
| Game of Life | One public field shared with other visitors | Place patterns together. Use **Friends** on the field to invite more people. |
| Nightshift | A private 2v2 lobby | Open **••• → Invite friends** to fill the remaining seats. All four players must be ready. |

Invitations last two minutes and can be accepted once. Only friends who share their online status and are currently connected can receive one. Pending invitations end when the sender leaves the game, disconnects, signs out or removes the friendship. A restart also clears them. Allow 15 seconds before inviting the same person again. Switching off online visibility stops new invitations and clears incoming ones. A visit link and a game invitation are independent.

Nightshift loads a separately reviewed game. It can take longer to open on a slow connection. Keep its private room link inside your group. Invitations do not grant editing access to an island.

### Who can see me or visit?

Under **Privacy**, you can hide your online status and close your island to friends independently. Both options for sharing with accepted friends start enabled. The open list refreshes about every ten seconds. One connected device is enough to count as online. Your friends list does not show which room a friend is in.

Closing visits ends active visits made through Friends. Removing someone ends that connection and its visits for both players. A friend address requires a signed-in account and a current friendship on each visit. **The separate guest link from Invite still works for anyone who has it.** Keep it private if you need to be able to withdraw access.

The room server stores friendships and settings across restarts. Each account can have up to 128 friends and 40 outstanding requests in each direction. See the [room server protocol](https://github.com/ekza-space/ekza-rust-server#friends-and-island-visits) for the event and permission checks.

## First milestone · A home and a visit

- **One permanent home per Ekza profile.** From Portal Hall choose My Space. Sign in through Hub and resolve the home on first visit. A returning owner on another device gets the same address. No rental timer, wallet or purchase.
- **Make it yours.** Use the existing Hub prop catalog, furniture editor and wall painter. Save explicitly. A server-confirmed revision is authoritative. Concurrent edits must never silently overwrite one another.
- **Invite a friend.** Copy the unlisted visit link. Anyone with the link can enter as a guest, see the current layout and meet others in the same instance, including when the owner is away. Only the authenticated owner can change the home. A link can be forwarded. Keep sensitive content out of the room.
- **Keep the worlds separate.** A home is independent of the twelve one-hour demo rentals, public building worlds, temporary drafts and numbered on-chain spaces. It must not consume a rental, overwrite a draft or inherit another room’s roster.

The web client opens the personal entrance at `/space/1#my-space`. A visit has a random opaque identifier in the fragment. The room server owns the lookup, validates the Registry session and stores furniture and drawing data in its own durable store. The client never puts the account identifier, credentials or a furniture snapshot in the link. Treat visitor addresses as unlisted, including in analytics and logs.

### Release checks

1. Use two different profiles. Confirm different homes, then reconnect from another device as the first owner.
2. Place and rotate a prop, draw a mural, save, leave and return. Repeat after a server restart.
3. Invite an unsigned visitor. Check presence, movement and saved edits in both clients. Try editing through the wire as the visitor and as an unrelated signed-in account. Both must fail.
4. Save from two tabs at the same revision. Only one update should succeed. Simulate an interrupted save, an invalid link and a revoked session.
5. Exercise the hall, old rentals and the invitation flow on small portrait, landscape and desktop screens. Verify no real profiles or invites appear in fixtures.

## Next milestones

| Priority | Direction | First useful outcome |
| --- | --- | --- |
| P0 | Group play | Measure successful joins with consenting testers. Review reconnection, invitation controls and session support for additional games. |
| P0 | Visitor controls | Let owners rotate a guest link, block a visitor and report abuse. Review visibility defaults before opening a public directory of worlds. |
| P0 | Creation | Let owners place portals to reviewed games. Store a catalog ID, recheck approval on launch and return to the same home. Explore environment presets and an opt-in directory of worlds. |
| P0 | First visit on a slow connection | Measure cold starts on mobile and desktop. Render the sign-in and invitation screens while downloading the 3D engine. Load world assets in parallel with sign-in and show progress until the scene is playable. |
| P0 | Reliability and insights | [Pulse](../src/analytics/README.md) covers arrivals, save conflicts, startup, D1/D7 and GPU performance. Next separate reconnects and measure crashes and frame time. Exclude room links and message content. Keep children’s experiences and their data separate. |
| P1 | Independent developers | Test onboarding with an outside author. Add review previews, release history, feedback and aggregate discovery metrics. Extend the SDK with narrowly approved services such as leaderboards. |
| P1 | Residents and Compute | Let a creator combine a Studio avatar with a Kepos character and invite it into a home. Specify owner controls, visitor consent and fallback behavior. Verify capacity and single accounting on worker loss. |
| P2 | Economics | Keep settlement in test environments until there is sustained demand, reliable metering and an explicit dispute process. Evaluate creator attribution and paid compute separately. |
| P2 | Federation | Test a second catalog operator and worker pool only after defining trust, revocation and failure handling across operators. |

A public listing of homes, a new agent, payments and an open GPU marketplace each need independent review. None is required for a first home visit.

## How to evaluate the first release

Observe a small group of consenting testers through the full journey. Measure how many first-time owners save a change, how many links lead to a successful shared visit, and how many owners and guests return after a day and a week. Keep failure reasons separate from drop-off. Pulse measures overall Space returns. Owner and guest cohorts remain a separate opt-in study.

See [architecture direction](https://docs.ekza.io/core-concepts/direction), [game publishing](https://docs.ekza.io/infrastructure/games) and [ownership boundaries](https://docs.ekza.io/core-concepts/ecosystem-map).
