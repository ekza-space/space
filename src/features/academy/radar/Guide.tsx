import { tr } from "../../../i18n";
import { useState } from "react";
import { formula, number, solve, type Snapshot } from "./flight";

export function Guide({ state: s }: { state: Snapshot }) {
  const [offset, set] = useState(0);
  const q = solve({ ...s.route, field: s.curve.max + offset });
  const heights = (v: number) => 116 + (q.max - v) * 10;
  const x = (t: number) => 160 + (t - q.peak) * 34;
  const path =
    "M" +
    x(0) +
    "," +
    heights(q.c) +
    " Q160," +
    heights(q.c + q.b * q.peak) +
    " " +
    x(q.end) +
    "," +
    heights(q.c);
  const d = q.d;
  return (
    <>
      <small>{tr("Лаборатория · время остановлено")}</small>
      <h2>{tr("Где встретятся линии?")}</h2>
      <p>
        {tr("Высота ракеты меняется по закону")} <b>h(t) = at² + bt + c</b>{tr(". Радар знает a. Первый замер в t = 0 даёт c. Из второго вычти c и a, чтобы найти b.")}
      </p>
      <div className="rd-sandbox">
        <svg viewBox="0 0 320 178" aria-label={tr("Эксперимент с высотой поля")}>
          <path d="M160 35v143" stroke="#7186c3" strokeDasharray="4 5" />
          <path d={path} fill="none" stroke="#ffe0a2" strokeWidth="2.5" />
          <path d={"M0 " + heights(q.field) + "H320"} stroke="#73ffe1" strokeWidth="2" />
          {q.roots.map((t) => (
            <circle key={t} cx={x(t)} cy={heights(q.field)} r="5" stroke="#fff" fill="#fab742" />
          ))}
          <text x="12" y="24" fill="#94f9e3" fontSize="13">
            D = {number(d)}
          </text>
          <text x="307" y="24" textAnchor="end" fill="white" fontSize="13">
            {d > 0 ? tr("Две встречи") : d === 0 ? tr("Касание") : tr("Встречи нет")}
          </text>
        </svg>
        <label>
          {tr("Высота поля H =")} {number(q.field)}
          <input
            aria-label={tr("Высота поля в лаборатории")}
            type="range"
            min={-5}
            max={5}
            value={offset}
            onChange={(e) => set(+e.target.value)}
          />
        </label>
        <small>{tr("Сдвигай поле. Что меняется при переходе через вершину?")}</small>
      </div>
      <p>
        {tr("Решаем")} <b>h(t) = H</b>{tr(". Переносим H влево. Свободный член теперь")} <b>c − H</b>{tr(", поэтому D = b² − 4a(c − H).")}
      </p>
      <p>
        <b>D &gt; 0</b> {tr("даёт два корня,")} <b>D = 0</b> {tr("один, а при")} <b>D &lt; 0</b> {tr("действительных корней нет. Для перехвата подходит только будущий такт.")}
      </p>
      <p className="rd-eq">t = (−b ± √D) / (2a)</p>
      {s.phase !== "first" && s.phase !== "sweep" && s.phase !== "second" && (
        <p>
          {tr("В этом полёте h(t) =")} {formula(q)}{tr(". Вершина при t = −b / (2a) =")} {number(q.peak)}.
        </p>
      )}
    </>
  );
}
