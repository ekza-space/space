// Version-free, language-independent keys also appear in saved diaries.
// Every question and reply within a topic can pair with one another.
type Line = [ru: string, en: string, zh: string];
type Lines = Record<"ask" | "help" | "press" | "resist" | "reconcile", Line>;
const lines = new Map<string, Line>();
function topic(key: string, opening: Lines, response: Lines) {
  for (const [role, phrases] of [
    ["a", opening],
    ["b", response],
  ] as const) {
    for (const [intent, words] of Object.entries(phrases)) {
      lines.set(key + "." + role + "." + intent, words);
    }
  }
}

topic(
  "hello",
  {
    ask: ["Привет! Ищешь портал?", "Hi! Looking for a gate?", "嗨！你在找传送门吗？"],
    help: ["Привет! Показать зал?", "Hi! Want a tour?", "你好！要逛逛吗？"],
    press: ["Привет! Скорее за мной!", "Hi! Quick, follow me!", "嗨！快跟我来！"],
    resist: ["Привет! Я пока здесь.", "Hi! I’ll stay here.", "嗨！我先留在这儿。"],
    reconcile: ["Привет! Давай вместе?", "Hi! Team up?", "你好！一起吧？"],
  },
  {
    ask: ["Привет! Где тут лес?", "Hi! Where’s the forest?", "嗨！森林在哪儿？"],
    help: ["Привет! У меня есть карта.", "Hi! I’ve got a map.", "你好！我有地图。"],
    press: ["Привет! Сначала к мосту!", "Hi! Bridge first!", "嗨！先去桥边！"],
    resist: ["Пока просто осмотрюсь.", "Just looking around.", "我先四处看看。"],
    reconcile: ["Давай начнём отсюда.", "Let’s start here.", "从这里开始吧。"],
  }
);
topic(
  "chart",
  {
    ask: ["Что за точка на карте?", "What’s this dot?", "地图上的点是什么？"],
    help: ["Я отмечу наш мост.", "I’ll mark the bridge.", "我来标出这座桥。"],
    press: ["Скорее, сверь карту!", "Check the map, quick!", "快核对地图！"],
    resist: ["Карта вверх ногами!", "The map’s upside down!", "地图拿反了！"],
    reconcile: ["Сверим наши карты?", "Compare our maps?", "对照一下地图？"],
  },
  {
    ask: ["А где мы на карте?", "Where are we on it?", "那我们在哪儿？"],
    help: ["Давай покажу на карте.", "Let me point it out.", "我来指给你看。"],
    press: ["Сперва найди север!", "Find north first!", "先找正北！"],
    resist: ["Тут нет даже зала!", "The hall’s missing!", "连大厅都没标！"],
    reconcile: ["Давай начертим вместе.", "Let’s draw it together.", "一起画张新的吧。"],
  }
);
topic(
  "light",
  {
    ask: ["Почему портал мигает?", "Why does it flicker?", "传送门怎么在闪？"],
    help: ["Я посчитаю вспышки.", "I’ll count the flashes.", "我来数闪光。"],
    press: ["Следи за огнями!", "Watch the lights!", "看好那些光！"],
    resist: ["Слишком ярко!", "Too bright!", "太亮了！"],
    reconcile: ["Посмотрим издалека?", "Watch from afar?", "在远处看怎么样？"],
  },
  {
    ask: ["Это азбука Морзе?", "Is that Morse code?", "那是摩斯电码吗？"],
    help: ["Я запишу ритм.", "I’ll note the rhythm.", "我来记下节奏。"],
    press: ["Смотри на синий!", "Watch the blue one!", "盯着蓝色的看！"],
    resist: ["У меня рябит в глазах.", "I’m seeing spots.", "我都看花眼了。"],
    reconcile: ["Отойдём на шаг.", "Let’s step back.", "一起退一步吧。"],
  }
);
topic(
  "guests",
  {
    ask: ["Как встречать гостей?", "How do we greet guests?", "怎么迎接访客？"],
    help: ["Я встречу новичков.", "I’ll greet newcomers.", "我去迎接新朋友。"],
    press: ["К мосту! Встречаем гостей!", "To the bridge! Guests!", "去桥边迎接访客！"],
    resist: ["Не пугай новичков!", "Don’t scare new folks!", "别吓到新朋友！"],
    reconcile: ["Встретим гостей вдвоём?", "Greet them together?", "一起去迎接吧？"],
  },
  {
    ask: ["Помашем им лапой?", "Shall we wave?", "要挥挥手吗？"],
    help: ["Покажу им порталы.", "I’ll show the gates.", "我带他们看传送门。"],
    press: ["Собирай всех тут!", "Gather everyone here!", "让大家来这儿集合！"],
    resist: ["Только без фанфар!", "No fanfare, please!", "别大张旗鼓！"],
    reconcile: ["Хватит улыбки.", "A smile will do.", "微笑就够了。"],
  }
);
topic(
  "trail",
  {
    ask: ["Кто поведёт отряд?", "Who leads the party?", "谁来带队？"],
    help: ["У меня есть компас!", "I’ve got a compass!", "我有指南针！"],
    press: ["В поход! Не отставай!", "Let’s go! Keep up!", "出发！跟上！"],
    resist: ["Этот путь слишком крут.", "Too steep for me.", "这条路太陡了。"],
    reconcile: ["Пойдём коротким путём?", "Take a shortcut?", "走捷径好吗？"],
  },
  {
    ask: ["А если через мост?", "Across the bridge?", "从桥上走呢？"],
    help: ["Покажу лёгкий путь.", "I know an easy route.", "我知道一条好走的路。"],
    press: ["Я веду, за мной!", "I’ll lead. Follow me!", "我带路，跟着我！"],
    resist: ["Без карты я никуда.", "No map, no trip.", "没地图我可不走。"],
    reconcile: ["Выберем путь вместе.", "Let’s pick a path.", "一起选条路吧。"],
  }
);
topic(
  "piano",
  {
    ask: ["Слышишь рояль?", "Hear that piano?", "听见钢琴声了吗？"],
    help: ["Я сыграю мелодию.", "I’ll play the melody.", "我来弹旋律。"],
    press: ["Играй быстрее!", "Play it faster!", "弹快点！"],
    resist: ["Какой быстрый ритм!", "That’s too fast!", "节奏太快了！"],
    reconcile: ["Сыграем в четыре руки?", "Try a duet?", "四手联弹怎么样？"],
  },
  {
    ask: ["А можно вальс?", "How about a waltz?", "来首圆舞曲？"],
    help: ["Я подыграю.", "I’ll play along.", "我来伴奏。"],
    press: ["С первой ноты, марш!", "From the top!", "从头再来！"],
    resist: ["Я лучше послушаю.", "I’d rather listen.", "我还是听吧。"],
    reconcile: ["Поймаем общий ритм.", "Let’s find our beat.", "一起找节拍吧。"],
  }
);
topic(
  "forest",
  {
    ask: ["За грибами в лес?", "Mushroom hunt?", "去森林采蘑菇？"],
    help: ["Я возьму корзинку.", "I’ll bring a basket.", "我带上篮子。"],
    press: ["Ищи красные грибы!", "Find the red caps!", "找红蘑菇！"],
    resist: ["Без корзинки не пойду!", "I need a basket first!", "没篮子我可不去！"],
    reconcile: ["Поделим грибы поровну?", "Split the mushrooms?", "蘑菇平分好吗？"],
  },
  {
    ask: ["Проверим у озера?", "Check by the lake?", "去湖边找找？"],
    help: ["Моя корзинка на двоих.", "We can share mine.", "我的篮子够两人用。"],
    press: ["Сперва на холм!", "Hilltop first!", "先去山顶！"],
    resist: ["Я пока побуду здесь.", "I’ll stay here for now.", "我暂时留在这儿。"],
    reconcile: ["Давай собирать вместе.", "Let’s pick together.", "一起采吧。"],
  }
);
topic(
  "chess",
  {
    ask: ["Как тут ходит конь?", "How does a knight move?", "这里的马怎么走？"],
    help: ["Я расставлю фигуры.", "I’ll set up the board.", "我来摆棋子。"],
    press: ["Твой ход!", "Your move!", "轮到你了！"],
    resist: ["Мой король в ловушке!", "My king’s trapped!", "我的王被困住了！"],
    reconcile: ["Сыграем без часов?", "Play without a clock?", "不计时下盘棋？"],
  },
  {
    ask: ["А где второй конь?", "Where’s the other knight?", "另一匹马呢？"],
    help: ["Покажу любимый ход.", "I’ll show you a trick.", "我教你一招。"],
    press: ["Давай блиц!", "Blitz game!", "来盘快棋！"],
    resist: ["Я ещё думаю!", "I’m still thinking!", "我还在想！"],
    reconcile: ["Может, ничья?", "Call it a draw?", "要不算和棋？"],
  }
);
topic(
  "crew",
  {
    ask: ["Помнишь нашу встречу?", "Remember when we met?", "记得初次见面吗？"],
    help: ["Я берегу нашу карту.", "I kept our map safe.", "我们的地图我收好了。"],
    press: ["Ещё раз тем же путём!", "Same route, let’s go!", "沿老路再走一回！"],
    resist: ["Только не тот лабиринт!", "Not that maze again!", "别再去那个迷宫了！"],
    reconcile: ["Снова в одной команде?", "Team up again?", "再组一次队？"],
  },
  {
    ask: ["По знакомой тропе?", "Our old trail?", "走熟悉的小路？"],
    help: ["Я прикрою, как всегда.", "I’ve got your back.", "我照旧掩护你。"],
    press: ["Ставлю на новый путь!", "Let’s try a new path!", "这次走新路！"],
    resist: ["А я хочу к новым мирам.", "I want new worlds.", "我想去新的世界。"],
    reconcile: ["Главное, что мы вместе.", "We’ve got each other.", "在一起就好。"],
  }
);
topic(
  "truce",
  {
    ask: ["Как нам договориться?", "How do we settle this?", "怎么才能谈妥？"],
    help: ["Давай я тебя выслушаю.", "I’m listening.", "我先听你说。"],
    press: ["Решай уже!", "Time to decide!", "快做决定吧！"],
    resist: ["Не хочу снова спорить.", "No more arguments.", "我不想再吵了。"],
    reconcile: ["Прости. Мир?", "Sorry. Truce?", "抱歉。和好吧？"],
  },
  {
    ask: ["Попробуем заново?", "Start again?", "重新来过？"],
    help: ["Я помогу, если хочешь.", "I can help if you like.", "需要的话我来帮忙。"],
    press: ["Тогда веду я!", "Then I lead!", "那就我带队！"],
    resist: ["Дай мне ещё минуту.", "Give me a minute.", "再给我一分钟。"],
    reconcile: ["Мир! Дай пять!", "Truce! High five!", "和好！击掌！"],
  }
);

export function socialLine(key: string, lang: "ru" | "en" | "zh"): string {
  return lines.get(key)?.[lang === "ru" ? 0 : lang === "zh" ? 2 : 1] ?? "";
}
