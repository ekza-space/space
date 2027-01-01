import type { Gate } from "./navigation";

// Each surface compiles only its own effect. No fullscreen filter chain,
// external textures or per-pixel loop over the other portals.
export const surfaceVertex = /* glsl */ `
  varying vec2 aperture;
  #ifdef MIRROR
    uniform mat4 textureMatrix;
    varying vec4 projected;
  #endif
  void main() {
    aperture = position.xy;
    #ifdef MIRROR
      projected = textureMatrix * vec4(position, 1.);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const palette = /* glsl */ `
  uniform float t;
  uniform float daylight;
  const float TAU = 6.2831853;
  vec3 spectrum(float phase) {
    vec3 wave = .5 + .5*cos(phase + vec3(0.,-2.0944,2.0944));
    return .075 + .98 * wave * (.5 + .5*wave);
  }
  float glow(float d, float scale) {
    float v = d*scale;
    return 1. / (1. + v*v);
  }
  mat2 turn(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c,s,-s,c);
  }
  float seed(vec2 cell) {
    vec3 v = fract(cell.xyx * vec3(.1031,.1030,.0973));
    v += dot(v, v.yzx + 33.33);
    return fract((v.x + v.y) * v.z);
  }
  // A staggered star field with a small diffraction cross on brighter stars.
  float stars(vec2 p) {
    vec2 cell = floor(p);
    float id = seed(cell);
    vec2 q = fract(p)-.2-.6*vec2(id,seed(cell+17.));
    float phase = .5 + .5*sin(id*61.+t*(.8+id));
    float d = length(q);
    float crossLight = glow(q.x*q.y,520.) * glow(d,8.);
    return smoothstep(.52,.91,id)*(.17+.83*phase) *
      (1.9*glow(d,32.) + crossLight) * (1.-smoothstep(.14,.21,d));
  }
`;

// Colours are authored in display space. Convert before Three's output
// transform so the same material also works in the linear mirror target.
const output = /* glsl */ `
  void paint(vec3 col, float opacity) {
    // Roll highlights off before the unlit portals reach display white.
    float peak = max(0.,max(col.r,max(col.g,col.b)));
    vec3 dim = col * (.92 / sqrt(1.18 + peak*peak));
    col = mix(dim,col,daylight*daylight*daylight);
    gl_FragColor = vec4(pow(max(col,vec3(0.)),vec3(2.2)),clamp(opacity,0.,1.));
    #include <colorspace_fragment>
  }
