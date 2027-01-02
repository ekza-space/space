import { useEffect, useState } from "react";
import { language, locale, tr } from "../../i18n";
import { localMirror } from "./source";
import { expeditionBirds, hasBirdTrails, hasBirdWorkshop, readBirdJournal, type BirdId } from "./birdJournal";
import type { ApprovedGame } from "./registry";
import "./birds.css";

// Field marks and labels are curated by Space. The frame supplies only photos and dates.
const guide: Record<BirdId, { title: string; latin: string; mark: string; outline: string }> = {
  "aquila-chrysaetos": {
    title: tr("Golden eagle"), latin: "Aquila chrysaetos",
    mark: tr("Look for broad wings with spread fingertips and a golden nape."),
    outline: "M60 26Q57 15 64 19L65 26Q83 14 95 17L118 8 104 18 118 15 105 23 115 22 101 29 109 30Q96 35 89 32L68 38 73 50Q64 56 52 50L55 38 32 32Q24 35 10 30L18 29 4 22 14 23 1 15 15 18 2 8 26 17Q44 14 60 26Z",
  },
  "corvus-corax": {
    title: tr("Common raven"), latin: "Corvus corax",
    mark: tr("Check the wedge-shaped tail and the stout bill of this dark bird."),
    outline: "M56 27Q56 19 61 19L63 14 65 26Q78 12 95 10L119 7 105 14 116 13 100 19 109 19 93 26Q84 36 68 36L72 48 61 56 51 48 55 36Q39 36 28 26L12 19 21 19 5 13 16 14 2 7 27 10Q44 12 56 27Z",
  },
  "pica-pica": {
    title: tr("Eurasian magpie"), latin: "Pica pica",
    mark: tr("Watch for white shoulders and a long tail with a green sheen."),
    outline: "M57 22Q55 13 61 10L64 22Q82 2 102 7L114 11 103 11 111 15 101 15 106 18Q82 32 66 29L68 51 62 61 56 52 56 29Q39 32 15 18L20 15 10 15 18 11 7 11 20 7Q41 2 57 22Z",
  },
  "falco-tinnunculus": {
    title: tr("Common kestrel"), latin: "Falco tinnunculus",
    mark: tr("Find the pointed wings and the dark band near the tip of the tail."),
    outline: "M56 26Q60 11 65 26L85 9Q90 5 118 4L94 18Q88 28 68 33L77 50Q61 60 45 50L54 33Q35 28 28 18L3 4Q30 5 36 9Z",
  },
  "grus-grus": {
    title: tr("Common crane"), latin: "Grus grus",
    mark: tr("Look for a red patch on the crown and a long neck held straight in flight."),
    outline: "M1 34L34 31 27 26 37 26 47 23Q44 16 24 11L16 6 27 9 21 3 35 8 31 2 44 8Q55 10 69 25L75 28 97 25Q101 19 108 24L120 25 108 27Q105 30 99 29L76 33Q72 37 63 38Q55 50 30 59L34 54 22 58 28 52 15 55 25 48 17 48Q40 42 46 37L37 35 10 39 5 38 32 34Z",
  },
  "ardea-cinerea": {
    title: tr("Grey heron"), latin: "Ardea cinerea",
    mark: tr("In flight, the neck folds into an S and long legs trail behind."),
    outline: "M0 39L39 33 32 28 43 27Q35 16 16 9L29 10 20 4 35 8 32 2Q58 5 70 27L78 28Q93 32 85 25L77 22 86 21 80 17 91 19Q96 14 103 20L120 23 103 24Q97 27 92 25Q103 36 83 39L68 38Q54 54 26 60L34 54 21 56 30 50 17 52 27 45Q39 44 47 39L40 37 9 46 5 45 34 36Z",
  },
  "anas-platyrhynchos": {
    title: tr("Mallard"), latin: "Anas platyrhynchos",
    mark: tr("Look for the drake’s emerald green head and yellow bill."),
    outline: "M7 25L27 31Q43 25 61 29Q79 33 79 23Q73 12 82 7Q94 1 101 14L114 19Q116 23 99 22Q95 25 92 24Q91 29 99 34Q111 46 89 53Q62 60 33 53Q19 50 13 39L3 35 15 35Z",
  },
  "hirundo-rustica": {
    title: tr("Barn swallow"), latin: "Hirundo rustica",
    mark: tr("Watch for pointed wings and a deeply forked tail with long outer feathers."),
    outline: "M55 20Q55 11 60 10L63 7 64 11Q69 13 67 21L83 11Q97 10 119 23Q96 18 86 23L67 32 63 38 77 61 60 46 42 61 56 38 52 32 33 22Q24 18 0 23Q19 10 36 11Z",
  },
};

