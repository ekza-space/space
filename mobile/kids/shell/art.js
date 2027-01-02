// Inlined so the same illustrations work inside both offline WebViews.
const svg = (box, content, cls = "") =>
  '<svg aria-hidden="true" focusable="false" class="' + cls + '" viewBox="' + box + '">' + content + "</svg>";

const star = '<path d="M12 1C13.6 1 14.5 6.4 16.3 7.5S23.5 7.8 23.3 10 18.5 14.3 18.3 16.2 20.5 23 18.4 23 13.9 20.3 12 20.3 7 24 5.3 22.8 5.9 17.7 5.4 15.8 0 11.6.7 9.7 6.1 8.3 7.8 7.2 10.1 1 12 1Z"/>';
const shine = '<path fill="#fff" d="M0-12 Q1-1 10 0 Q1 1 0 12 Q-1 1-10 0 Q-1-1 0-12"/>';
const icons = {
  star: '<g fill="#e99126" transform="translate(0 1)">' + star + '</g><g fill="#ffce38">' + star + '</g><path stroke="#fff3ac" stroke-width="2" stroke-linecap="round" d="m8 10 2-1 2-4"/>',
  cube: '<path d="M12 2 22 7v11l-10 5-10-5V7ZM2 7l10 5 10-5M12 12v11"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  back: '<path d="m11 5-7 7 7 7M5 12h15"/>',
  exit: '<path d="m6 6 12 12M6 18 18 6"/>',
  play: '<path fill="currentColor" d="M6 5q0-4 3-2l12 8q2 1 0 3L9 21q-3 2-3-2Z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
};
export const icon = key => svg("0 0 24 25", icons[key], "symbol " + key);

const hues = {
  berry: ["#ff9090", "#ff565f", "#da3b57"],
  wave: ["#78d8ff", "#4c98ff", "#3661d1"],
  mint: ["#83efd4", "#2fcca9", "#129e93"],
  grape: ["#c2a3ff", "#9569f7", "#6343ce"],
  sun: ["#ffeb72", "#ffba32", "#ee8620"],
  cream: ["#fff", "#fffdfa", "#dad8fb"],
};
const colors = Object.entries(hues).map(([name,[a,b,c]]) =>
  `<linearGradient id="kids-${name}" x2=".18" y2="1"><stop stop-color="${a}"/><stop offset=".68" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
).join("");
const color = id => "url(#kids-" + id + ")";
const block = (x,y,degrees,w,h,r,fill,inside) => `<g transform="translate(${x} ${y}) rotate(${degrees})">
  <rect x="${-w/2}" y="${-h/2 + 5}" width="${w}" height="${h}" rx="${r}" fill="${hues[fill][2]}"/>
  <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${r}" fill="${color(fill)}"/>
  <path d="M${-w/2+5} ${-h/2+r} q1 ${5-r} ${r-4} ${5-r} h${w/3}" fill="none" stroke="#fff" stroke-opacity=".46" stroke-linecap="round" stroke-width="3"/>
  ${inside}</g>`;
const note = (x,y,d,fill) => `<g transform="translate(${x} ${y}) rotate(${d})" fill="${color(fill)}">
  <ellipse rx="9" ry="7"/><path d="M4 0v-24q0-3 4-2l11 3v8l-10-2V0Z"/></g>`;
const face = (x,y) => `<g fill="#332551" transform="translate(${x} ${y})">
  <ellipse rx="2.8" ry="4" cx="-10"/><ellipse rx="2.8" ry="4" cx="10"/>
  <path d="M-4 4q4 5 8 0" fill="none" stroke="#332551" stroke-width="2.5" stroke-linecap="round"/></g>`;
const glyph = text => `<text fill="#fff" text-anchor="middle" y="16" font-family="Nunito,sans-serif" font-weight="1000" font-size="48">${text}</text>`;
const match = `<g transform="translate(-19 -22) scale(1.6)" fill="${color("sun")}">${star}</g>${face(0,0)}`;
const drawings = {
  letters: lang => block(102,49,12,59,61,13,"wave",glyph(lang === "ru" ? "Б" : "B"))
    + block(56,58,-11,62,63,14,"berry",glyph("A")),
  count: () => block(37,56,-10,42,52,10,"mint",glyph("1"))
    + block(121,54,10,42,52,10,"grape",glyph("3"))
    + block(78,48,-1,50,59,12,"sun",glyph("2")),
  keys: () => note(32,34,-14,"wave") + note(115,28,15,"berry")
    + block(81,62,-6,105,54,12,"grape",
      Array.from({length:7},(_,i) => `<rect x="${-45+i*13}" y="-14" width="12.2" height="35" rx="3" fill="${color("cream")}"/>`).join("")
      + [1,2,4,5,6].map(i => `<rect x="${-49+i*13}" y="-14" width="8" height="22" rx="2" fill="#362860"/>`).join("")
      + '<circle cx="-38" cy="-20" r="3" fill="#ffde51"/><circle cx="-29" cy="-20" r="3" fill="#55eaba"/>'),
  pairs: () => block(54,50,-15,56,71,11,"grape",match)
    + block(106,54,11,56,71,11,"berry",match),
  pattern: () => block(52,65,-10,48,44,10,"wave",face(0,2))
    + `<circle cx="105" cy="65" r="26" fill="${color("berry")}"/>
    <path d="M88 57q3-9 12-10" fill="none" stroke="#fff" stroke-width="4" opacity=".6" stroke-linecap="round"/>
    ${face(105,65)}
    <path d="M61 35 80 7q5-7 11 0l17 26q6 10-7 12l-33 2q-14 0-7-12" fill="${color("sun")}"/>${face(84,28)}`,
  mail: () => `<g transform="rotate(-16,77,50)">
    <circle cx="65" cy="49" r="39" fill="${color("sun")}"/><circle cx="48" cy="26" r="6" fill="#f3a133"/>
    <circle cx="36" cy="45" r="4" fill="#f3a133"/>${face(67,36)}</g>`
    + block(95,65,11,75,47,9,"cream",
      '<path d="M-34-18 0 6 34-18M-34 19l21-19M34 19 13 0" fill="none" stroke="#aca8ef" stroke-width="3"/><path d="M0 12C-24-2-7-12 0-4 7-12 24-2 0 12" fill="#ff5669"/>')
    + '<g transform="translate(126 21)">' + shine + '</g>',
};

export function picture(key,lang) {
  return svg("0 0 160 108", '<ellipse fill="#37307e" opacity=".12" cx="80" cy="96" rx="44" ry="6"/>' +
    '<g transform="translate(18 21) scale(.72)">' + shine + "</g>" + drawings[key](lang), "picture");
}
export function sky() {
  const clouds = [0,1,2,3,4,5].map(i => `<i class="cloud cloud${i}"></i>`).join("");
  return `<div class="sky" aria-hidden="true">${svg("0 0 1 1","<defs>"+colors+"</defs>","paints")}${clouds}</div>`;
}
export function mascot() {
  return `<div class="mascot" aria-hidden="true"><img src="kitten.webp" alt="">
    ${svg("0 0 180 140",'<g transform="translate(27 41)">'+shine+'</g><g transform="translate(149 70) scale(.65)">'+shine+'</g><g transform="translate(130 15) rotate(10)">'+icons.star+'</g><path fill="#fff" d="M9 115c-5-17 13-27 28-24 7-23 42-19 48 0 18-11 38-2 39 13q28-16 42 10c15 31-156 30-157 1"/>')}</div>`;
}
