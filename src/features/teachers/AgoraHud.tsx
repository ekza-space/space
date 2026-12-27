import { tr } from "../../i18n";
import MobileControls from "../../components/MobileControls";
import type { Classroom } from "./session";

type Props = {
  teacher: Classroom;
  open: boolean;
  thirdPerson: boolean;
  players: number;
  mobile: boolean;
  leave: () => void;
};
export function AgoraHud({ teacher, open, thirdPerson, players, mobile, leave }: Props) {
  return (
    <div className="stoa" data-touch={mobile} data-reading={open}>
      <header>
        <button
          className="teacher-exit"
          aria-label={tr("Вернуться в Portal Hall")}
          title={tr("Вернуться в Portal Hall")}
          onClick={leave}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M21 12H3m8-8-8 8 8 8" />
          </svg>
          <span>Ekza Space</span>
        </button>
        <div className="stoa-brand">Agora</div>
        {!open && (
          <div className="stoa-tools">
            <span>
              <svg viewBox="0 0 24 24" aria-hidden>
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2 20c0-8.5 14-8.5 14 0M15 5a3 3 0 0 1 0 6m2 3q5 1 5 6" />
              </svg>
              {players} {tr("в зале")}
            </span>
            <button
              type="button"
              className="stoa-camera"
              onClick={teacher.switchCamera}
              aria-pressed={thirdPerson}
              title={tr("Switch camera (V)")}
              aria-label={tr("Switch camera (V)")}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M2 8V3h5m10 0h5v5M2 16v5h5m10 0h5v-5" />
                {thirdPerson ? (
                  <>
                    <circle cx="12" cy="9" r="3" />
                    <path d="M6 19c0-7 12-7 12 0" />
                  </>
                ) : (
                  <>
                    <path d="M4 12Q12 1 20 12Q12 23 4 12Z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </>
                )}
              </svg>
              {!mobile && <kbd>V</kbd>}
            </button>
          </div>
        )}
      </header>
      {!open && (
        <>
          {mobile && <MobileControls controlsEnabled />}
          <footer>
            <div className="stoa-title">
              <div>{tr("Философия · Оракул")}</div>
              <h1>{tr("Сократ")}</h1>
            </div>
            <div className="teacher-start">
              <button onClick={() => teacher.open()}>
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M4 17a8 8 0 0 1-1.6-5C2.4 6.7 6.9 3 12 3s9.6 3.7 9.6 9-4.5 9-9.6 9a11 11 0 0 1-4.5-1L3 21.3Z" />
                </svg>
                {tr("Открыть беседу")}
                {!mobile && <kbd>E</kbd>}
              </button>
            </div>
            <div className="stoa-baseline">
              {!mobile && (
                <div className="stoa-keys">
                  <span>
                    <kbd>WASD</kbd>
                    {tr("Движение")}
                  </span>
                  <span>
                    <kbd>Shift</kbd>
                    {tr("Бег")}
                  </span>
                  <span>
                    {tr("Мышь")}　/　{tr("Обзор")}
                  </span>
                </div>
              )}
              <a
                href="/models/agora/CREDITS.txt"
                target="_blank"
                rel="noopener noreferrer"
                title={tr("О скульптуре")}
              >
                3D　/　Rama　↗
              </a>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
