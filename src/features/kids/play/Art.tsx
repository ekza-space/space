import type { Creature, Shape } from "./round";

function Smile({ x = 50, y = 52, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#243359">
      {[-12, 12].map((offset) => (
        <g key={offset} transform={`translate(${offset} 0)`}>
          <ellipse rx="3.2" ry="4.3" />
          <circle cx="-1" cy="-1.7" r="1.2" fill="white" />
          <ellipse cy="7" rx="5.5" ry="2.7" fill="#ff7980" opacity=".8" />
        </g>
      ))}
      <path d="M-5 5Q0 12 5 5" stroke="#243359" strokeWidth="2.8" fill="none" strokeLinecap="round" />
    </g>
  );
}

const pictures = {
  fish: (
    <>
      <path
        d="M62 43Q97 10 92 34L88 49Q99 81 86 74L62 60M32 29Q51 2 65 21L59 36M39 70Q55 94 71 74L60 66"
        fill="#f97342"
      />
      <ellipse cx="42" cy="50" rx="37" ry="28" fill="#ff9231" />
      <path d="M7 56C19 83 63 77 77 55Q64 78 42 78Q12 77 7 56" fill="#e85739" />
      <path
        d="M37 23Q47 20 52 23Q39 50 53 77L38 78Q25 47 37 23M60 26L69 31Q59 50 69 70L61 75Q48 52 60 26"
        fill="#fff4dd"
      />
      <path d="M37 52Q64 39 52 61Q41 75 37 52" fill="#f97a24" />
      <ellipse cx="24" cy="36" rx="8" ry="3" fill="#ffd972" transform="rotate(-27 24 36)" />
      <Smile x={23} y={49} scale={0.65} />
    </>
  ),
  turtle: (
    <>
      <path
        d="M17 49Q-1 35 7 27Q17 22 29 36M13 57Q-2 68 8 73Q20 78 32 65M44 34Q45 4 66 8Q79 17 61 39M42 67Q46 96 66 92Q77 84 60 64"
        fill="#32bba0"
      />
      <ellipse cx="38" cy="50" rx="30" ry="27" fill="#deef77" stroke="#239875" strokeWidth="4" />
      <path d="M22 39L39 30 55 39 55 60 39 70 21 60Z" fill="#86cd54" />
      <path d="M30 44L39 39 48 44 48 56 39 61 30 56Z" fill="#40af6f" />
      <ellipse cx="75" cy="50" rx="22" ry="21" fill="#69d67a" />
      <ellipse cx="70" cy="35" rx="8" ry="3" fill="#bcf899" transform="rotate(-14 70 35)" />
      <Smile x={75} y={50} scale={0.85} />
    </>
  ),
  crab: (
    <>
      <path
        d="M34 61Q10 51 9 68M34 70Q14 71 19 83M66 61Q90 51 91 68M66 70Q86 71 81 83M31 53L16 38M69 53L84 38"
        fill="none"
        stroke="#db415b"
        strokeWidth="7"
      />
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(50 0) scale(${side} 1)`}>
          <path d="M27 45Q10 36 23 19L31 31 37 15Q57 36 38 45Z" fill="#ff625b" />
          <circle cx="13" cy="36" r="10" fill="#ff8a68" />
          <circle cx="13" cy="36" r="6.5" fill="#243359" />
          <circle cx="11" cy="34" r="2" fill="#fff" />
        </g>
      ))}
      <rect x="18" y="41" width="64" height="38" rx="19" fill="#e94e60" />
      <rect x="18" y="41" width="64" height="31" rx="16" fill="#ff795d" />
      <path d="M42 55Q50 66 58 55" stroke="#243359" strokeWidth="3" fill="none" />
      <path d="M30 53H35M65 53H70" stroke="#ffb28f" strokeWidth="5" />
    </>
  ),
  jelly: (
    <>
      <path
        d="M25 51C8 74 40 74 24 87M43 57C25 70 55 79 41 92M58 56C47 77 72 76 60 91M77 56Q64 73 79 80"
        fill="none"
        stroke="#996ee0"
        strokeWidth="8"
      />
      <path d="M12 52C13-5 88-5 88 52Q86 71 69 61Q50 74 31 61Q11 72 12 52" fill="#b68bfc" />
      <path d="M14 42C28-6 79 6 86 43Q57 30 14 42" fill="#cfadff" />
      <path d="M29 27L37 22M45 20H46" stroke="white" strokeWidth="6" />
      <Smile y={44} scale={1.2} />
    </>
  ),
  shell: (
    <>
      <path d="M31 71Q14 97 50 87Q86 98 68 70" fill="#d55c87" />
      <path d="M38 81Q-14 46 12 33Q12 14 33 19Q50 1 67 19Q87 13 88 33Q115 46 62 81Z" fill="#ff8fb7" />
      <path d="M13 35L38 70M87 35L62 70M34 20L44 68M66 20L56 68" stroke="#ffd3d2" strokeWidth="5" />
      <circle cx="50" cy="62" r="25" fill="#fff8d8" stroke="#ed6297" strokeWidth="3" />
      <Smile x={50} y={60} />
    </>
  ),
  circle: (
    <>
      <circle cx="50" cy="53" r="40" fill="#1e909a" />
      <circle cx="50" cy="47" r="40" fill="#48d7c4" />
      <path d="M24 33Q29 23 41 20" fill="none" stroke="#acf9e5" strokeWidth="7" />
    </>
  ),
  square: (
    <>
      <rect x="12" y="15" width="76" height="76" rx="15" fill="#5555b5" />
      <rect x="12" y="9" width="76" height="76" rx="15" fill="#8281ef" />
      <path d="M23 32V26Q23 19 31 19H38" stroke="#c6c5ff" fill="none" strokeWidth="7" />
    </>
  ),
  triangle: (
    <>
      <path d="M43 17Q50 5 57 17L94 78Q100 91 87 91H13Q0 91 6 78Z" fill="#e98c28" />
      <path d="M43 10Q50-2 57 10L94 71Q100 84 87 84H13Q0 84 6 71Z" fill="#ffca43" />
      <path d="M34 46L49 21" stroke="#fff4ad" strokeWidth="7" />
    </>
  ),
  heart: (
    <>
      <path d="M50 93Q-7 54 7 30Q22 5 50 30Q78 5 93 30Q108 54 50 93" fill="#cd4261" />
      <path d="M50 86Q-7 47 7 23Q22-2 50 23Q78-2 93 23Q108 47 50 86" fill="#ff7184" />
      <path d="M17 34Q20 19 32 23" stroke="#ffbdc7" fill="none" strokeWidth="7" />
    </>
  ),
  star: (
    <>
      <path
        d="M42 12Q50-1 58 12L68 30 88 34Q100 36 91 47L77 62 79 82Q81 95 69 90L50 81 31 90Q19 95 21 82L23 62 9 47Q0 36 12 34L32 30Z"
        fill="#ffcd3c"
        stroke="#f59b27"
        strokeWidth="5"
      />
      <path d="M36 40L42 34 48 20M19 44L26 42" stroke="#fff9bd" strokeWidth="6" />
      <Smile x={50} y={53} />
    </>
  ),
};

export function Art({ name }: { name: Creature | Shape | "star" }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {pictures[name]}
    </svg>
  );
}

export function Sea() {
  return (
    <svg className="kp-sea" viewBox="0 0 1400 300" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 42Q165-9 350 42T700 42T1050 42T1400 42V300H0" fill="#6ddacf" />
      <path d="M0 90Q165 35 350 90T700 90T1050 90T1400 90V300H0" fill="#46bfc0" />
      <path d="M0 178Q205 117 350 153T700 153T1050 153T1400 153V300H0" fill="#369fb3" />
      <path d="M0 210Q160 195 270 285T700 278Q1190 195 1400 242V300H0" fill="#fddc96" />
      {[0, 1].map((side) => (
        <g key={side} transform={side ? "translate(1400 23) scale(-1 .86)" : undefined}>
          <g fill="#eaffff55" stroke="#f4fffab0" strokeWidth="3">
            <circle cx="157" cy="51" r="13" />
            <circle cx="203" cy="127" r="18" />
            <circle cx="165" cy="111" r="6" />
          </g>
          <path d="M56 273Q124 34 174 113Q181 135 137 161Q99 175 56 273" fill="#157c80" />
          <path d="M48 274Q-72 74 9 23Q44 8 46 107Q30 199 48 274" fill="#1e9189" />
          <path d="M53 264Q35 36 83 90Q110 115 79 175Q64 215 53 264" fill="#70d49f" />
          <path
            d="M117 281V202Q117 163 142 154M117 236Q161 239 168 193M119 223Q91 209 95 182"
            fill="none"
            stroke="#ff8f7a"
            strokeWidth="19"
            strokeLinecap="round"
          />
          <ellipse cx="70" cy="282" rx="118" ry="25" fill="#f3bf80" />
        </g>
      ))}
    </svg>
  );
}

export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="3"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path transform={back ? "rotate(180 12 12)" : undefined} d="M4 12H20M13 5L20 12 13 19" />
    </svg>
  );
}
