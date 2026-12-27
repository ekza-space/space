import { locale, tr } from "../../i18n";
import { MODEL } from "../../../scripts/teachers/model.mjs";

import type { Usage } from "./usage";

export function modelName(name: string) {
  return name === MODEL ? "Gemma 4 · 26B · Q4_K_M" : name;
}
export function Contribution({ score }: { score: { tokens: number; models?: Usage[] } }) {
  const usage = score.models ?? [];
  const legacy = score.tokens - usage.reduce((total, row) => total + row.tokens, 0);
  return (
    <>
      {usage.map((row) => (
        <small
          key={row.model}
          title={row.model}
          style={{ display: "block", lineHeight: 1.55, marginTop: 6, overflowWrap: "anywhere" }}
        >
          <strong>{modelName(row.model)}</strong>
          <br />
          {tr("Ответы · {0}", row.answers.toLocaleString(locale))}　/　
          {tr("Токены · {0}", row.tokens.toLocaleString(locale))}
        </small>
      ))}
      {legacy > 0 && (
        <small style={{ display: "block" }}>
          {tr("Без данных о модели · {0} токенов", legacy.toLocaleString(locale))}
        </small>
      )}
    </>
  );
}
export function Admission({ pending }: { pending: number }) {
  return (
    <p role="status">
      {pending > 0
        ? tr("Ожидают допуска · {0}. Эти компьютеры не получают вопросы.", String(pending))
        : tr(
            "Узел получит вопросы только после проверки оператором. Каждый ответ добровольца проверяет узел Ekza.",
          )}
    </p>
  );
}
