import { locale } from "../i18n";
import { contribution, thresholds } from "./contributions";
import { t } from "./ui";

const names = [
  t("Кадет", "Cadet", "学员"),
  t("Пилот", "Pilot", "飞行员"),
  t("Штурман", "Navigator", "领航员"),
  t("Капитан", "Captain", "舰长"),
  t("Командор", "Commander", "指挥官"),
  t("Адмирал", "Admiral", "上将"),
];

export function levelName(total: number) {
  return names[contribution(total).level - 1];
}

function Insignia({ level }: { level: number }) {
  return (
    <svg aria-hidden="true" width="36" height="40" viewBox="0 0 36 40" fill="none">
      <path
        d="M18 1.5 34 8v15q0 7-16 15-16-8-16-15V8Z"
        stroke="currentColor"
        fill="currentColor"
        fillOpacity=".08"
      />
      <path d="M18 6q.8 7 8 8-7 .8-8 8-1-7-8-8 7-1 8-8Z" fill="currentColor" />
      {Array.from({ length: 3 }, (_, i) => (
        <path
          key={i}
          d={`M10 ${20 + i * 4}l8 4 8-4`}
          opacity={level > i * 2 ? 1 : 0.16}
          stroke="currentColor"
          strokeWidth={level >= (i + 1) * 2 ? 2 : 1.2}
        />
      ))}
    </svg>
  );
}

const russian = new Intl.PluralRules("ru");

function pointsLeft(value: number) {
  const form = russian.select(value);
  return value.toLocaleString("ru") + " " + (form === "one" ? "очко" : form === "few" ? "очка" : "очков");
}

export function Progress({ total }: { total: number }) {
  const { level, floor, next, remaining } = contribution(total);
  const title = t("Уровень", "Level", "级别");
  return (
    <div className="contributor">
      <div className="rank-name" data-testid="contribution-level">
        <Insignia level={level} />
        <div>
          <small>
            {title} {level}
          </small>
          <strong>{names[level - 1]}</strong>
        </div>
      </div>
      <progress
        data-testid="contribution-progress"
        max={next === undefined ? 1 : next - floor}
        value={next === undefined ? 1 : total - floor}
        aria-label={t("Прогресс уровня", "Level progress", "等级进度")}
      />
      <small>
        {next === undefined
          ? t("Высший уровень", "Highest level", "最高等级")
          : t(
              `До уровня «${names[level]}» ещё ${pointsLeft(remaining)}`,
              `${remaining.toLocaleString(locale)} to ${names[level]}`,
              `距离${names[level]}还需 ${remaining.toLocaleString(locale)} 积分`,
            )}
      </small>
    </div>
  );
}

export function Levels({ total }: { total: number }) {
  const { level } = contribution(total);
  return (
    <>
      <p>
        {t(
          "Уровень зависит от суммы очков аккаунта за всё время. При отключении GPU он сохраняется.",
          "Levels reflect your lifetime account points. Unlinking a GPU keeps your level.",
          "等级取决于账户累计积分。解绑 GPU 后等级保留。",
        )}
      </p>
      <ol className="contribution-levels">
        {thresholds.map((min, index) => (
          <li
            key={min}
            className={min <= total ? "reached" : ""}
            aria-current={index + 1 === level ? "step" : undefined}
          >
            <Insignia level={index + 1} />
            <span>
              {index + 1}. {names[index]}
            </span>
            <small>{min.toLocaleString(locale)}+</small>
          </li>
        ))}
      </ol>
    </>
  );
}
