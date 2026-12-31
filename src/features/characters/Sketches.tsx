import { language, tr } from "../../i18n";
import { lookupProp } from "../props/catalog";
import { post, type Receipt, type Snapshot } from "./api";
import { Bill, statusLabel } from "./History";

type SavedProps = {
  rooms: Receipt[];
  remaining: Receipt[];
  open: (receipt: Receipt) => void;
  design: () => void;
};

export function SavedSketches({ rooms, remaining, open, design }: SavedProps) {
  const link = (r: Receipt) => (
    <button key={r.id} className="pick" onClick={() => open(r)}>
      <span>
        <b>{r.characterName}</b>
        <small>
          {statusLabel(r.status)} · {r.model}
        </small>
      </span>
      <div className="pieces" aria-hidden>
        {r.props?.slice(0, 3).map((id) => (
          <img key={id} src={"/room-props/" + id + ".png"} alt="" />
        ))}
      </div>
    </button>
  );
  return (
    <section className="flow">
      <h2>{tr("Мои эскизы")}</h2>
      {remaining.length > 0 && (
        <>
          <h3>{tr("На просмотре")}</h3>
          {remaining.map(link)}
        </>
      )}
      <p>{tr("Сохранённые наборы мебели можно открыть на своей планете через меню обстановки.")}</p>
      {rooms.map(link)}
      {!rooms.length && (
        <button className="primary" onClick={design}>
          {tr("Сделать эскиз")}
        </button>
      )}
    </section>
  );
}

type ReviewProps = {
  receipt: Receipt;
  state: Snapshot;
  close: () => void;
  run: (work: () => Promise<void>) => void;
};

export function ReviewSketch({ receipt, state, close, run }: ReviewProps) {
  const pieces = receipt.props ?? [];
  function resolve(accept: boolean) {
    run(async () => {
      await post("resolve", { id: receipt.id, accept });
      if (!accept) close();
    });
  }
  return (
    <section className="flow" aria-live="polite">
      <div>
        <span className="kicker">{receipt.model}</span>
        <h2>{statusLabel(receipt.status)}</h2>
      </div>
      {receipt.say && <blockquote>{receipt.nodeId === "preset" ? tr(receipt.say) : receipt.say}</blockquote>}
      {receipt.status === "failed" && (
        <p>{tr("Узел не вернул подходящий эскиз. Резерв полностью возвращён.")}</p>
      )}
      {pieces.length > 0 && (
        <div className="swatches">
          {pieces.map((id) => (
            <span key={id}>
              <img alt="" src={"/room-props/" + id + ".png"} />
              {tr(lookupProp(id)?.title ?? id)}
            </span>
          ))}
        </div>
      )}
      {receipt.payerId !== state.me.id && (
        <p>
          {tr("Плательщик")} · {receipt.payer}
        </p>
      )}
      <Bill value={receipt} />
      {receipt.status === "ready" && (
        <>
          <button className="primary" onClick={() => resolve(true)}>
            {tr("Сохранить эскиз")}
          </button>
          <button onClick={() => resolve(false)}>{tr("Отклонить")}</button>
        </>
      )}
      {receipt.status === "saved" && state.roomsEnabled && (
        <>
          <p>{tr("Арендуйте планету бесплатно. В обстановке выберите «Эскизы» и сохраните комнату.")}</p>
          <a className="primary" href={"/space/1?lang=" + language + "#planets"}>
            {tr("Открыть планеты")} ↗
          </a>
        </>
      )}
      {receipt.status !== "ready" && <button onClick={close}>{tr("Назад в студию")}</button>}
    </section>
  );
}
