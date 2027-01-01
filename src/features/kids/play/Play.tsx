import { useState } from "react";
import { language } from "../../../i18n";
import { Arrow, Art, Sea } from "./Art";
import { flip, mathRound, memoryRound, patternRound, type Puzzle } from "./round";
import "./play.css";

type Props = {
  game: "math" | "memory" | "patterns";
  leave: () => void;
  complete: () => void;
};

const words = {
  ru: {
    math: "Математика",
    memory: "Найди пары",
    patterns: "Узоры",
    pickNumber: "Выбери число",
    pickShape: "Выбери фигуру",
    pickPair: "Открой две карточки",
    count: "Сколько здесь друзей?",
    add: "Сколько их вместе?",
    pattern: "Что дальше?",
    pair: "Найди одинаковые картинки",
    more: "Открой ещё одну",
    retry: "Попробуй ещё!",
    good: "Верно!",
    next: "Дальше",
    prize: "Отлично!",
    again: "Ещё раз",
    card: "Карточка",
    fish: "Рыбка",
    turtle: "Черепаха",
    crab: "Краб",
    jelly: "Медуза",
    shell: "Ракушка",
    circle: "Круг",
    triangle: "Треугольник",
    square: "Квадрат",
    heart: "Сердце",
  },
  en: {
    math: "Math",
    memory: "Match pairs",
    patterns: "Patterns",
    pickNumber: "Choose a number",
    pickShape: "Choose a shape",
    pickPair: "Turn over two cards",
    count: "How many friends?",
    add: "How many altogether?",
    pattern: "What comes next?",
    pair: "Find the matching pairs",
    more: "Turn over one more",
    retry: "Try again!",
    good: "Well done!",
    next: "Next",
    prize: "You did it!",
    again: "Play again",
    card: "Card",
    fish: "Fish",
    turtle: "Turtle",
    crab: "Crab",
    jelly: "Jellyfish",
    shell: "Shell",
    circle: "Circle",
    triangle: "Triangle",
    square: "Square",
    heart: "Heart",
  },
  zh: {
    math: "数学",
    memory: "找对子",
    patterns: "规律",
    pickNumber: "选一个数字",
    pickShape: "选一个图案",
    pickPair: "翻开两张卡片",
    count: "有几个小伙伴？",
    add: "一共有几个？",
    pattern: "下一个是什么？",
    pair: "找出一样的图案",
    more: "再翻一张",
    retry: "再试试！",
    good: "答对了！",
    next: "下一题",
    prize: "太棒了！",
    again: "再玩一次",
    card: "卡片",
    fish: "小鱼",
    turtle: "海龟",
    crab: "螃蟹",
    jelly: "水母",
    shell: "贝壳",
    circle: "圆形",
    triangle: "三角形",
    square: "正方形",
    heart: "爱心",
  },
}[language];

