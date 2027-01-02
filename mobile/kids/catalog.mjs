import { mount as forest } from "./modules/forest/index.js";
import { mount as piano } from "./modules/piano/index.js";
import { mount as island } from "./modules/islands/index.js";

// Display order is independent of progress keys. Names use the shell language.
// The two alphabets inside Letter Isles are selected in the lesson itself.
export const catalog = [
  { id: "letter-isles", icon: "letters", name: ["Азбука", "Letters", "字母"], mount: island },
  { id: "counting-islands", icon: "count", name: ["Счёт", "Counting", "数一数"], mount: island },
  { id: "piano", icon: "keys", name: ["Пианино", "Piano", "钢琴"], mount: typeof __FOREST_PIANO__ !== "undefined" && __FOREST_PIANO__ ? forest : piano },
  { id: "memory-islands", icon: "pairs", name: ["Найди пару", "Pairs", "找一对"], mount: island },
  { id: "pattern-islands", icon: "pattern", name: ["Узоры", "Patterns", "找规律"], mount: island },
  { id: "moon-mail", icon: "mail", name: ["Лунная почта", "Moon Mail", "月球邮局"], mount: island },
];
