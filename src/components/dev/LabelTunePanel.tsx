import { tr } from "../../i18n";
import { useEffect, useState } from "react";
import { SPACE_AVATAR_INSTANCE_SCALE } from "../../features/scenes/sceneConfig";

// Live tuning for a player's name/chat labels + avatar scale. Toggle with Cmd+/
// (Cmd+?). Values are pushed up via onChange and can be copied as JSON so the
// dialed-in numbers can be baked in as defaults.
export type LabelTune = {
  avatarScale: number;
  nameOff: number;
  nameScale: number;
  chatOff: number;
  chatScale: number;
  chatText: string; // local test chat message (no server needed)
};

export const DEFAULT_LABEL_TUNE: LabelTune = {
  avatarScale: SPACE_AVATAR_INSTANCE_SCALE,
  nameOff: 10,
  nameScale: 0.5,
  chatOff: 11.25,
  chatScale: 0.42,
  chatText: "",
};

function Row({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <span>{label}</span>
        <input
          type="number"
          step={step}
          value={value}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onChange(v);
          }}
          style={{
            width: 64,
            background: "rgba(255,255,255,0.1)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: 5,
            color: "#fff",
            padding: "2px 5px",
            fontSize: 12,
            fontFamily: "ui-monospace, monospace",
          }}
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", marginTop: 4 }}
      />
    </div>
  );
}

export default function LabelTunePanel({
  tune,
  setTune,
}: {
  tune: LabelTune;
  setTune: (t: LabelTune) => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "/" || e.key === "?")) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;

  const set = (k: keyof LabelTune, v: number) => setTune({ ...tune, [k]: v });
  const copy = () => {
    // Exclude the transient chat test text from the copied config.
    const { chatText: _omit, ...cfg } = tune;
    const text = JSON.stringify(cfg, null, 2);
    const done = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 90,
        left: 12,
        zIndex: 99999,
        width: 230,
        maxHeight: "80vh",
        overflowY: "auto",
        padding: 14,
        borderRadius: 12,
        background: "rgba(10,15,26,0.9)",
        color: "#fff",
        fontFamily: "ui-monospace, monospace",
        fontSize: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <b>{tr("Label tuner")}</b>
        <button
          type="button"
          onClick={() => setOpen(false)}
          style={{ border: "none", background: "transparent", color: "#fff", cursor: "pointer" }}
        >
          ✕
        </button>
      </div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ marginBottom: 4 }}>{tr("Chat test (no server)")}</div>
        <input
          type="text"
          value={tune.chatText}
          placeholder={tr("type to preview a bubble…")}
          onChange={(e) => setTune({ ...tune, chatText: e.target.value })}
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "rgba(255,255,255,0.1)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: 6,
            color: "#fff",
            padding: "6px 8px",
            fontSize: 12,
            fontFamily: "ui-sans-serif, system-ui, sans-serif",
          }}
        />
      </div>
      <Row label={tr("Avatar size")} value={tune.avatarScale} min={0.1} max={4} step={0.05} onChange={(v) => set("avatarScale", v)} />
      <Row label={tr("Name height")} value={tune.nameOff} min={-2} max={6} step={0.05} onChange={(v) => set("nameOff", v)} />
      <Row label={tr("Name size")} value={tune.nameScale} min={0.05} max={4} step={0.05} onChange={(v) => set("nameScale", v)} />
      <Row label={tr("Chat height")} value={tune.chatOff} min={-2} max={8} step={0.05} onChange={(v) => set("chatOff", v)} />
      <Row label={tr("Chat size")} value={tune.chatScale} min={0.05} max={4} step={0.05} onChange={(v) => set("chatScale", v)} />
      <button
        type="button"
        onClick={copy}
        style={{
          marginTop: 8,
          width: "100%",
          padding: "8px 0",
          borderRadius: 8,
          border: "none",
          background: copied ? "#00c49a" : "#2d7de0",
          color: "#fff",
          cursor: "pointer",
          fontWeight: 700,
        }}
      >
        {copied ? tr("✓ Copied!") : tr("Copy JSON")}
      </button>
    </div>
  );
}
