import { useEffect, useState, useSyncExternalStore } from "react";
import { locale, tr } from "../../../../i18n";
import type { Academy } from "../../session";
import { Icon } from "../../Icon";
import { moveText } from "../study";
import { date, endings, exhibits, museum, score, type Archived, type Museum } from "./museum";
import "./museum.css";

function Gallery({ m }: { m: Museum }) {
  const { index, busy } = m.snapshot();
  return (
    <section className="mu-gallery">
      <h1>{tr("Музей шахмат")}</h1>
      <div className="mu-card ac-glass">
        <div className="mu-steps">
          <button aria-label={tr("Предыдущая витрина")} onClick={() => m.select(index - 1)}>
            <Icon id="prev" />
          </button>
          <div aria-live="polite">
            <small>
              {m.story.theme}　·　0{index + 1} / 0{exhibits.length}
            </small>
            <h2>{m.story.meet}</h2>
          </div>
          <button aria-label={tr("Следующая витрина")} onClick={() => m.select(index + 1)}>
            <Icon id="next" />
          </button>
        </div>
        <div className="mu-years">
          {exhibits.map(({ game }, i) => (
            <button key={game.id} aria-pressed={i === index} onClick={() => m.select(i)}>
              {game.day.slice(0, 4)}
            </button>
          ))}
        </div>
        <button className="mu-gold" disabled={busy} onClick={m.view}>
          <Icon id="play" />
          {tr("Смотреть партию")}
        </button>
      </div>
    </section>
  );
}

