# Ekza guest tour

The homepage at ekza.io embeds `/tour.html?embed=1&arrival=scroll&lang=en` from Space. Open
`/tour.html` on its own to inspect the room. A standalone visit has station
notes only. The site host supplies interactive questions and the return to 2D.

## Local development

Use Node 24 and the existing Space dependencies. Run `npm run dev:tour` here,
then start the ekza.io app in a second terminal following its tour guide.
The frame listens on `http://127.0.0.1:7316/tour.html`. There is no need to run
the multiplayer server, provision a wallet or start an account service.

The tour uses WorldViewport, the portal hall avatar loader, the real Orbit
Kitten skeleton and motion clips, and the shared movement and gateway helpers.
The scroll intro renders the same hall.glb, MeadowScene, IslandScenery
and gate surfaces as Portal Hall. Its central steps are open. The distant
orange gate leads to Agora. The landing camera animates Orbit into the
plaza and climbs into the guest tour. No room is joined during the flight.

The nine stops live in `src/features/tour`. Keep the station IDs synchronized
with the homepage notes. Drag to turn the camera. Arrow keys, W/A/S/D, the
progress markers and the menu move between exhibits. Click the guide to ask a
question. The final portal leaves the frame for the shared hall in the top
window. Avatar selection and registration happen outside the guest tour.

Orbit greets visitors on Welcome and walks to Meet your avatar in the default
body. The transition to Kitten plays once on arrival or on a direct visit to
`/tour.html?tour=identity&lang=en`. The chat portrait changes when the reveal
finishes. Returning from a later stop keeps Kitten. Returning to Welcome resets
the story. Reduced motion switches avatars without the sweep.

The two avatars share a reveal plane on their own material instances.
`TourGuide.tsx` blends their locomotion clips and applies timed joint offsets
from `guideMotion.ts` after the animation mixer. `GuideEffects.tsx` follows
the paw and renders the light patterns in one instanced draw. To add a cue,
use the existing station ID. Check both direct links and travel along the
bridge. Props disappear during travel, conversation and free exploration.
Reduced motion keeps the guide still.

Choose Walk around to switch to first person. Move with WASD or the
touch stick, drag to turn, and select the station name to read its chapter.
Escape returns to the guide. The OMOBA exhibit links to the existing
`#omoba` game in Space. It never starts the game inside the tour.

Use `/?tour=github` on the homepage or `/tour.html?tour=github` on Space
to start at the GitHub gate. It opens the public organization’s System map
in a separate tab. Its destination is fixed in the client. A tour position
or an assistant response cannot open the tab without a visitor action.

## Integration and checks

The frame accepts messages from its parent only. The production origins are
`https://ekza.io` and `https://www.ekza.io`. Local HTTP is enabled only in the
development build when both hosts are loopback. Keep the iframe referrer
policy set to `origin`. An untrusted embedding site cannot receive chat.

- Space reports `ekza:ready` after the avatar is rendered or `ekza:error` on
  scene failure. The parent returns `ekza:host` with language and availability.
- `ekza:cross` carries a finite progress value from zero to one. The final
  value completes the entrance once. Direct links skip the hall flythrough.
- `ekza:story` opens a known chapter in the host, pausing movement.
  `ekza:resume` returns the visitor to the same position.
- `ekza:language` synchronizes the interface. `ekza:2d` switches to the
  standard home. The host chooses the actual link.
- `ekza:guide` contains an ID, station, language, question and up to four
  previous turns. `ekza:answer` carries the same ID, plain text, answer source
  and an optional known station. Visitors must choose to follow a suggestion.
  No model output is executed or used as a URL.

Run `npm run ts:check`, `npm test` and `npm run build:tour`. The latter writes
`build/tour` without fetching games. The regular `npm run build` includes the
same isolated tour in `dist`. Keep the existing web release checks and publish
Space first. Confirm the HTML, both GLBs, fonts, notices and matching CSS/JS
are served before enabling the homepage. Check that the tour does not fetch
the wallet, public room sockets, game catalog or player profile. Test portrait,
landscape, reduced motion, fallback without WebGL2 and the 2D return path.
