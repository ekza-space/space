import { language, tr } from "../../i18n";
import { powerLabel, type Power } from "./world";

export type NodeChoice = { id: string; name: string; model: string };
export type Machine = NodeChoice & {
  slots: number;
  used: number;
  shared: boolean;
  busy: boolean;
  online: boolean;
  retryMs: number;
};
type Props = {
  nodes: Machine[];
  selected: NodeChoice | null | undefined;
  assigned?: Power;
  busy: boolean;
  choose: (node: NodeChoice | null) => void;
};

export function PowerChoice({ nodes, selected, assigned, busy, choose }: Props) {
  const local = nodes.find((n) => !n.shared && n.online && n.used < n.slots);
  const target = assigned ? assigned.nodeId : selected === undefined ? local?.id : selected?.id;
  const node = nodes.find((n) => n.id === target);
  const shared = assigned?.shared ?? node?.shared;
  const status =
    assigned?.status ??
    (!target
      ? "off"
      : !node?.online
        ? "offline"
        : node.used >= node.slots
          ? "full"
          : node.busy
            ? "busy"
            : node.retryMs
              ? "cooling"
              : "online");
  return (
    <section className="wk-power">
      <div>
        <strong data-power={status}>{powerLabel[status]}</strong>
        <a href={"/characters.html?tab=connect&lang=" + language} target="_blank" rel="noopener">
          {tr("Мой GPU")} ↗
        </a>
      </div>
      <label>
        <select
          aria-label={tr("Компьютер для разговоров")}
          value={target ?? ""}
          disabled={busy}
          onChange={(event) => {
            const item = nodes.find((n) => n.id === event.target.value);
            choose(item ? { id: item.id, name: item.name, model: item.model } : null);
          }}
        >
          <option value="">{tr("Без модели · готовые реплики")}</option>
          {target && !node && (
            <option value={target} disabled>
              {assigned?.name ?? selected?.name} · {tr("Offline")}
            </option>
          )}
          {nodes.map((n) => (
            <option
              key={n.id}
              value={n.id}
              disabled={!n.online || (n.used >= n.slots && n.id !== assigned?.nodeId)}
            >
              {n.name} · {n.model} · {n.online ? n.used + "/" + n.slots : tr("Offline")}
            </option>
          ))}
        </select>
      </label>
      {shared && <p>{tr("Владелец узла увидит профиль героя и вопрос гостя с его согласия.")}</p>}
    </section>
  );
}
