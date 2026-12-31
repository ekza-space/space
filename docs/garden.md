# Kepos Garden

Open the portal map with M and select Garden of Thoughts, or visit `/space/1#garden`. Move with WASD, hold Shift to run and switch camera with V. E opens and closes the conversation. Choose a tree in the clearing or in the selector. Select text in an answer before choosing **Start a branch** to use a specific quote. The golden points on the active tree open exchanges.

## Personal trees

The garden uses the [Vibe Reactor tree core](https://github.com/wotori/vibe-reactor-console/tree/b151610e265d218ed2ca508f15fcc6ce77443275/tools/qwen-runner/tree). The files in `src/features/garden/kepos` are an unmodified snapshot of the document validator, graph and layout sources and the two example documents. Update them together and run both fixture tests when upgrading. The garden renders the original conversation hierarchy even if the file requests another view. It preserves the view settings, topics, branches and notes on export.

1. Export a Kepos JSON tree from Vibe Reactor. In Ekza, sign in before importing if you intend to ask questions or publish.
2. Use **Import** and choose the file. The v1 and v2 limits are 4 MiB, 200 question and answer pairs and 200 branches per tree.
3. Pick a branch to read or continue. Use **Export** for a portable copy. Downloaded files include all branches.
4. Trees live in IndexedDB under the current account or a separate guest key in this browser. Sign-in changes the active library. Export guest trees before signing in. Clearing site data removes local copies. Use the same tab for editing a library.

Use **Contents** to search questions and answers across branches. The arrows move through the selected path. **Reading mode** expands the panel. **Branch from here** starts a separate line of questions at the displayed answer. Otherwise a question continues the selected branch at its end.

The clearing grows to fit the active tree, up to twelve other recent personal trees and a grove of up to twelve publications. **My trees** lists the entire local collection. **Forest** and **Wireframe** share the same positions and conversation data. The browser remembers the last style. The room roster, movements and VRM avatars are shared. Each visitor chooses the conversation they see.

## Sharing

Select a label or approach a tree and press E to read it. In **Shared garden**, filter the current page by title or author and choose **Walk up to tree** to move there. The grove initially requests only listing data. It draws approximate crowns from the question counts until a visitor opens a publication. The displayed author is the publishing account. An imported file stays private until explicitly published.

**Publish** shows a confirmation. With permission the relay stores a snapshot with the account username, all questions, answers, topics and notes. Anyone can browse **Shared garden** and open `/space/1#garden=<id>` without signing in. User publications may contain unreviewed content. A reader can export or **Save a copy** and continue independently. Private changes never update a publication. **My publications** allows the owner to unpublish. This removes the listing and prevents new downloads. Existing copies stay with their readers.

The Rust relay handles the `grove` event on the education socket using an independent bounded queue and `grove.sqlite3`. Back up this database with the other relay databases. Transfers use ordered 128 KiB chunks below the frame limit. The relay checks ownership, schema and limits. It allows up to ten active publications per account, 10,000 total and 512 MiB of snapshot data. A second relay replica would need shared persistence and routing of an upload to its originating worker.

## Implementation

- `forest.ts` handles tree edits and bounded path selection. `storage.ts` manages local transactions. `session.ts` tracks the selected branch, saved library and in-flight request.
- `layout.ts` places trees and chooses the nearest interaction. To add a style, register its ID and translated name in `themes.ts`, then provide ground, tree, palette, bench positions and particle visibility in `styles.ts`. Preserve the marker IDs and use the shared height function so the labels line up.
- `Reader.tsx` controls path navigation. `Answer.tsx` renders a subset of Markdown and TeX locally and maps selected text back to the original exchange.
- `botany.ts` builds stem splines, shoots and leaf clusters from Kepos graph geometry. `landscape.ts` builds the surrounding forest. `World.tsx` supplies walking, collisions and interaction. `scenes/Walker.tsx` is shared with Agora.
- `Hud.tsx`, `Shelf.tsx` and `publications.ts` separate conversation, public library and transport.
- The [education pool](education.md) requires authentication to ask. It receives the question and at most two preceding pairs from the selected path, capped at 500 and 650 characters per question and answer. Volunteer routing requires explicit consent. The relay uses temporary dialogue mode and records aggregate demand. Only accepted replies grow the tree. Imported text is untrusted learner context.

Run `npm test` and `node scripts/smoke-education.mjs` with the sibling Rust debug server built. The latter uses a temporary database, test identities and a local inference stub for publication and scheduling checks.
