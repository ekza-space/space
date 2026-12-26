import { tr } from "../../../i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { type Flight, type Snapshot, number, running } from "./flight";
import { windows } from "./session";
import { plot } from "./plot";

export default function Scope({ game, s }: { game: Flight; s: Snapshot }) {
  const node = useRef<HTMLDivElement>(null);
  const [[w, h], measure] = useState([0, 0]);
  useLayoutEffect(() => {
    const el = node.current!;
    windows.set(game, el);
    const resize = () => measure([el.clientWidth, el.clientHeight]);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      windows.delete(game);
    };
  }, [game]);
  const { curve: q, phase, at: time, target } = s;
  const g = plot(q, w, h),
    { x, y, base, left, right } = g;
  const seen = phase !== "first";
  const tracking = seen && phase !== "sweep" && phase !== "second";
  const resolved = phase === "hit" || phase === "miss";
  const forecast =
    resolved ||
    phase === "fly" ||
    phase === "retune" ||
    (phase === "aim" && (s.index < 2 || s.index >= 3 || s.hint)) ||
    (phase === "disc" && s.index >= 3);
  const aim = phase === "aim" || phase === "fly" || (resolved && !s.expired);
  const field = y(q.field);
  const click = (e: React.PointerEvent<SVGSVGElement>) => {
    const t = (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / g.sx;
    game.aim(t);
  };
  const labels = Array.from({ length: Math.floor(q.end) + 1 }, (_, i) => i);
  const step = Math.ceil(g.ceiling / (h < 360 ? 3 : 6) / 5) * 5;
  const rows = Array.from({ length: Math.floor(g.ceiling / step) + 1 }, (_, i) => i * step);
  const tagX = Math.min(right - 21, Math.max(left + 21, x(target)));
  const tone = phase === "hit" ? "#66ffcd" : phase === "miss" ? "#ffa08b" : "#ffcf68";
  return (
    <div ref={node} className="rd-scope" data-aim={phase === "aim"}>
      {w > 0 && (
        <svg
          width={w}
          height={h}
          aria-label={tr("Радар высоты и времени")}
          onPointerDown={(e) => {
            if (phase === "aim") {
              e.currentTarget.setPointerCapture(e.pointerId);
              click(e);
            }
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) click(e);
          }}
        >
          <defs>
            <linearGradient id="rd-fill" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#52ffde" stopOpacity=".18" />
              <stop offset="1" stopColor="#6ed6ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g fill="#bacbe9" textAnchor="middle">
            {labels.map((t) => (
              <g key={t}>
                <path
                  d={"M" + x(t) + "," + g.top + "V" + base}
                  stroke="#a9dbff"
                  opacity={t === 0 ? 0.34 : 0.105}
                  strokeDasharray={t ? "2 5" : ""}
                />
                {(!aim || Math.abs(x(t) - tagX) > 34) && (
                  <text x={x(t)} y={base + 19}>
                    {t}
                  </text>
                )}
              </g>
            ))}
            {rows.map((v) => (
              <g key={v}>
                <path
                  d={"M" + left + "," + y(v) + "H" + right}
                  stroke="#a9dbff"
                  opacity={v === 0 ? 0.37 : 0.119}
                />
                {v > 0 && Math.abs(field - y(v)) > 13 && (
                  <text x={left - 11} y={y(v) + 4} textAnchor="end">
                    {v}
                  </text>
                )}
              </g>
            ))}
            <text x={left - 12} y={g.top - 13} textAnchor="end" fill="#b9ddff">
              h
            </text>
            <text x={right + 13} y={base + 4} fill="#b9ddff">
              t
            </text>
          </g>
          {forecast && (
            <>
              <path d={g.arc(q.end) + "V" + base + "H" + left + "Z"} fill="url(#rd-fill)" />
              <path
                d={g.arc(q.end)}
                stroke="#7cf9f5"
                strokeWidth="2"
                opacity=".8"
                fill="none"
                strokeDasharray="5 6"
              />
            </>
          )}
          {seen && <path d={g.arc(time)} fill="none" stroke="#88fff0" strokeWidth="2.5" opacity=".85" />}
          <g fill="#79ffdc">
            <path d={"M" + left + "," + field + "H" + right} stroke="#5dffe0" opacity=".18" strokeWidth="7" />
            <path d={"M" + left + "," + field + "H" + right} stroke="#67ffd9" strokeWidth="1.6" />
            <g transform={"translate(" + left + "," + field + ")"}>
              <rect y={field < 62 ? 3 : -24} width="76" height="21" rx="6" fill="#10364c" />
              <text x="8" y={field < 62 ? 18 : -9}>
                {tr("Поле")} {number(q.field)}
              </text>
            </g>
          </g>
          {seen &&
            [0, ...(tracking ? [1] : [])].map((t) => (
              <g key={t} transform={"translate(" + g.at(t) + ")"}>
                <circle r="8" fill="#98c9ff" opacity=".29" />
                <circle r="4" fill="#d2edff" stroke="#598cff" strokeWidth="2" />
              </g>
            ))}
          {aim && (
            <>
              <path
                d={"M" + x(target) + "," + field + "V" + base}
                stroke={tone}
                strokeDasharray="4 4"
                strokeWidth="1.6"
              />
              <g transform={"translate(" + x(target) + "," + field + ")"} fill="none" stroke={tone}>
                <circle r={w > 600 ? 25 : 17} strokeWidth="2" className="rd-glow" />
                <circle r="5" strokeWidth="1.5" />
                <path d="M-31 0h12M19 0h12M0 -31v12M0 19v12" strokeWidth="2" />
              </g>
              <rect x={tagX - 30} y={base + 1} width={60} height={23} rx={7} fill={tone} />
              <text x={tagX} y={base + 17} fill="#171c34" textAnchor="middle">
                t={number(target)}
              </text>
            </>
          )}
          {phase === "miss" && !s.expired && (
            <path
              stroke="#ff988b"
              strokeWidth="3"
              d={"M" + x(target) + "," + field + "V" + y(q.height(target))}
            />
          )}
          {resolved &&
            q.roots.map((t) => (
              <circle key={t} cx={x(t)} cy={field} r="5" stroke="#ffe2a0" fill="#785024" strokeWidth="2" />
            ))}
          {(phase === "sweep" || phase === "fly" || phase === "hit") && (
            <path
              d={"M" + w * 0.255 + "," + h * 0.852 + "L" + g.at(time)}
              stroke={tone}
              opacity=".68"
              strokeDasharray="3 5"
              strokeWidth="1.8"
            />
          )}
          {phase === "sweep" && (
            <path
              d={"M" + x(time) + "," + g.top + "V" + base}
              stroke="#91ffc3"
              opacity=".6"
              strokeWidth="2"
            />
          )}
        </svg>
      )}
      <div className="rd-tele">
        <span className="rd-beacon" />{" "}
        {phase === "hit"
          ? tr("Стыковка")
          : phase === "miss"
            ? tr("Разбор")
            : phase === "sweep"
              ? tr("Сканирование")
              : s.route.speed && running(s)
                ? s.slow
                  ? tr("Замедление")
                  : tr("В полёте")
                : tr("Радар")}{" "}
        <b>t = {number(Math.floor(time * 100) / 100)}</b>
      </div>
      <div className="rd-footer">
        {running(s) && s.route.speed > 0 ? (
          <button aria-pressed={s.slow} onClick={() => game.slow()}>
            {s.slow ? tr("Вернуть скорость") : tr("Замедлить ×4")}
          </button>
        ) : (
          <span>{tr("h · высота t · такт")}</span>
        )}
      </div>
    </div>
  );
}