`;

const effects: Record<Gate, string> = {
  Agora: /* glsl */ `
    float ray=cos(24.*atan(p.y,p.x)-t*.35);
    vec3 col=vec3(.07,.08,.23)+vec3(1.,.51,.1)*(.18+.82*glow(r-.84,35.)+.44*glow(r-.68+.07*ray,23.));
    col+=vec3(1.,.88,.5)*(glow(r-.31,21.)+glow(r-.96,54.)+(1.-smoothstep(.12,.26,r)));
    paint(col,1.);
  `,
  // A bobbing star in a rainbow tunnel. Fold the angle into five sectors
  // so its outline, eyes and smile fit in one pass on mobile.
  Kids: /* glsl */ `
    float band = .5+.5*cos(31.*r-2.*t);
    vec3 rainbow = spectrum(8.*r-t*.43+.55*sin(a*3.+t));
    vec3 col = mix(vec3(.11,.23,.6), rainbow, smoothstep(.36,.91,r)*(.78+.18*band));
    col += vec3(.56,.86,1.)*(glow(r-.973,47.)+stars(p*6.+vec2(0.,-.25*t)));
    vec2 q = turn(.11*sin(t*1.6))*(p-vec2(0.,.052*sin(2.*t)));
    float angle = abs(mod(atan(q.x,q.y+.00001)+TAU*.1, TAU*.2)-TAU*.1);
    float edge = length(q)*cos(angle-1.09)-.264;
    vec3 star = mix(vec3(1.,.51,.055),vec3(1.,.98,.49),smoothstep(-.4,.4,q.y));
    star += .46*glow(edge+.019,73.);
    vec2 eye = vec2(abs(q.x)-.123, q.y-.031);
    float eyes = length(eye*vec2(1.,.69))-.033;
    float smile = max(abs(length(q-vec2(0.,-.013))-.092)-.013,q.y+.063);
    star = mix(vec3(.15,.09,.32),star,smoothstep(-.005,.005,min(eyes,smile)));
    col = mix(col,star,1.-smoothstep(-.006,.006,edge));
    paint(col,1.);
  `,
  Math: /* glsl */ `
    vec2 grid = abs(fract(4.*p+.5)-.5);
    float line = glow(min(grid.x,grid.y),50.);
    float graph = glow(p.y-(1.4*p.x*p.x-.43),39.);
    float x=.55*sin(t*.78);
    float tangent = glow(p.y-(2.8*x*p.x-1.4*x*x-.43),58.);
    vec3 col = vec3(.015,.125,.17)+vec3(.11,.87,.7)*(.21*line+graph+.78*glow(1.-r,12.));
    col+=vec3(1.,.72,.24)*(tangent+1.5*glow(length(p-vec2(x,1.4*x*x-.43)),33.));
    col+=vec3(.23,.94,.83)*glow(r-.87,145.);
    paint(col,1.);
  `,
  Chess: /* glsl */ `
    vec2 xy=vec2(p.x,p.y-.17)/(1.39-.5*p.y);
    vec2 tiles=floor(xy*6.+vec2(0.,-.23*t));
    float plaid=mod(tiles.x+tiles.y,2.);
    vec3 col=mix(vec3(.11,.045,.23),vec3(.58,.36,.91),plaid);
    col*=.4+.55*r;
    col+=vec3(.81,.52,1.)*(glow(1.-r,11.)+glow(.92-r,121.)+.38*stars(11.*p));
    paint(col,1.);
  `,
  // Two waves meet on the centre lane and both side lanes.
  Omoba: /* glsl */ `
    vec2 arena = turn(-TAU/8.)*p;
    vec2 q = abs(arena);
    vec3 team = mix(vec3(.13,.82,1.),vec3(1.,.24,.39),smoothstep(-.16,.16,arena.x));
    float lanes = min(abs(q.x+q.y-.64),q.y+max(q.x-.64,0.));
    float wave = glow(fract(3.*(.64-q.x)-.65*t)-.5,10.);
    float base = length(q-vec2(.64,0.));
    vec3 col = vec3(.035,.045,.15)+team*(.16+.2*stars(12.*p)+.75*glow(r-.93,28.));
    col += team*(.5*glow(lanes,15.)+.62*glow(lanes,98.)+glow(base-.116,54.));
    col += vec3(1.,.91,.73)*(glow(base,17.)+wave*glow(lanes,46.)+.66*glow(r-.985,117.));
    paint(col,1.);
  `,
  Piano: /* glsl */ `
    float h=.21+.43*abs(sin(t*1.6+floor(p.x*11.)*4.6));
    float amp=step(abs(p.y),h)*(1.-smoothstep(.26,.46,abs(fract(p.x*11.)-.5)));
    vec3 col=vec3(.14,.059,.11)+vec3(.99,.52,.11)*(.34*amp+.8*glow(1.-r,8.)+.7*stars(13.*p));
    col+=vec3(1.,.91,.54)*glow(.92-r,135.);
    paint(col,1.);
  `,
  Isles: /* glsl */ `
    vec2 uv=floor((p+vec2(.09*t,0.))*14.)/14.;
    float hill = .27*sin(5.*uv.x)+.1*cos(9.*uv.x)-.27;
    vec3 col=mix(vec3(.29,.92,.72),vec3(.06,.29,.86),smoothstep(-.7,1.,uv.y));
    if(uv.y<hill)col=vec3(.12,.57,.45)+vec3(.26,.26,.02)*step(hill-.085,uv.y);
    if(uv.y<-.42)col=vec3(.03,.38,.55)+.15*step(.4,sin(uv.y*132.+t));
    col+=vec3(.56,1.,.76)*(stars(8.*p)+glow(r-.953,26.));
    paint(col,1.);
  `,
  // Animated shafts of sunlight and drifting fireflies leave the trees visible.
  Forest: /* glsl */ `
    float u = p.x - p.y*.38;
    float shaft = .5+.5*cos(16.*u+sin(7.*u+.6*t)+.4*sin(t));
    float sun = pow(shaft,4.)*(.6+.4*cos(31.*u-t*.2))*(.62+.37*p.y);
    float pollen = stars(p*7.+vec2(.4*sin(3.*p.y+.6*t),-.55*t)) +
      .65*stars(p*14.-vec2(.22*t,t));
    float veil = smoothstep(.46,.97,r);
    float leaf = .5+.5*cos(9.*a+1.4*t+7.*r);
    float arc = glow(r-.88-.06*sin(5.*a-t),60.);
    vec3 col = mix(vec3(.015,.31,.24),vec3(.31,1.,.42),leaf);
    col += vec3(1.,.89,.32)*(sun*2. + 1.7*pollen+arc);
    col += vec3(.68,1.,.38)*glow(r-.975,44.);
    paint(col, .72*veil + .74*sun + pollen + .6*arc);
  `,
  // These two tunnels are walk-throughs. Keep their centres clear.
  Stellar: /* glsl */ `
    vec2 q = turn(-.36)*p;
    float orbit = length(q*vec2(1.,3.4));
    float core = glow(r-.49,55.);
    float flow = .55+.45*sin(5.*a+20.*r+1.8*t+sin(8.*a-t));
    float disk = glow(orbit-.72,11.) + .62*glow(orbit-.86,29.);
    disk *= smoothstep(.44,.54,r);
    float nebula = smoothstep(.41,.77,r);
    vec3 col = mix(vec3(.15,.025,.42),vec3(.62,.26,1.),flow);
    col += vec3(1.,.68,.37)*disk + core + stars(turn(.09*t)*p*15.);
    col += vec3(.24,.51,1.)*glow(r-.95,30.);
    paint(col, .71*nebula + disk + .85*core);
  `,
  Relay: /* glsl */ `
    float sector = floor((a/TAU+.5)*48.);
    float id = seed(vec2(sector,4.));
    float ray = fract(r*3.-t*(.52+id)+id*5.);
    float gap = abs(fract(a*48./TAU)-.5);
    float signal = (1.-smoothstep(.27,.47,gap))*smoothstep(.2,.96,ray);
    float packet = smoothstep(.8,.93,ray)*signal;
    float pulse = glow(r-.55-.062*sin(t+6.*a),65.);
    vec3 col = mix(vec3(.01,.075,.32),vec3(.02,.92,1.),signal+.25*id);
    col += packet + vec3(.15,.96,1.)*(pulse+glow(r-.965,44.));
    paint(col, .75*smoothstep(.49,.88,r)+smoothstep(.43,.62,r)*signal+.82*pulse);
  `,
  Reef: /* glsl */ `
    vec2 ripple = vec2(sin(22.*p.y + 2.*t + 2.*sin(8.*p.x-t)),cos(16.*p.y-1.7*t+5.*p.x));
    float swell = cos(26.*r-3.1*t+1.3*ripple.y);
    vec2 shift = (.009*ripple + .012*p*swell)*(.14+.86*smoothstep(.23,.85,r));
    vec2 uv = projected.xy/max(.001,projected.w) + shift;
    vec4 sampleColor = texture2D(tDiffuse,clamp(uv,.001,.999));
    vec3 sky = mix(vec3(.04,.22,.48),vec3(.64,.98,1.),.52+.44*p.y+.12*ripple.x);
    vec3 reflected = sqrt(max(vec3(0.),sampleColor.rgb/(.6+sampleColor.rgb)));
    vec3 col = mix(sky,reflected,sampleColor.a*reflectedMix);
    col = col*vec3(.84,.98,1.1) + vec3(.005,.035,.06);
    col += .41*spectrum(9.*r+2.*ripple.x+t)*smoothstep(.49,.99,r);
    col += vec3(.43,.82,1.)*(.36*glow(swell-.9,10.)*smoothstep(.25,.9,r)+glow(r-.95,38.));
    paint(col, .98);
  `,
  // Sunset through a moving rangefinder. A sweep catches the quay lights.
  Nightshift: /* glsl */ `
    vec3 amber = vec3(1.,.55,.11);
    vec3 sky = mix(vec3(1.,.4,.12),vec3(.09,.08,.19),smoothstep(-.24,.85,p.y));
    float sun = length(p-vec2(.14,.12));
    sky += vec3(1.,.78,.43)*((1.-smoothstep(.244,.25,sun)) + .7*glow(sun,3.));
    float h = -.24+.2*seed(vec2(floor(p.x*10.),1.));
    vec3 col = mix(vec3(.09,.07,.1),sky,smoothstep(h,h+.006,p.y));
    if(p.y < -.25) {
      float ripple = .04*sin(105.*p.y+5.*t)+.09*sin(63.*p.y-3.*t);
      col += amber*glow(p.x-.14+ripple,8.)*(.68+.32*sin(120.*p.y+3.*t));
    }
    float sweep = .62*sin(.9*t);
    float axis = min(abs(p.x),abs(p.y));
    float scope = glow(r-.55,185.) + glow(axis,150.)*smoothstep(.12,.18,r);
    float ticks = smoothstep(.72,.75,r)*step(.87,cos(a*48.));
    col = mix(col,vec3(.07,.08,.1),smoothstep(.76,.85,r));
    col += amber*(.85*scope + .8*ticks + .6*glow(p.y-sweep,42.) + glow(r-.96,70.));
    col += vec3(1.,.98,.72)*(glow(r,69.)+.8*glow(r-.98,115.));
    paint(col,1.);
  `,
};

export function surfaceFragment(gate: Gate) {
  return palette + output + /* glsl */ `
    varying vec2 aperture;
    #ifdef MIRROR
      uniform sampler2D tDiffuse;
      uniform float reflectedMix;
      varying vec4 projected;
    #endif
    void main() {
      vec2 p = aperture;
      float r = length(p);
      if (r > 1.) discard;
      float a = atan(p.y,p.x+.000001);
      ${effects[gate]}
    }
  `;
}
