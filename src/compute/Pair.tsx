import { useEffect, useRef, useState, type FormEvent } from "react";
import { computeRequest } from "../features/ekza/compute";
import { HubSignIn } from "../features/ekza/HubSignIn";
import { claimRequest, model, pairingCode, type Device } from "./connect";
import { date, Icon, issue, now, Scope, t } from "./ui";

export function Pair({ accountId, paired }: { accountId?: string; paired: (device: Device) => void }) {
  const [input, setInput] = useState("");
  const [preview, show] = useState<Device>();
  const [consent, allow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [expired, expire] = useState(false);
  const inFlight = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => inFlight.current?.abort(), []);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => expire(true), Math.max(0, preview.expiresAt * 1000 - Date.now()));
    return () => clearTimeout(timer);
  }, [preview]);

  if (!accountId)
    return (
      <div className="signin">
        <h2>{t("Войдите в Ekza", "Sign in to Ekza", "登录 Ekza")}</h2>
        <p>
          {t(
            "После входа можно посмотреть свои очки и подключить устройство по коду.",
            "Sign in to see your points or link a computer with a device code.",
            "登录后可以查看积分或通过验证码添加设备。",
          )}
        </p>
        <HubSignIn />
      </div>
    );

  const code = pairingCode(input);
  const claim = preview && claimRequest(code, preview, consent, now());
  function reset() {
    show(undefined);
    setInput("");
    allow(false);
    expire(false);
    fail("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accountId || !code || busy || inFlight.current) return;
    const action = preview ? claimRequest(code, preview, consent, now()) : { action: "preview", code };
    if (!action) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    fail("");
    try {
      const { device } = await computeRequest<{ device: Device }>(accountId, action, controller.signal);
      if (controller.signal.aborted) return;
      if (preview) {
        if (device.id !== preview.id || device.state === "pending") throw new Error();
        paired(device);
      } else {
        if (!claimRequest(code, device, true, now())) {
          fail(issue({ status: 410 }));
          return;
        }
        show(device);
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        const unknownCode = (e as { status?: number })?.status === 403;
        fail(
          unknownCode
            ? t(
                "Код недействителен или уже использован. Запросите новый код в локальной панели.",
                "Invalid or used code. Request a new code in the local panel.",
                "验证码无效或已使用。请在本机面板重新获取验证码。",
              )
            : issue(e),
        );
      }
    } finally {
      inFlight.current = undefined;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="pair">
      {preview ? (
        <>
          <h2>{t("Проверьте устройство", "Review the device", "核对设备")}</h2>
          <p>
            {t(
              "Сверьте имя и отпечаток модели с данными на компьютере. Подключайте только свой компьютер.",
              "Match the name and model digest with the details on your computer. Only link your own computer.",
              "请核对电脑上的设备名称和模型摘要。仅连接自己的电脑。",
            )}
          </p>
          <dl className="specs">
            <dt>{t("Устройство", "Device", "设备")}</dt>
            <dd>{preview.name}</dd>
            <dt>ID</dt>
            <dd>{preview.id}</dd>
            <dt>{t("Модель", "Model", "模型")}</dt>
            <dd>{model}</dd>
            <dt>{t("Отпечаток", "Digest", "摘要")}</dt>
            <dd>{preview.digest}</dd>
            <dt>{t("Код действует до", "Code expires", "验证码到期时间")}</dt>
            <dd>{date(preview.expiresAt)}</dd>
          </dl>
          <Scope />
          <label className="consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy || expired}
              onChange={(e) => allow(e.currentTarget.checked)}
            />
            {t(
              "Разрешаю этой видеокарте обрабатывать сообщения из общего чата для Orbit Kitten. Я могу приостановить работу или отозвать доступ.",
              "I allow this GPU to process public chat messages for Orbit Kitten. I can pause it or revoke access.",
              "我允许此 GPU 为 Orbit Kitten 处理公共聊天消息。我可以暂停运行或撤销访问权限。",
            )}
          </label>
          {expired && (
            <p role="alert">
              {t(
                "Срок кода истёк. Запросите новый в локальной панели.",
                "The code expired. Request a new code in the local panel.",
                "验证码已过期，请在本机面板重新获取验证码。",
              )}
            </p>
          )}
          <div className="actions">
            <button className="primary" disabled={!claim || busy || expired}>
              {t("Подключить устройство", "Link device", "连接设备")}
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={reset}>
              {t("Другой код", "Use another code", "换个验证码")}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2>
            <label htmlFor="device-code">{t("Код устройства", "Device code", "设备验证码")}</label>
          </h2>
          <p id="pair-tip">
            {t(
              "Введите 12 символов из панели Compute или терминала. Не делитесь этим кодом.",
              "Enter the 12 characters from the Compute panel or terminal. Keep this code private.",
              "请输入 Compute 面板或终端中显示的 12 个字符。请勿分享此验证码。",
            )}
          </p>
          <div className="actions">
            <input
              id="device-code"
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="AB12 CD34 EF56"
              value={input}
              maxLength={32}
              readOnly={busy}
              aria-describedby="pair-tip"
              onChange={(e) => {
                setInput(e.target.value);
                fail("");
              }}
            />
            <button type="submit" className="primary" disabled={!code || busy}>
              {t("Проверить код", "Check code", "验证")}
              <Icon name="next" />
            </button>
          </div>
          {input && !code && (
            <p className="note">
              {t("Допустимы цифры и буквы A–F.", "Use digits and letters A–F.", "请使用数字和字母 A–F。")}
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
