# Adding a portal game

The hall pairs gates with entries in the arcade catalog. The Space scene
host selects a single session from the room and exact URL fragment.
The session loads one rules module, creates one round and supplies it to
both the 3D stage and the HUD. Leaving unmounts the stage and cancels any
pending load. The lobby, trail editor, forest and cloud worlds keep their
own sessions.

1. Add a file in `games/` exporting `create(): Round`. Keep mutable state
   inside the factory. Accept input and elapsed play time through the
   contract. A test can inject randomness into the factory if needed.
2. Describe the board, its pieces and avatar position in `scene()`.
   The `x` axis runs to the right and `z` towards the player. Use a
   time-dependent position for a moving piece. Derive collisions from
   the same function. Return true from `tick` on a discrete change so
   continuous motion can be rendered without new React snapshots.
3. Return the prompt, counter, outcome and a lower-is-better winning
   result from `status()`. Use the shared session clock. The HUD pauses
   it on tab loss or a blocking dialog. The host owns restart, storage,
   controls, the camera, the selected Ekza avatar and navigation.
4. Add metadata and a literal dynamic import in `catalog.ts`. Give the
   game a stable ID because both links and personal bests use it. Pair
   the entry with a gate in `../portal-hall/games.ts`. To make this game the
   gate's main destination, use `arcade(gate, detail)` in the hall's
   `navigation.ts`. This also hides the duplicate Play button.
5. Cover wins, failures, undo and timing as applicable in
   `tests/engine/arcade.test.ts`. Run `npm test` and the portal smoke
   test. The current shelf requires a one-to-one mapping of games to gates.

A game may import the pure `contract.ts` and `grid.ts` modules. No game
imports a sibling, the browser, the renderer or another game's save.
The asset kit in `Models.tsx` is shared. For new visuals extend the kit or
compose its pieces in the round. These are trusted built-in modules.
Third-party releases continue to use the existing ExperienceHost.
