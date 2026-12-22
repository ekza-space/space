import { LAYOUTS, trailCode } from "./model";
import { TrailSession } from "./session";

// Standalone runs are read-only instances of the trail engine. They never
// connect to a player's editor, account drafts or publish queue.
export const courses = [
  { hash: "#run=pines", name: "Pine Run", board: [
    "__DAD__",
    "_DABA__",
    "__DMD__",
    "__ABD__",
    "_DAMA__",
    "__DBAD_",
    "__AMD__",
    "__DBA__",
    "__DAD__",
  ].join("") },
  { hash: "#run=sunset", name: "Sunset Rise", board: [
    "__GAJ__",
    "__ABA__",
    "__Pba__",
    "__fkg__",
    "__gmg__",
    "__PQP__",
    "__PbP__",
    "__ABA__",
    "__JAG__",
  ].join("") },
  { hash: "#run=ice", name: "Ice Run", board: LAYOUTS[1].board },
  { hash: "#run=garden", name: "Bloom Garden", board: LAYOUTS[2].board },
];

export function startCourse(course: typeof courses[number], room: string) {
  const session = new TrailSession(room);
  if (!session.preview(trailCode(course.board))) throw new Error("Invalid trail course");
  session.play();
  return session;
}
