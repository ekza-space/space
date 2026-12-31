import { useRef, useState } from "react";
import { tr } from "../../i18n";
import { post, type Designer, type Receipt, type Snapshot } from "./api";

const starters = {
  jazz: tr("Сделай маленький джаз-клуб с пианино и местами для друзей."),
  garden: tr("Хочу читать в тени пальмы и пить чай с друзьями."),
  lounge: tr("Собери уютную гостиную для настольных игр."),
};

type Fields = {
  source?: string;
  brief?: string;
  sponsor: boolean;
  consent: string;
};

const approvalsOff = { sponsor: false, consent: "" };

// The panel unmounts while reviewing a sketch or switching tabs. Keep the
// user's text, node selection and retry key alive on the studio's lifetime.
export function useOrderDraft() {
  const [fields, setFields] = useState<Fields>(approvalsOff);
  const retry = useRef<{ key: string; id: string } | undefined>(undefined);
  function update(change: Partial<Fields>) {
    setFields((current) => ({ ...current, ...change }));
  }
  return {
    fields,
    update,
    retry,
    clearApprovals: () => update(approvalsOff),
    reset: () => setFields(approvalsOff),
  };
}

type Props = {
  state: Snapshot;
  character: Designer;
  order: ReturnType<typeof useOrderDraft>;
  remaining: number;
  choose: (id: string) => void;
  create: () => void;
  review: (id: string) => void;
  tab: (next: "connect" | "saved") => void;
  run: (work: () => Promise<void>) => void;
};

export default function Order({
  state,
  character,
  order,
  remaining,
  choose,
  create,
  review,
  tab,
  run,
}: Props) {
  const { fields, update, retry } = order;
  const { source, brief, sponsor, consent } = fields;
  const text = brief ?? starters[character.style];
  const nodeId =
    source ??
    character.preferredNodeId ??
    (state.nodes.some((n) => n.id === "local-operator") ? "local-operator" : "preset");
  const node = state.nodes.find((n) => n.id === nodeId);
  const own = state.me.id === character.ownerId;
  const external = node && node.id !== "local-operator" && node.id !== state.me.id;
  const nodeSignature = node ? JSON.stringify([character.id, node.id, node.model, node.name]) : "";
  const sponsored = sponsor && nodeId !== "preset";
  const canSponsor = character.canUseSponsor && nodeId !== state.me.id;
  const consentNeeded = external && consent !== nodeSignature;
  const preset = nodeId === "preset";
  const recommendation = character.preferredNodeId;

  function ask() {
    const data = {
      characterId: character.id,
      nodeId,
      useSponsor: sponsored,
      brief: preset ? starters[character.style] : text,
    };
    const key = JSON.stringify(data);
    if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() };
    const requestId = retry.current.id;
    void run(async () => {
      const r = await post<Receipt>("ask", { ...data, requestId });
      retry.current = undefined;
      review(r.id);
      update({ sponsor: false });
      window.scrollTo(0, 0);
    });
  }

  return (
    <section className="flow">
      <div className="inline">
        <h2>{tr("Декоратор")}</h2>
        <button className="soft" onClick={create}>
          ＋ {tr("Создать героя")}
        </button>
      </div>
      <label>
        {tr("Персонаж")}
        <select value={character.id} onChange={(e) => choose(e.target.value)}>
          {state.characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.author}
            </option>
          ))}
        </select>
      </label>
      <p>{character.id === "orbit-kitten" ? tr(character.personality) : character.personality}</p>
      <div>
        <label>
          {tr("Источник вычислений")}
          <select
            value={nodeId}
            onChange={(e) => {
              update({ source: e.target.value, ...approvalsOff });
            }}
          >
            <option value="preset">{tr("Готовый шаблон · бесплатно")}</option>
            {state.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} · {n.model}
                {n.busy ? " · " + tr("В работе") : ""}
              </option>
            ))}
            {!preset && !node && <option value={nodeId}>{tr("Узел отключён")}</option>}
          </select>
        </label>
        <div className="source-tools">
          {own && (node || recommendation) && (
            <button
              className="underline"
              onClick={() =>
                run(async () => {
                  await post("bind", {
                    characterId: character.id,
                    nodeId: recommendation === nodeId || !node ? null : nodeId,
                  });
                  update({ source: undefined });
                })
              }
            >
              {recommendation === nodeId || !node ? tr("Отвязать узел") : tr("Закрепить за героем")}
            </button>
          )}
          <button className="underline" onClick={() => tab("connect")}>
            {tr("Подключить GPU")} ↗
          </button>
        </div>
      </div>
      {!preset && (
        <label>
          {tr("Что собрать?")}
          <textarea
            rows={3}
            maxLength={320}
            value={text}
            onChange={(e) => update({ brief: e.target.value })}
          />
        </label>
      )}
      {preset ? (
        <p>{tr("Готовая расстановка в стиле героя. Для собственных запросов подключите модель.")}</p>
      ) : (
        <p>
          {tr(
            "Оператор увидит запрос и характер героя. За готовый эскиз узлу начисляется 6 кредитов, автору за первое сохранение другим игроком ещё 4."
          )}
        </p>
      )}
      {external && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={!consentNeeded}
            onChange={(e) => update({ consent: e.target.checked ? nodeSignature : "" })}
          />
          {tr("Разрешаю отправить запрос оператору {0}. Не указываю личные данные.", node.name)}
        </label>
      )}
      {!preset && (canSponsor || sponsored) && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={sponsored}
            onChange={(e) => update({ sponsor: e.target.checked })}
          />
          {canSponsor
            ? tr("Использовать подаренный запуск")
            : tr("Подарок уже использован. Снимите отметку для оплаты своими кредитами.")}
        </label>
      )}
      <button
        className="primary"
        onClick={ask}
        disabled={
          !preset &&
          (!node ||
            node.busy ||
            consentNeeded ||
            !text.trim() ||
            (sponsored ? !canSponsor : state.me.balance < 10))
        }
      >
        {preset
          ? tr("Посмотреть шаблон")
          : sponsored
          ? tr("Сделать эскиз в подарок")
          : tr("Сделать эскиз · до 10 кр.")}
      </button>
      {!preset && !sponsored && state.me.balance < 10 && (
        <small>{tr("Не хватает кредитов. Попробуйте бесплатный шаблон.")}</small>
      )}
      {remaining > 0 && (
        <button onClick={() => tab("saved")}>
          {tr("На просмотре")} · {remaining}
        </button>
      )}
    </section>
  );
}
