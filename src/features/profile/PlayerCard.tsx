import {Contribution} from "../teachers/Contribution";
import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { tr, locale } from "../../i18n";
import { resolveAssetUrl } from "../../assets/avatarAssets";
import { AvatarInstance } from "../avatar/AvatarInstance";
import { DEFAULT_AVATARS } from "../avatar/defaultAvatars";
import { isHubReference, type HubAvatar } from "../avatar/hubCatalogue";
import { loadHubCatalogue } from "../avatar/hubLibrary";
import { avatarLibrary } from "../ekza/avatarLibrary";
import { useVerifiedAvatar } from "../ekza/useVerifiedAvatar";
import {
  ekza,
  getPlayerCard,
  savePlayerCard,
  saveIdentity,
  type PlayerIdentity,
  useEkza,
  type PublicPlayer,
  type PlayerSettings,
} from "../ekza/store";
import { ProfileFriends } from "../friends/Friends";
import "./player-card.css";

type Props = {
  target: string;
  self: boolean;
  name: string;
  avatar: string;
  online: boolean;
  close: () => void;
};

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? tr("Нет превью") : this.props.children;
  }
}

function Portrait({ avatar }: { avatar: string }) {
  const resolved = useVerifiedAvatar(avatar);
  const builtin = DEFAULT_AVATARS.find((item) => item.url === avatar);
  const [hub, setHub] = useState<HubAvatar>();
  useEffect(() => {
    if (!isHubReference(avatar)) return;
    let active = true;
    void loadHubCatalogue().then(
      (list) => {
        if (active) setHub(list.find((item) => item.reference === avatar));
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [avatar]);
  const model = avatarLibrary.resolveReference(avatar);
  const title = builtin?.name || model?.name || hub?.name || tr("Свой аватар");
  const poster = builtin?.thumbnail || hub?.preview || model?.thumbnailUrl;
  return (
    <figure>
      <div className="pc-portrait">
        {poster ? (
          <img src={poster} alt={title} referrerPolicy="no-referrer" />
        ) : resolved ? (
          <PreviewBoundary>
            <Canvas dpr={1} frameloop="demand" camera={{ position: [0, 0, 3.8], fov: 36 }}>
              <ambientLight intensity={1.8} />
              <directionalLight position={[2, 4, 4]} intensity={2.2} />
              <Suspense fallback={null}>
                <AvatarInstance url={resolveAssetUrl(resolved)} targetHeight={2} groundOffset={1} />
              </Suspense>
            </Canvas>
          </PreviewBoundary>
        ) : (
          tr("Нет превью")
        )}
      </div>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

function Editor({
  initial,
  accountId,
  onSaved,
  cancel,
}: {
  initial: PlayerSettings & Partial<PlayerIdentity>;
  accountId: string;
  onSaved: () => void;
  cancel: () => void;
}) {
  const [displayName, setDisplayName] = useState(initial.displayName || "");
  const [handle, setHandle] = useState(initial.handle || "");
  const [listed, setListed] = useState(!!initial.listed);
  const [error, setError] = useState("");
  const [bio, setBio] = useState(initial.bio);
  const [showDate, setDate] = useState(initial.showDate);
  const [showLibrary, setLibrary] = useState(initial.showLibrary);
  const [saving, setSaving] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setError("");
        const renamed = initial.tag && (displayName !== initial.displayName ||
          handle !== initial.handle || listed !== initial.listed);
        if (renamed) {
          try {
            await saveIdentity(accountId, { displayName, handle, listed });
          } catch (e) {
            setSaving(false);
            setError((e as Error).message);
            return;
          }
        }
        try {
          if (bio.trim() !== initial.bio || showDate !== initial.showDate || showLibrary !== initial.showLibrary)
            await savePlayerCard(accountId, { bio: bio.trim(), showDate, showLibrary });
          onSaved();
        } catch {
          setSaving(false);
          setError(renamed ? tr("Имя сохранено. Не удалось обновить остальные настройки.") :
            tr("Не удалось сохранить профиль. Попробуйте ещё раз."));
        }
      }}
    >
      {initial.tag && <>
        <label className="pc-field">{tr("Отображаемое имя")}
          <input name="displayName" required dir="auto" maxLength={32} value={displayName}
            onChange={e => setDisplayName(e.target.value)} />
          <small>{tr("Можно повторять чужие имена. Используйте буквы или цифры, без @ и #.")}</small>
        </label>
        <label className="pc-field">@username
          <input name="handle" required maxLength={32} value={handle} autoCapitalize="none" spellCheck={false}
            pattern={"[a-zA-Z0-9][a-zA-Z0-9_.\\-]{2,31}"} onChange={e => setHandle(e.target.value.replace(/^@/, ""))} />
          <small>{tr("3–32 символа. Латиница, цифры, точка, дефис и подчёркивание. Начните с буквы или цифры.")}</small>
        </label>
        <p>{tr("Ваш постоянный номер #{0} не меняется вместе с именем.", initial.tag)}</p>
        <label>
          <input name="listed" type="checkbox" checked={listed} onChange={e => setListed(e.target.checked)} />
          {tr("Показывать имя, @username и номер в поиске Ekza")}
        </label>
      </>}
      <label className="pc-bio">
        {tr("О себе")}
        <small>{bio.length}/240</small>
        <textarea maxLength={240} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
      </label>
      <p>{tr("Текст увидят все в комнате. Оставьте поле пустым, чтобы удалить его.")}</p>
      <label>
        <input type="checkbox" checked={showDate} onChange={(e) => setDate(e.target.checked)} />
        {tr("Показывать дату регистрации")}
      </label>
      <label>
        <input type="checkbox" checked={showLibrary} onChange={(e) => setLibrary(e.target.checked)} />
        {tr("Показывать мою коллекцию аватаров")}
      </label>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={saving} onClick={cancel}>
          {tr("Отмена")}
        </button>
        <button className="pc-primary" disabled={saving}>
          {saving ? "…" : tr("Сохранить")}
        </button>
      </footer>
    </form>
  );
}

export default function PlayerCard({ target, self, avatar, name, online, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<PublicPlayer>();
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [editing, edit] = useState(false);
  const { catalogue, account } = useEkza();
  const ownId = self ? account?.account.id : undefined;
  const peerName = self ? "" : name;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setFailed(false);
    if (online)
      void getPlayerCard(target).then(
        (v) => {
          if (active) setData(v);
        },
        () => {
          if (active) setFailed(true);
        },
      );
    return () => {
      active = false;
    };
  }, [online, target, revision, peerName]);
  const retry = () => {
    edit(false);
    reload((n) => n + 1);
  };
  return (
    <dialog
      ref={dialog}
      className="player-card"
      aria-labelledby="pc-name"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <section>
        <header>
          <span>{self ? tr("Мой профиль") : tr("Профиль игрока")}</span>
          <button type="button" onClick={close} aria-label={tr("Close")}>
            ×
          </button>
        </header>
        <div className="pc-top">
          {online && <Portrait key={avatar} avatar={avatar} />}
          <div>
            <h2 id="pc-name">
              <bdi>{data?.member ? data.displayName || data.username : name}</bdi>
            </h2>
            {online && data?.member && data.tag && (
              <div className="pc-id" dir="ltr">@{data.handle} · #{data.tag}</div>
            )}
            {online && data && <strong>{data.member ? tr("Участник Ekza") : tr("Гость")}</strong>}
            {online && data?.member && (self || data.showDate) && (
              <p>
                {tr("Регистрация")} ·{" "}
                {data.registeredOn
                  ? new Date(data.registeredOn + "T00:00:00Z").toLocaleDateString(locale, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })
                  : tr("Нет данных")}
                {!data.showDate && <small>{tr("Только вы")}</small>}
              </p>
            )}
          </div>
        </div>
        {!online ? (
          <p>{tr("Игрок вышел из комнаты")}</p>
        ) : failed ? (
          <button type="button" onClick={retry}>
            {tr("Загрузить профиль ещё раз")}
          </button>
        ) : !data ? (
          <p role="status">{tr("Загружаем профиль…")}</p>
        ) : !data.member ? (
          <p>
            {self
              ? tr("Войдите в Ekza, чтобы заполнить профиль.")
              : tr("У гостя нет публичного профиля.")}
          </p>
        ) : editing && ownId ? (
          <Editor initial={data} accountId={ownId} cancel={retry} onSaved={retry} />
        ) : (
          <>
            {ownId && <>
              <button className="pc-primary" type="button" onClick={() => edit(true)}>
                {tr("Изменить профиль")}
              </button>
              {data.tag && <ProfileFriends close={close} />}
            </>}
            {!self && data.tag && data.handle && data.tag !== account?.account.tag &&
              <ProfileFriends close={close} peer={{ tag: data.tag, handle: data.handle, displayName: data.displayName || data.username }} />}
            {data.education && (
              <div className="pc-section">
                <h3>Ekza Education</h3>
                <div>✧ {tr("Очки просветления")} · {data.education.points.toLocaleString(locale)}</div>
                <div>{tr("{0} токенов", data.education.tokens.toLocaleString(locale))}</div>
                <Contribution score={data.education}/>
              </div>
            )}
            {data.bio && (
              <div className="pc-section">
                <h3>{tr("О себе")}</h3>
                <div dir="auto">{data.bio}</div>
              </div>
            )}
            {(self || data.showLibrary) && (
              <div className="pc-section">
                <h3>
                  {tr("Аватары в Space")} {data.avatars && <span>· {data.avatars.length}</span>}
                  {!data.showLibrary && <small>{tr("Только вы")}</small>}
                </h3>
                {!data.avatars ? (
                  <p>{tr("Коллекция временно недоступна")}</p>
                ) : !data.avatars.length ? (
                  <p>{tr("В коллекции пока нет аватаров для Space.")}</p>
                ) : (
                  <ul>
                    {data.avatars.map((item) => {
                      const preview = catalogue.find((v) => v.id === item.id)?.thumbnailUrl;
                      return (
                        <li key={item.id}>
                          {preview ? (
                            <img alt="" loading="lazy" src={preview} referrerPolicy="no-referrer" />
                          ) : (
                            <span aria-hidden>{item.name.slice(0, 1)}</span>
                          )}
                          <bdi>{item.name}</bdi>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
        {ownId && !editing && (
          <button type="button" onClick={() => { close(); void ekza.logout(); }}>
            {tr("Sign out of Space")}
          </button>
        )}
      </section>
    </dialog>
  );
}
