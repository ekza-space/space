// The same Orbit Kitten portrait as the avatar picker. No 3D runtime here.
export function Orbit() {
  return (
    <svg viewBox="0 0 470 320" className="orbit" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="aura">
          <stop stopColor="#4dd8a6" stopOpacity=".4" />
          <stop offset="1" stopColor="#389573" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ceramic" x2="0.4" y2="1">
          <stop stopColor="#434e4b" />
          <stop offset="1" stopColor="#131918" />
        </linearGradient>
        <linearGradient id="metal">
          <stop stopColor="#62817a" />
          <stop offset=".47" stopColor="#354340" />
          <stop offset=".5" stopColor="#101719" />
          <stop offset="1" stopColor="#273533" />
        </linearGradient>
        <linearGradient id="light">
          <stop stopColor="#60f8c8" stopOpacity="0" />
          <stop offset=".48" stopColor="#95ffe1" />
          <stop offset="1" stopColor="#6bffc7" stopOpacity=".2" />
        </linearGradient>
        <g id="layer" strokeLinejoin="round">
          <path d="M66 181v10l169 75 169-75v-10" fill="url(#metal)" stroke="#648178" />
          <path d="M66 181l169-75 169 75-169 75z" fill="url(#ceramic)" stroke="#809c94" />
        </g>
      </defs>
      <ellipse cx="235" cy="169" rx="231" ry="155" fill="url(#aura)" />
      <g stroke="url(#light)" strokeWidth="1">
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M0 ${201 + i * 20}h${53 + i * 12}l145 65h${262 - i * 12}`} opacity=".25" />
        ))}
        <path d="M0 124h92l77 36m149 2 80-37h70M29 163h61l47 20m206-16 46-21h80" />
      </g>
      <g fill="#86fed5">
        <circle cx="92" cy="124" r="3" />
        <circle cx="398" cy="125" r="2.5" />
        <circle cx="90" cy="163" r="2" />
        <circle cx="389" cy="146" r="2" />
      </g>
      <use href="#layer" y="23" />
      <use href="#layer" y="11" />
      <path d="M66 194l169 75 169-75" stroke="#90ffda" strokeWidth="3" />
      <use href="#layer" />
      <g stroke="#a1bbac" strokeWidth="2">
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${96 + i * 12} ${186 + i * 5.34}l16-7m${261 - i * 24} 7-16-7`} />
        ))}
      </g>
      <path d="M124 181l111-49 111 49-111 49z" fill="#121918" stroke="#6ca291" />
      <ellipse cx="235" cy="180" rx="140" ry="82" fill="url(#aura)" />
      <ellipse cx="235" cy="181" rx="75" ry="30" fill="#65ffbe" opacity=".22" />
      <ellipse cx="235" cy="181" rx="71" ry="27" stroke="#96ffde" strokeWidth="1.5" />
      <g transform="rotate(-18 235 116)">
        <ellipse cx="235" cy="116" rx="146" ry="50" stroke="#90ffdd" strokeOpacity=".38" strokeDasharray="3 4" />
        <circle cx="364" cy="93" r="4" fill="#c8b5fe" />
      </g>
      <image
        x="129"
        y="-6"
        width="212"
        height="202"
        href="/avatars/defaults/thumbs/orbit-kitten.webp"
        className="kitten"
      />
      <g transform="rotate(-18 235 116)">
        <path d="M89 116a146 50 0 0 0 292 0" stroke="url(#light)" strokeWidth="1.6" />
        <circle cx="137" cy="153" r="5" fill="#d5fff0" />
        <circle cx="137" cy="153" r="12" fill="#88ffd3" opacity=".18" />
      </g>
      <g fill="#cefcf2">
        <path d="M112 52l2 9 9 2-9 2-2 9-2-9-9-2 9-2z" />
        <path d="M330 33l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
      </g>
    </svg>
  );
}
