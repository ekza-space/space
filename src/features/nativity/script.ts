import type { Language } from "../../i18n";
import type { Shot, Speaker } from "./model";

type Line = [ru: string, en: string, zh: string];
const strings = {
  title: ["Рождество Христово", "The Nativity", "耶稣降生"],
  vigil: ["Сочельник", "Christmas Eve", "平安夜"],
  film: ["Смотреть", "Watch", "观看"],
  start: ["В начало", "Restart", "从头开始"],
  cast: ["Герои", "People", "人物"],
  talk: ["Поговорить", "Talk", "交谈"],
  resume: ["К фильму", "Back to film", "回到影片"],
  exit: ["Вернуться в зал", "Return to hall", "返回大厅"],
  pause: ["Пауза", "Pause", "暂停"],
  play: ["Продолжить", "Play", "继续播放"],
  next: ["Дальше", "Next", "下一幕"],
  previous: ["Назад", "Previous", "上一幕"],
  waiting: ["Продолжение в полночь", "The story continues at midnight", "故事将在午夜继续"],
  january: ["7 января · 00:00 (UTC+3)", "January 7 · 00:00 (UTC+3)", "1月7日 · 00:00 (UTC+3)"],
  december: ["25 декабря · 00:00 (UTC)", "December 25 · 00:00 (UTC)", "12月25日 · 00:00 (UTC)"],
  greeting: ["С Рождеством Христовым!", "Merry Christmas!", "圣诞快乐！"],
  source: ["По мотивам Евангелий от Луки и Матфея", "Adapted from the Gospels of Luke and Matthew", "改编自《路加福音》和《马太福音》"],
  inspired: ["Художественный пересказ", "Dramatization", "故事改编"],
  narrator: ["Рассказчик", "Narrator", "旁白"],
  angel: ["Ангел", "Angel", "天使"],
  mary: ["Богородица", "Mary", "圣母马利亚"],
  joseph: ["Иосиф", "Joseph", "约瑟"],
  manger: ["Ясли", "Manger", "马槽"],
  child: ["Младенец Христос", "Christ Child", "圣婴耶稣"],
  shepherd: ["Пастух", "Shepherd", "牧羊人"],
  shepherd2: ["Юный пастух", "Young shepherd", "少年牧羊人"],
  magus: ["Волхв с золотом", "Bearer of gold", "献黄金的贤士"],
  magus2: ["Волхв с благовониями", "Bearer of incense", "献香料的贤士"],
  speak: ["С кем поговорить?", "Who would you like to meet?", "想和谁交谈？"],
  another: ["Другой герой", "Meet someone else", "其他人物"],
  newborn: ["Христос родился! Посмотреть продолжение", "Christ is born! Continue the story", "基督降生了！继续观看"],
} satisfies Record<string, Line>;

export function words(lang: Language) {
  const idx = { ru: 0, en: 1, zh: 2 }[lang];
  const text = (key: keyof typeof strings) => strings[key][idx];
  const name = (id: Speaker, born: boolean) => text(id === "child" && !born ? "manger" : id);
  const caption = (id: Shot) => {
    const [book, range, ...line] = script[id];
    const label = book === "Lk" ? ["Лк", "Luke", "路加福音"] : ["Мф", "Matthew", "马太福音"];
    return { line: line[idx], source: label[idx] + " " + range };
  };
  return { text, name, caption };
}

