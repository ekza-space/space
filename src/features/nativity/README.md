# The Nativity

A small interactive performance for the Space web client. All geometry, lighting, dialogue and animation are local. Selecting a question reads a scripted response. The feature makes no chat, model, account or room requests of its own.

## How to watch

In Portal Hall open the sun or moon menu and select Christmas. Select a figure, or use the star button to watch the film. On the eve, only the prologue is available. The manger is empty. Press Escape or use the close button to leave. Use the arrow keys to change scenes and K to pause or continue.

The automatic January window runs from January 6 at 00:00 through January 8, UTC+3. The birth takes place at the start of January 7. The December window uses December 24–26 UTC, with the birth at the start of December 25. The browser clock supplies the time. A waiting viewer gets the next scene at midnight. Someone in a conversation can finish reading before continuing. A visitor walking around the display sees the light and the child appear without a forced camera change.

## Host contract

- Create one `Screening` per viewer. Pass `born` and an optional `Speaker` for direct entry into a conversation. A host can mount the full story outside the calendar with `new Screening(true)`.
- Put `<Theatre story={screening} mobile={mobile} />` inside the host’s React Three Fiber canvas and `<Story story={screening} close={close} />` in the DOM. The theatre takes over rendering while mounted with its own camera and scene. It shares the WebGL context. Do not mount another render takeover alongside it.
- Suspend the host's movement, camera gestures and proximity triggers while viewing. On close unmount both components, restore input and leave the visitor at the original location. No teleport or network event is needed.
- The optional `Tableau` is the world-space display. Position its origin on the floor, facing +Z. Pass a daylight uniform, the current phase, and an `onSelect` handler to open a conversation. In the landing tour it has no interaction handler.
- Portal Hall owns its calendar check, display barriers, invitation, map and menu. A future standalone portal only needs the viewer contract above. Leave the automatic host in the hall to bring the display back each winter.

## Text and staging

The Russian, English and Chinese captions and conversations are dramatic retellings. The journey, manger, angel and shepherds follow [Luke 1](https://bible.usccb.org/bible/luke/1) and [Luke 2](https://www.bible-center.ru/ru/bibletext/synnew_ru/lu/2%3A1-20). Joseph’s dream and the later visit of the Magi follow [Matthew 1](https://bible.usccb.org/bible/matthew/1) and [Matthew 2](https://bible.usccb.org/bible/matthew/2). A narrator speaks beside the manger. Two Magi represent the travellers in this staging. The display gathers the figures in one place, while the film shows the visits in sequence.

Run `npm test` for calendar, playback, language and host lifecycle coverage. To check a live midnight, set a test browser clock immediately before January 7 UTC+3, finish the prologue and cross midnight. Also check that a conversation stays open, that reopening the hall restores the same avatar position and that the morning of January 9 brings the tree back in automatic mode.
