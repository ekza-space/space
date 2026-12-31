import { MODEL } from "../../../scripts/teachers/model.mjs";
import { tr } from "../../i18n";
import type { Education } from "./education";

// Both Education entry points use the same grant. Registering a device for
// all subjects and reporting its NVIDIA inventory are independent choices.
export function volunteerCommand(topic: Education["topic"] | "all", reportGpu = false) {
  return `node ekza-education.cjs ${topic} ${MODEL} 60${reportGpu ? " --gpu" : ""}`;
}

export function ComputerLink({
  pool,
  buttonClass,
  label,
}: {
  pool: Pick<Education, "link">;
  buttonClass?: string;
  label: string;
}) {
  const title = tr("Код из терминала");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
        pool.link(field.value, true);
        field.value = "";
      }}
    >
      <input
        type="password"
        autoComplete="off"
        name="code"
        aria-label={title}
        placeholder={title}
        minLength={16}
        maxLength={16}
        pattern="[0-9a-fA-F]{16}"
        required
      />
      <button type="submit" className={buttonClass}>
        {label}
      </button>
    </form>
  );
}

export function UnlinkComputers({
  pool,
  className,
}: {
  pool: Pick<Education, "withdraw">;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (confirm(tr("Отключить все добровольные подключения и отвязать свой профиль?"))) pool.withdraw();
      }}
    >
      {tr("Отвязать все компьютеры")}
    </button>
  );
}