function Track({ count, total }: { count: number; total: number }) {
  return (
    <div
      className="kp-track"
      role="progressbar"
      aria-label={`${count} / ${total}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={count}
    >
      {Array.from({ length: total }, (_, i) => (
        <span className={i < count ? "kp-gold" : ""} key={i}>
          <Art name="star" />
        </span>
      ))}
    </div>
  );
}

function Clues({ puzzle, show, solved }: { puzzle: Puzzle; show: boolean; solved: boolean }) {
  if (puzzle.kind === "patterns") {
    return (
      <div className="kp-sequence">
        {puzzle.sequence.map((part, i) => (
          <span key={i} role="img" aria-label={words[part]}>
            <Art name={part} />
          </span>
        ))}
        <span className="kp-missing">{solved ? <Art name={puzzle.answer} /> : "?"}</span>
      </div>
    );
  }
  const sum = puzzle.groups.length > 1;
  return (
    <div className={sum ? "kp-add" : "kp-count"}>
      {puzzle.groups.map((group, i) => (
        <div key={i} className="kp-summand">
          {i > 0 && <span>+</span>}
          <div className="kp-set">
            <div className="kp-collection">
              {group.map((friend, j) => (
                <span key={j} className="kp-friend" role="img" aria-label={words[friend]}>
                  <Art name={friend} />
                  {show && <b>{j + 1 + (i ? puzzle.groups[0].length : 0)}</b>}
                </span>
              ))}
            </div>
            {sum && <strong>{group.length}</strong>}
          </div>
        </div>
      ))}
    </div>
  );
}

function Quiz({ game, finish }: { game: "math" | "patterns"; finish: () => void }) {
  const [round] = useState(() => (game === "math" ? mathRound() : patternRound()));
  const [index, setIndex] = useState(0);
  const [pick, setPick] = useState<Puzzle["answer"]>();
  const puzzle = round[index];
  const solved = pick === puzzle.answer;
  const missed = pick !== undefined && !solved;
  const title =
    puzzle.kind === "patterns" ? words.pattern : puzzle.groups.length === 2 ? words.add : words.count;

  function choose(answer: Puzzle["answer"]) {
    if (solved) return;
    if (answer === puzzle.answer && index === round.length - 1) finish();
    else setPick(answer);
  }

  return (
    <>
      <Track count={index + Number(solved)} total={round.length} />
      <h2 aria-live="polite">{title}</h2>
      <Clues puzzle={puzzle} show={missed} solved={solved} />
      <div key={index} className="kp-answers">
        {puzzle.choices.map((choice) => (
          <button
            type="button"
            key={choice}
            disabled={solved}
            autoFocus={index > 0 && choice === puzzle.choices[0]}
            className={choice === pick ? (solved ? "kp-yes" : "kp-try") : ""}
            aria-label={typeof choice === "number" ? String(choice) : words[choice]}
            onClick={() => choose(choice)}
          >
            {typeof choice === "number" ? choice : <Art name={choice} />}
          </button>
        ))}
      </div>
      <div role="status" className="kp-feedback">
        {solved ? (
          <>
            {words.good}
            <button
              type="button"
              className="kp-pill kp-primary"
              autoFocus
              onClick={() => {
                setPick(undefined);
                setIndex(index + 1);
              }}
            >
              {words.next}
              <Arrow />
            </button>
          </>
        ) : missed ? (
          words.retry
        ) : (
          <span className="kp-help">{game === "math" ? words.pickNumber : words.pickShape}</span>
        )}
      </div>
    </>
  );
}

function MemoryGame({ finish }: { finish: () => void }) {
  const [memory, setMemory] = useState(() => memoryRound());
  const { deck, open, found } = memory;
  function reveal(index: number) {
    const next = flip(memory, index);
    if (next.found.length * 2 === deck.length) finish();
    else setMemory(next);
  }
  return (
    <>
      <Track count={found.length} total={deck.length / 2} />
      <h2>{words.pair}</h2>
      <div className="kp-stickers" aria-hidden="true">
        {Array.from({ length: deck.length / 2 }, (_, i) => (
          <span key={i}>{found[i] && <Art name={found[i]} />}</span>
        ))}
      </div>
      <div className="kp-memory">
        {deck.map((friend, i) => {
          const matched = found.includes(friend);
          const shown = matched || open.includes(i);
          return (
            <button
              type="button"
              key={i}
              disabled={matched}
              className={matched ? "kp-found" : shown ? "kp-open" : ""}
              onClick={() => reveal(i)}
              aria-label={`${words.card} ${i + 1}${shown ? ", " + words[friend] : ""}`}
            >
              {shown ? <Art name={friend} /> : "?"}
            </button>
          );
        })}
      </div>
      <div className="kp-feedback" role="status">
        {open.length === 2 ? (
          words.retry
        ) : open.length === 1 ? (
          words.more
        ) : found.length > 0 ? (
          words.good
        ) : (
          <span className="kp-help">{words.pickPair}</span>
        )}
      </div>
    </>
  );
}

function Round({ game, complete, leave }: Props) {
  const [won, setWon] = useState(false);
  function finish() {
    setWon(true);
    complete();
  }
  return (
    <div className="kp-ui">
      <Sea />
      <header>
        <button type="button" className="kp-pill" autoFocus onClick={leave}>
          <Arrow back />
          Ekza Kids
        </button>
        <h1>{words[game]}</h1>
      </header>
      <div className="kp-center">
        <section className="kp-paper">
          {won ? (
            <div className="kp-prize">
              <div className="kp-stars">
                <Art name="star" />
                <Art name="star" />
                <Art name="star" />
              </div>
              <h2 role="status">{words.prize}</h2>
              <div className="kp-actions">
                <button type="button" className="kp-pill kp-primary" autoFocus onClick={() => setWon(false)}>
                  {words.again}
                  <Arrow />
                </button>
                <button type="button" className="kp-pill" onClick={leave}>
                  <Arrow back />
                  Ekza Kids
                </button>
              </div>
            </div>
          ) : game === "memory" ? (
            <MemoryGame finish={finish} />
          ) : (
            <Quiz game={game} finish={finish} />
          )}
        </section>
      </div>
    </div>
  );
}

// Changing islands always creates a fresh board, even with a shared overlay.
export default function Play(props: Props) {
  return <Round key={props.game} {...props} />;
}