// Dialogue and narration are original adaptations. The address alongside
// each line points to the source of the episode, not to a literal quotation.
const script: Record<Shot, ["Lk" | "Mt", string, ...Line]> = {
  town: ["Lk", "2:1–5",
    "В Вифлееме зажигают свет. По дороге из Назарета в город Давида пришли двое — Иосиф и Мария.",
    "Lamps glow in Bethlehem. Two travellers from Nazareth have reached the city of David, Joseph and Mary.",
    "伯利恒亮起灯火。约瑟和马利亚从拿撒勒远道而来，到了大卫的城。"],
  joseph: ["Mt", "1:20–24",
    "Помню, как во сне ангел велел мне не бояться принять Марию. Он и имя Младенца назвал — Иисус.",
    "In my dream an angel told me to welcome Mary without fear. He even gave me the child’s name. Jesus.",
    "我记得梦里天使叫我放心迎娶马利亚，还告诉我要给孩子起名叫耶稣。"],
  mary: ["Lk", "1:30–38",
    "Ангел сказал, что мой Сын будет назван Сыном Всевышнего. Я доверилась Господу. Теперь я жду.",
    "The angel said my son would be called the Son of the Most High. I put my trust in the Lord. Now I wait.",
    "天使说，我的儿子将被称为至高者的儿子。我信靠主，静静等候。"],
  waiting: ["Lk", "2:6–7",
    "В доме для путников места не нашлось. Рядом с Марией — ясли, из которых кормят скот. Время совсем близко.",
    "There was no room in the guest quarters. Beside Mary stood a manger where the animals ate. The hour drew near.",
    "客房里没有地方了。马利亚身旁只有喂牲口的马槽。时候近了。"],
  birth: ["Lk", "2:6–7",
    "В Вифлееме родился Иисус Христос. Мария бережно спеленала своего Первенца и положила Его в ясли.",
    "Jesus Christ was born in Bethlehem. Mary wrapped her firstborn snugly in cloth and laid him in the manger.",
    "耶稣基督在伯利恒降生了。马利亚用布把头生的儿子裹好，轻轻放在马槽里。"],
  angel: ["Lk", "2:8–14",
    "Пастухи, не страшитесь! Делюсь с вами радостью для всего народа. В городе Давида этой ночью родился ваш Спаситель.",
    "Shepherds, take heart! My news will bring joy to all the people. Tonight in David’s city your Saviour has been born.",
    "牧羊人，不要害怕！我带来了万民的喜讯。今夜，你们的救主在大卫的城里降生了。"],
  flock: ["Lk", "2:12–16",
    "Пойдём скорее в Вифлеем! Ангел дал нам знак. Мы узнаем Его по пелёнкам и яслям.",
    "Quick, let’s go to Bethlehem! The angel gave us a sign. Look for a baby in swaddling cloths, lying in a manger.",
    "快去伯利恒吧！天使给了我们一个记号。我们要找一个裹着布、躺在马槽里的婴孩。"],
  witness: ["Lk", "2:16–18",
    "Вот Он! Всё, как нам было сказано. Расскажем и вам, почему мы этой ночью оставили поле.",
    "There he is! Just as we were told. Let us tell you what brought us here from the fields tonight.",
    "快看！和天使说的一样。让我们告诉你们，今晚我们为什么离开田野来到这里。"],
  star: ["Mt", "2:1–2, 9–10",
    "Позже мы, волхвы с Востока, вновь увидели звезду. Как мы обрадовались, когда она остановилась над тем местом, где был Младенец!",
    "Later, we travellers from the East saw the star again. What joy when it came to rest above the place where the child was!",
    "后来，我们这些东方来的贤士又看见了那颗星。它停在孩子所在之处的上方，我们欢喜极了！"],
  gifts: ["Mt", "2:11",
    "Мы поклонились Младенцу и открыли наши ларцы. Вот наши дары Ему — золото, ладан и смирна.",
    "We bowed before the child and opened our treasures. For him we brought gold, frankincense and myrrh.",
    "我们俯身敬拜圣婴，打开宝盒，献上黄金、乳香和没药。"],
  heart: ["Lk", "2:19",
    "Я слушаю и запоминаю каждое слово. Буду хранить всё это в сердце.",
    "I listen and remember every word. I will keep all these things in my heart.",
    "我听着，记着每一句话。我会把这一切珍藏在心里。"],
  peace: ["Lk", "2:14, 20",
    "Пастухи вернулись к стадам, славя Бога за всё, что увидели и услышали. А над землёй ещё звучала весть о мире.",
    "The shepherds went back to their flocks praising God for all they had seen and heard. The message of peace still rang in the air.",
    "牧羊人回到羊群中，为所见所闻赞美上帝。平安的佳音仍回荡在大地上。"],
};
