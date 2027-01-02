import { checkpoint, courses, resume } from "./courses.mjs";

const protocol = "ekza.experience/v1";
const labels = {
  ru: ["Загружаем остров…", "Остров не открылся. Вернись к другим занятиям."],
  en: ["Opening the island…", "This island could not open. Go back to the other activities."],
  zh: ["正在打开小岛…", "无法打开小岛，请返回其他活动。"],
};

export function mount(root, { id, lang, progress, save, exit }) {
  if (!courses.has(id)) throw new Error("Unknown island");
  const language = Object.prototype.hasOwnProperty.call(labels, lang) ? lang : "ru";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.style.cssText = "text-align:center;padding:1rem;color:#222f58";
  status.textContent = labels[language][0];
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'";
  frame.referrerPolicy = "no-referrer";
  frame.title = root.getAttribute("aria-label") || "Ekza Kids";
  frame.style.cssText = "width:100%;height:100%;border:0;display:block";
  const resource = document.createElement("script");
  let port;
  let closed = false;
  let playing = false;
  let paint;
  const timer = setTimeout(fail, 12_000);

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    cancelAnimationFrame(paint);
    port?.close();
    resource.onload = resource.onerror = frame.onload = null;
    resource.remove();
    status.remove();
    frame.remove();
  }
  function fail() {
    if (closed) return;
    close();
    status.textContent = labels[language][1];
    root.replaceChildren(status);
  }

  frame.onload = () => {
    // A second load invalidates the session. A unique transferred port is
    // the only inbound path from this sandbox, never window.onmessage.
    if (port || !frame.contentWindow) return fail();
    const channel = new MessageChannel();
    port = channel.port1;
    let started = false;
    port.onmessage = ({ data }) => {
      if (closed || data?.protocol !== protocol) return;
      if (data.type === "error") return fail();
      if (!started && data.type === "ready") {
        started = true;
        paint = requestAnimationFrame(() => {
          paint = requestAnimationFrame(() => {
            clearTimeout(timer);
            playing = true;
            port.postMessage({ protocol, type: "start", context: { language }, saved: resume(id, progress) });
          });
        });
      } else if (playing && data.type === "exit") {
        close();
        exit();
      } else if (playing && data.type === "save") {
        try {
          save(checkpoint(id, data.value, data.activity?.progress));
        } catch {
          port.postMessage({ protocol, type: "save-error" });
        }
      }
    };
    frame.contentWindow.postMessage({ protocol, type: "connect" }, "*", [channel.port2]);
  };
  resource.onload = () => {
    if (typeof resource.ekzaLesson !== "string") return fail();
    frame.srcdoc = resource.ekzaLesson;
    delete resource.ekzaLesson;
    resource.remove();
    root.replaceChildren(frame);
  };
  resource.onerror = fail;
  resource.src = "islands/" + id + ".js";
  root.replaceChildren(status);
  document.head.append(resource);
  return () => {
    close();
    status.remove();
  };
}
