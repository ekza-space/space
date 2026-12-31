# Source code and asset notices

The [MIT licence](LICENSE) covers original Ekza Space source code. The repository also contains models, textures, fonts, lesson data and third-party software. Each keeps its own terms. Inclusion in this repository does not relicense artwork, Ekza branding, trademarks, model weights, user content or downloads from other services.

| Material | Origin and terms |
| --- | --- |
| Orbit, Orbit Kitten, Portal Hall, app icons and preview artwork | Ekza artwork. The project includes these files for the Space experience. The code licence grants no separate rights to the characters, graphics or marks. See [avatar credits](public/avatars/defaults/ATTRIBUTION.md). |
| Bundled community avatars and animation clips | Polygonal Mind and Quaternius, CC0. [Source and credits](public/avatars/defaults/ATTRIBUTION.md). |
| Orbit Living models and thumbnails | Ekza, [CC0 1.0](public/room-props/LICENSE.txt). |
| Socrates, MAHG 19575 | Scan by Rama, adapted for Space. [Credits and adaptation details](public/models/agora/CREDITS.txt). The adaptation retains [CC BY-SA 3.0 France](https://creativecommons.org/licenses/by-sa/3.0/fr/). |
| Audiowide and Noto Sans | Separate SIL Open Font Licences for [Audiowide](src/fonts/Audiowide/OFL.txt) and [Noto Sans](public/fonts/NotoSans/OFL.txt). |
| Academy data | [Sources, adaptations and credits](docs/academy.md#source-snapshots) cover the embedded lessons, historical game records and notation. Preserve each piece's source and licence fields, including the CC BY-SA credits. External catalogue listings are links to the provider. |
| Chess Pocket | [MIT notice](src/features/academy/chess/Chess-Pocket.LICENSE) applies to the imported code. External archives retain their own terms. |
| Gradle wrapper | The Android launcher retains its copyright notices. See the Apache licence in `META-INF/LICENSE` inside the wrapper JAR. |
| npm dependencies | Consult their own licences. Pinned dependencies and source URLs are in [package-lock.json](package-lock.json). |
| User worlds, Hub items, OMOBA and externally hosted games | Separately supplied by their creators or services. Each package has its own terms and access requirements. No user database or prebuilt OMOBA game is included in this checkout. |

The source edition draws grass blades in a shader and generates short action effects using Web Audio. Build the offline mobile bundle locally with `npm run mobile:offline`.

When contributing a new asset, include its creator, source URL or original project, licence, required notices and a description of any changes. Avoid uploading personal data, unlicensed samples or credentials.
