import { tr } from "../../i18n";
import { post, type Designer } from "./api";

export const styles = {
  jazz: tr("Джаз-клуб"),
  garden: tr("Зимний сад"),
  lounge: tr("Гостиная"),
};

export type CharacterDraft = Pick<Designer, "name" | "avatar" | "style" | "personality">;

type Props = {
  draft: CharacterDraft;
  setDraft: (draft?: CharacterDraft) => void;
  choose: (id: string) => void;
  run: (work: () => Promise<void>) => void;
};

export default function CharacterEditor({ draft, setDraft, choose, run }: Props) {
  return (
    <form
      className="flow"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const created = await post<Designer>("create", draft);
          choose(created.id);
        });
      }}
    >
      <div className="inline">
        <h2>{tr("Новый герой")}</h2>
        <button type="button" className="quiet" onClick={() => setDraft(undefined)}>
          {tr("Отмена")}
        </button>
      </div>
      <label>
        {tr("Имя")}
        <input
          autoFocus
          required
          maxLength={40}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <div className="choices">
        {(["kitten", "orbit"] as const).map((avatar) => (
          <button
            type="button"
            key={avatar}
            aria-pressed={draft.avatar === avatar}
            onClick={() => setDraft({ ...draft, avatar })}
          >
            {avatar === "kitten" ? "Orbit Kitten" : "Orbit"}
          </button>
        ))}
      </div>
      <label>
        {tr("Характер и поведение")}
        <textarea
          required
          rows={4}
          maxLength={400}
          value={draft.personality}
          placeholder={tr("Шутит, любит тёплый свет, всегда оставляет место для гостей.")}
          onChange={(e) => setDraft({ ...draft, personality: e.target.value })}
        />
      </label>
      <label>
        {tr("Стиль комнаты")}
        <select
          value={draft.style}
          onChange={(e) => setDraft({ ...draft, style: e.target.value as Designer["style"] })}
        >
          {Object.entries(styles).map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p>
        {tr(
          "Имя и характер видны всем в этой локальной студии. После создания выберите вычислительный узел."
        )}
      </p>
      <button type="submit" className="primary" disabled={!draft.name.trim() || !draft.personality.trim()}>
        {tr("Создать героя")}
      </button>
    </form>
  );
}