function rating(g: Archived) {
  if (g.delta === null) return tr("Без рейтинга");
  const signed = (d: number) => (d > 0 ? "+" + d : String(d));
  return "Elo　" + signed(g.delta) + " / " + signed(-g.delta);
}
function Records({ m, logged }: { m: Museum; logged: boolean }) {
  const { page, busy, list, online } = m.snapshot();
  const top = page === "top";
  return (
    <section className="mu-records ac-glass">
      <small>EKZA　/　{top ? "TOP 50" : tr("Шахматный клуб")}</small>
      <div className="mu-steps">
        <h2>{top ? tr("Рейтинг игроков") : tr("Архив партий")}</h2>
        {!top && logged && (
          <button disabled={busy || !online} aria-pressed={!!list?.mine} onClick={() => m.list(!list?.mine)}>
            {tr("Мои партии")}
          </button>
        )}
        <button disabled={busy || !online} aria-label={tr("Обновить")} onClick={() => m.list(!!list?.mine)}>
          <Icon id="again" />
        </button>
      </div>
      {top && (
        <p>
          {tr(
            "Стартовый рейтинг — 1200 Elo. Результат учитывается после двух ходов каждого игрока. Выход из такой партии засчитывается как поражение.",
          )}
        </p>
      )}
      {list &&
        (top ? (
          list.leaders.length ? (
            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>{tr("Игрок")}</th>
                  <th>Elo</th>
                  <th>{tr("Победы")}</th>
                  <th>{tr("Ничьи")}</th>
                  <th>{tr("Поражения")}</th>
                </tr>
              </thead>
              <tbody>
                {list.leaders.map((l, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>
                      <bdi>{l.name}</bdi>
                    </td>
                    <td>{l.rating}</td>
                    <td>{l.wins}</td>
                    <td>{l.draws}</td>
                    <td>{l.losses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>{tr("Здесь появятся первые игроки с рейтинговыми партиями.")}</p>
          )
        ) : list.games.length ? (
          <>
            {list.games.map((g) => (
              <button key={g.id} className="mu-game" disabled={busy || !online} onClick={() => m.load(g.id)}>
                <div>
                  <small>
                    № {g.id}　·　{date(g)}
                  </small>
                  <b>
                    <bdi>{g.white}</bdi> — <bdi>{g.black}</bdi>
                  </b>
                </div>
                <div>
                  <small>{rating(g)}</small>
                  {score(g)}
                </div>
                <Icon id="play" />
              </button>
            ))}
            {list.more && (
              <button
                disabled={busy || !online}
                onClick={() => m.list(list.mine, list.games[list.games.length - 1].id)}
              >
                {tr("Ещё партии")}
              </button>
            )}
          </>
        ) : (
          <p>{tr("Здесь появятся завершённые партии клуба. Откройте стол и пригласите соперника.")}</p>
        ))}
      {busy && <p role="status">{tr("Загрузка…")}</p>}
    </section>
  );
}
function Invite({ m }: { m: Museum }) {
  const { screen, busy, online } = m.snapshot();
  const [copied, mark] = useState(false);
  const code = screen?.code;
  useEffect(() => {
    mark(false);
  }, [code]);
  if (!online) return null;
  if (!screen)
    return (
      <button className="mu-invite" disabled={busy} onClick={m.share}>
        {tr("Смотреть с друзьями")}
      </button>
    );
  const url = location.origin + location.pathname + "#museum=" + screen.code;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      mark(true);
    } catch {
      document.querySelector<HTMLInputElement>(".mu-link input")?.select();
    }
  };
  return (
    <div className="mu-link">
      <small>
        {m.host ? tr("Вы ведёте показ") : tr("Совместный показ")}　·　{screen.members.length} / 12
      </small>
      <div>
        <input aria-label={tr("Ссылка для друзей")} readOnly value={url} onFocus={(e) => e.target.select()} />
        <button onClick={copy}>{copied ? tr("Скопировано") : tr("Копировать")}</button>
        <button aria-label={tr("Смотреть отдельно")} title={tr("Смотреть отдельно")} onClick={m.stopSharing}>
          <Icon id="close" />
        </button>
      </div>
    </div>
  );
}
function Viewer({ m }: { m: Museum }) {
  const { study } = m;
  const { ply, playing: solo } = useSyncExternalStore(study.subscribe, study.snapshot);
  const { record, screen } = m.snapshot();
  const playing = screen?.playing ?? solo;
  const locked = !!screen && !m.host;
  const [preview, setPreview] = useState<number>();
  const title = record ? tr("Партия № {0}", record.id) : m.story.meet;
  return (
    <section className="mu-viewer ac-glass">
      <small>
        {record ? date(record) : m.story.theme}　·　{study.game.result}
      </small>
      <h2>{title}</h2>
      <div className="mu-names">
        <bdi>{study.game.w}</bdi> — <bdi>{study.game.b}</bdi>
      </div>
      <p>{record ? endings[record.result] + "　·　" + rating(record) : m.narration}</p>
      <div className="mu-chapters">
        <button disabled={locked} aria-pressed={ply === 0} onClick={() => m.seek(0)}>
          {tr("Начало")}
        </button>
        {!record && (
          <button
            disabled={locked}
            aria-pressed={ply >= study.end - 3 && ply < study.end}
            onClick={() => m.seek(study.end - 3)}
          >
            {tr("Ключевой момент")}
          </button>
        )}
        <button disabled={locked} aria-pressed={ply === study.end} onClick={() => m.seek(study.end)}>
          {tr("Финал")}
        </button>
      </div>
      <div className="mu-steps">
        <strong>{moveText(study.position.move)}</strong>
        <small>
          {preview ?? ply} / {study.end}
        </small>
      </div>
      <input
        type="range"
        min="0"
        max={study.end}
        value={preview ?? ply}
        aria-label={tr("Ход партии")}
        disabled={locked}
        onChange={(e) => {
          const next = +e.target.value;
          if (screen && e.target.matches(":active")) setPreview(next);
          else m.seek(next);
        }}
        onPointerUp={(e) => {
          if (screen) m.seek(+e.currentTarget.value);
          setPreview(undefined);
        }}
        onPointerCancel={() => setPreview(undefined)}
      />
      <div className="mu-transport">
        <button disabled={locked || ply === 0} aria-label={tr("Предыдущий ход")} onClick={() => m.seek(ply - 1)}>
          <Icon id="prev" />
        </button>
        <button
          disabled={locked}
          className="mu-gold"
          aria-label={playing ? tr("Остановить показ") : tr("Автопоказ")}
          onClick={m.play}
        >
          <Icon id={playing ? "pause" : "play"} />
        </button>
        <button
          disabled={locked || ply === study.end}
          aria-label={tr("Следующий ход")}
          onClick={() => m.seek(ply + 1)}
        >
          <Icon id="next" />
        </button>
        <button aria-label={tr("Повернуть доску")} onClick={study.flip}>
          <Icon id="flip" />
        </button>
      </div>
      <Invite m={m} />
    </section>
  );
}

export default function MuseumHud({
  session,
  enabled,
  leave,
}: {
  session: Academy;
  enabled: boolean;
  leave?: () => void;
}) {
  const m = museum(session);
  const { page, error, record } = useSyncExternalStore(m.subscribe, m.snapshot);
  const { roster, chessName } = useSyncExternalStore(session.subscribe, session.snapshot);
  const remote = !!session.connectClub;
  useEffect(() => {
    session.change({ focus: false, notice: "" });
    if (remote && session.connectClub) return m.bind(session.connectClub, location.hash);
    return () => m.page("gallery");
  }, [session, m, remote]);
  useEffect(() => {
    if (!enabled) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (delta) {
        if (page === "gallery") m.select(m.snapshot().index + delta);
        if (page === "viewer") m.seek(Math.max(0, Math.min(m.study.end, m.study.snapshot().ply + delta)));
      } else if (
        e.code === "Space" &&
        !e.repeat &&
        page === "viewer" &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        m.play();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled, m, page]);
  return (
    <div className={"ac-root mu-root mu-" + page + "-mode"} lang={locale}>
      <header>
        <button
          className="ac-glass"
          onClick={() =>
            page === "gallery" ? session.toChess() : m.page(page === "viewer" && record ? "archive" : "gallery")
          }
        >
          <Icon id="back" />
          {page === "gallery"
            ? remote && roster
              ? tr("Клуб")
              : tr("К задачам")
            : page === "viewer" && record
              ? tr("Архив")
              : tr("В зал")}
        </button>
        {remote && roster && page !== "viewer" && (
          <nav className="ac-glass">
            <button aria-pressed={page === "archive"} onClick={() => m.page("archive")}>
              {tr("Архив")}
            </button>
            <button aria-pressed={page === "top"} onClick={() => m.page("top")}>
              {tr("Рейтинг")}
            </button>
          </nav>
        )}
        {leave && (
          <button className="ac-glass" aria-label={tr("К мирам")} onClick={leave}>
            <Icon id="close" />
          </button>
        )}
      </header>
      {page === "gallery" ? (
        <Gallery m={m} />
      ) : page === "viewer" ? (
        <Viewer m={m} />
      ) : (
        <Records m={m} logged={!!chessName} />
      )}
      {error && (
        <button className="ac-glass mu-error" role="alert" onClick={m.dismiss}>
          {error}
          <Icon id="close" />
        </button>
      )}
    </div>
  );
}
