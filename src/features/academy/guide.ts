import type { Academy } from "./session";

// The visual steps remain usable on devices without a Russian speech engine.
const scripts: [number, string][][] = [
  [
    [1, "Вот парабола. При икс, равном единице, наклон касательной равен двум."],
    [0, "Сдвинем точку к вершине. Касательная стала горизонтальной. Здесь производная равна нулю."],
    [-1, "Слева график убывает. При икс, равном минус единице, производная равна минус двум."],
    [1.5, "Для этой параболы производная равна удвоенному иксу. Проверьте это в любой точке."],
  ],
  [
    [-1.6, "Начнём слева. График растёт, и золотая касательная идёт вверх."],
    [-1, "Мы достигли вершины. Здесь производная равна нулю."],
    [0, "А теперь наклон отрицательный. Рост сменился убыванием, значит, мы прошли точку максимума."],
    [1, "В этой точке касательная снова горизонтальна. Проверьте, что произойдёт чуть правее."],
  ],
  [
    [1, "Посмотрим на площадь под прямой. Пока границы совпадают, площадь равна нулю."],
    [2, "Сдвинем правую границу к двум. Под прямой появилась трапеция с площадью три."],
    [2.5, "Как посчитать её площадь для любой границы? Первообразная двух икс равна икс в квадрате."],
    [3, "Возведите правую границу в квадрат и вычтите квадрат левой границы. Сверьте результат с доской."],
  ],
];

export function startGuide(s: Academy) {
  const script = scripts[s.snapshot().lesson],
    synth = window.speechSynthesis;
  const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith("ru") && v.localService);
  let live = true,
    timer = 0,
    speaking = false;
  const cancel = () => {
    live = false;
    clearTimeout(timer);
    if (speaking) synth?.cancel();
    s.cancelGuide = undefined;
    s.change({ caption: "", notice: "" });
  };
  s.cancelGuide = cancel;
  const step = (i: number) => {
    if (!live) return;
    if (i === script.length) {
      cancel();
      return;
    }
    const [x, caption] = script[i];
    s.change({ x, caption, quiz: false });
    let finished = false;
    const advance = () => {
      if (finished || !live) return;
      finished = true;
      clearTimeout(timer);
      speaking = false;
      timer = window.setTimeout(() => step(i + 1), 400);
    };
    const silent = () => {
      if (!live || finished) return;
      clearTimeout(timer);
      timer = window.setTimeout(advance, Math.max(3900, caption.length * 61));
    };
    if (voice && synth) {
      const speech = new SpeechSynthesisUtterance(caption);
      speech.lang = "ru-RU";
      speech.voice = voice;
      speech.rate = 0.98;
      speech.onend = advance;
      speech.onerror = silent;
      speaking = true;
      timer = window.setTimeout(advance, 15000);
      synth.speak(speech);
    } else {
      if (!i) s.change({ notice: "Нет локального русского голоса. Включены субтитры." });
      silent();
    }
  };
  s.change({ draw: s.snapshot().draw + 1 });
  step(0);
}