function Binoculars() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="6" cy="16" r="4.3"/><circle cx="18" cy="16" r="4.3"/>
    <path d="M2 14l3-9h4l1 10m12-1-3-9h-4l-1 10m-4-4h4m-4 4h4M7 5V3m10 2V3"/>
  </svg>;
}

type Props = { entry: ApprovedGame; open: (hash: string) => void; library?: boolean };

export function BirdExpedition({ entry, open, library }: Props) {
  const [journal, setJournal] = useState(() => readBirdJournal(entry));
  useEffect(() => {
    const refresh = () => setJournal(readBirdJournal(entry));
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [entry]);
  const birdIds = expeditionBirds(entry);
  const count = birdIds.filter(id => journal[id]).length;
  const complete = count === birdIds.length;
  const progress = count + " / " + birdIds.length;

  return <div className="bird-expedition">
    <div className="bird-postcard">
      <small>{tr("Russian Altai")} · {tr("Birdwatching")}</small>
      <h2>{library ? complete ? tr("All birds identified") : tr("Birds of the Altai") : "BirdVerse"}</h2>
      {library && <p>{complete ? tr("Return to the valley to take new photos.") :
        tr("Photograph a bird and identify it by its markings to add it here.")}</p>}
      <div className="bird-links">
        {hasBirdTrails(entry) && <button type="button" className="bird-trails" onClick={() => open("#game/birdverse/trails")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12l6-9 5 7 3-5 6 8M6 6l2 2 2-2M12 12c-10 3 12 3 4 7l-6 3M5 22l6-4" />
          </svg>
          {tr("Walk trails")}
        </button>}
        <button type="button" className="bird-play" onClick={() => open("#game/birdverse")}>
          <Binoculars/>{tr("Watch birds")}
        </button>
        {!library && <button type="button" className="bird-album" onClick={() => open("#birds")}>
          {tr("Bird library")} <b>{progress}</b>
        </button>}
        {!localMirror && hasBirdWorkshop(entry) && <a className="bird-workshop" target="_blank" rel="noopener noreferrer"
          href={"https://hub.ekza.io/games/birdverse?lang=" + language}>
          {tr("Bird workshop")}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 18 18 6M6 6h12v12" />
          </svg>
        </a>}
      </div>
    </div>
    {library && <>
      <div className="bird-total">
        <h2>{tr("Identified species")}</h2>
        <progress value={count} max={birdIds.length} aria-label={tr("Identified species")} />
        <b>{progress}</b>
      </div>
      <div className="bird-cards">
        {birdIds.map((id, i) => {
          const image = journal[id], bird = guide[id];
          return <article key={id} data-bird={id} data-found={!!image}>
            {image ? <img src={image.photo} alt={bird.title} /> :
              <div className="bird-mystery">
                <svg viewBox="0 0 120 62" fill="currentColor" aria-hidden="true"><path d={bird.outline} /></svg>
              </div>}
            <div>
              <small>{image ? new Date(image.at).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) :
                tr("Clue {0}", String(i + 1).padStart(2, "0"))}</small>
              <h3>{image ? bird.title : tr("Unidentified")}</h3>
              {image && <em>{bird.latin}</em>}
              <p>{bird.mark}</p>
            </div>
          </article>;
        })}
      </div>
      <p className="bird-storage">{tr("Virtual photos and progress are stored in this browser.")}</p>
    </>}
  </div>;
}
