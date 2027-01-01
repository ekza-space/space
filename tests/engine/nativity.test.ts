import { test } from "node:test";
import assert from "node:assert/strict";
import { celebration, Screening, film, prologue, speakers, tableau } from "../../src/features/nativity/model";
import { dialogue } from "../../src/features/nativity/dialogues";
import { words } from "../../src/features/nativity/script";
import { HallSession } from "../../src/features/portal-hall/navigation";

const eve = new Date("2027-01-06T20:59:59.999Z");
const christmas = new Date("2027-01-06T21:00:00Z");
const after = new Date("2027-01-08T21:00:00Z");

test("midnight in Moscow and Dar es Salaam opens the birth each January", () => {
  assert.equal(celebration(eve), "eve");
  assert.equal(celebration(christmas), "feast");
  assert.equal(celebration(after), null);
  assert.equal(celebration(new Date("2028-01-07T01:00:00+04:00")), "feast");
  assert.equal(celebration(new Date("2027-12-24T23:59:59Z")), "eve");
  assert.equal(celebration(new Date("2027-12-25T00:00:00Z")), "feast");
});

test("on the eve neither seeking, talking nor finishing can reveal the infant", () => {
  const film = new Screening(false), motion = tableau(true);
  for (const index of [-1, 4, Infinity, NaN, 1.1, 11]) film.jump(index);
  assert.equal(film.snapshot().index, 0);
  assert.equal(film.count, prologue.length);
  for (const who of speakers) {
    film.inspect(who);
    film.pose(motion);
    assert.equal(motion.active, who);
    assert.equal(motion.birth, 0);
    film.resume();
  }
  for (const cut of prologue) film.advance(cut.seconds);
  assert.equal(film.snapshot().panel, "end");
  film.pose(motion);
  assert.equal(motion.birth, 0);
});

test("midnight continues the finished prologue and changing the calendar preserves the visitor", () => {
  const hall = new HallSession();
  hall.setStyle("auto");
  hall.refreshSeason(eve);
  hall.move([1, 1, 7]);
  const start = hall.snapshot();
  hall.map(true);
  hall.openStory();
  assert.equal(hall.snapshot().story, undefined);
  hall.map(false);
  hall.openStory();
  const performance = hall.snapshot().story!;
  for (const cut of prologue) performance.advance(cut.seconds);
  hall.refreshSeason(christmas);
  assert.equal(hall.snapshot().story, performance);
  assert.equal(performance.snapshot().panel, "film");
  assert.equal(performance.snapshot().index, prologue.length);
  const motion = tableau(false);
  performance.pose(motion);
  assert.equal(motion.birth, 0);
  performance.advance(5);
  performance.pose(motion);
  assert.equal(motion.birth, 1);
  assert.equal(motion.shepherds, 0);
  assert.equal(motion.magi, 0);
  hall.refreshSeason(after);
  assert.equal(hall.snapshot().story, performance);
  hall.closeStory();
  hall.openStory();
  assert.equal(hall.snapshot().story, undefined);
  assert.deepEqual(hall.position, [1, 1, 7]);
  assert.equal(hall.snapshot().revision, start.revision);
});

test("a conversation at midnight stays open, then resumes at the birth", () => {
  const film = new Screening(false);
  film.jump(prologue.length - 1);
  film.next();
  film.inspect("joseph");
  film.setBorn(true);
  assert.equal(film.snapshot().speaker, "joseph");
  assert.equal(film.snapshot().panel, "talk");
  film.resume();
  assert.equal(film.snapshot().index, prologue.length);
  assert.equal(film.snapshot().panel, "film");
});

test("the film pauses, resumes, replays and never skips to the end after a hidden tab", () => {
  const player = new Screening(true);
  const motion = tableau(false);
  player.advance(2);
  const before = player.progress;
  player.toggle();
  player.inspect("magus");
  player.advance(4);
  player.resume();
  player.advance(1);
  assert.equal(player.progress, before);
  player.toggle();
  player.advance(300);
  assert.equal(player.snapshot().index, 1);
  player.jump(0);
  for (const [index, shot] of film.entries()) {
    assert.equal(player.snapshot().index, index);
    player.advance(shot.seconds * .8);
    player.pose(motion);
    if (shot.id === "flock") {
      assert.equal(motion.shepherds, 1);
      assert.equal(motion.magi, 0);
    }
    if (shot.id === "gifts") assert.equal(motion.magi, 1);
    player.advance(shot.seconds);
  }
  assert.equal(player.snapshot().panel, "end");
  player.jump(0);
  player.pose(motion);
  assert.equal(motion.birth, 0);
  assert.equal(player.snapshot().panel, "film");
  assert.equal(player.progress, 0);
});

test("all three languages have Gospel references, seven conversations and a narrator at the manger", () => {
  for (const lang of ["en", "ru", "zh"] as const) {
    const { caption, name } = words(lang);
    for (const shot of film) {
      assert.ok(caption(shot.id).line.length > 10);
      assert.match(caption(shot.id).source, /[12]:\d/);
    }
    for (const who of speakers) {
      const earlier = dialogue(who, false, lang);
      assert.notEqual(earlier.greeting, dialogue(who, true, lang).greeting);
      for (const born of [false, true]) {
        const { greeting, questions } = dialogue(who, born, lang);
        assert.ok(name(who, born) && greeting);
        assert.ok(questions.length >= 2);
        for (const q of questions) {
          assert.ok(q.ask && q.answer);
          assert.match(q.reference, /[12]:\d/);
        }
      }
    }
    assert.notEqual(name("child", true), name("child", false));
  }
});
