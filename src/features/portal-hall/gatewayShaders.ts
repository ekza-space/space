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
  Piano: /* glsl */ `
    float h=.21+.43*abs(sin(t*1.6+floor(p.x*11.)*4.6));
    float amp=step(abs(p.y),h)*(1.-smoothstep(.26,.46,abs(fract(p.x*11.)-.5)));
    vec3 col=vec3(.14,.059,.11)+vec3(.99,.52,.11)*(.34*amp+.8*glow(1.-r,8.)+.7*stars(13.*p));
    col+=vec3(1.,.91,.54)*glow(.92-r,135.);
    paint(col,1.);
  `,
  // An astrolabe around the spiral. The inner star stays visible even
  // with the animation clock frozen by reduced-motion preferences.
  Origin: /* glsl */ `
    float angle = a + 3.28*log(r+.13) - .34*t;
    float fold = sin(3.*angle + 1.4*sin(2.*r+.7*t) + .22*sin(8.*a+9.*r));
    float path = glow(fold, 4.) + .42*glow(fold-.3, 11.);
    float dust = stars(turn(-.09*t)*p*10.) + .74*stars(turn(.06*t)*p*18.);
    vec3 cyan = vec3(.12,.95,1.), lilac = vec3(.72,.2,1.);
    vec3 nebula = mix(lilac,cyan,.5+.5*cos(angle*2.-.42*t));
    vec3 col = vec3(.028,.016,.143)+nebula*(.19+.23*fold+.42*path);
    col += vec3(.32,.08,.56)*glow(fold+.8,2.);
    col += dust*vec3(.86,.95,1.);
    vec2 q=abs(turn(.18*t)*p);
    float star=glow(q.x*q.y,184.)*glow(r,3.);
    vec3 gold=vec3(1.,.79,.4);
    col += vec3(.8,.98,1.)*(star*2.9+glow(r,5.)*1.6);
    float dial = a+.09*t;
    float ticks = smoothstep(.83,.94,cos(dial*48.))*smoothstep(.824,.84,r)*(1.-smoothstep(.873,.88,r));
    col += gold*(ticks*.84+glow(r-.885,205.)+.6*glow(r-.811,268.));
    float bead=length(vec2(r-.846,sin(6.*dial)*.13));
    col += gold*(1.9*glow(bead,58.)+.56*glow(bead,24.));
    col+=mix(cyan,lilac,.5+.5*sin(a*3.+t))*(glow(edge-.977,32.)+glow(edge-1.,9.));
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
  // An annular eclipse, solar flares and blowing embers over the dunes.
  Dunes: /* glsl */ `
    vec2 s = p - vec2(0.,.26);
    float d = length(s);
    float az = atan(s.y,s.x+.00001);
    float flare = .5+.5*cos(15.*az + 1.7*sin(9.*az-t) - .7*t);
    float corona = glow(d-.255,19.-9.*flare) + .7*glow(d-.26,65.);
    float dust = stars(12.*p + vec2(-1.2*t,.25*sin(p.x*8.+t)));
    float heat = .5+.5*sin(8.*a+.89*t + 3.*cos(5.*a-9.*r-t));
    float glowEdge = smoothstep(.64,.99,r)*(.7+.5*heat);
    vec3 col = vec3(1.,.29,.07) + vec3(.4,.4,.16)*heat;
    col += vec3(1.,.73,.55)*corona + dust + .5*glow(r-.96,55.);
    col = mix(vec3(.21,.041,.14),col,smoothstep(.227,.25,d));
    paint(col, .75*glowEdge + dust + .94*(1.-smoothstep(.24,.27,d))+.74*corona);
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
  // Repeated reflections of a cut gemstone around a slowly turning rosette.
  Amethyst: /* glsl */ `
    float theta = a + .18*t;
    float petal = abs(fract(theta*8./TAU)-.5)*2.;
    vec2 q = r*vec2(cos(.3927*petal),sin(.3927*petal));
    float facet = abs(q.x+.44*q.y - .55-.14*cos(t*.5));
    float v = abs(facet - .88*q.y);
    float seam = glow(v-.07,69.) + glow(facet,110.);
    float glint = .5+.5*cos(17.*q.y + 7.*facet - t);
    vec3 col = mix(vec3(.12,.01,.39),vec3(.98,.22,.81),glint);
    col += vec3(.44,.18,.79)*step(.07,v) + vec3(1.,.7,.91)*seam;
    col += vec3(.5,.9,1.)*glow(r-.945,40.) + .85*stars(turn(-.1*t)*p*11.);
    paint(col + glow(r,5.), .96);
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
  Horizon: /* glsl */ `
    float y = p.y+.11;
    float disk = length(vec2(p.x,y-.33));
    float sunset = (1.-smoothstep(.485,.5,disk))*smoothstep(.0,.03,y);
    float bands = smoothstep(-.3,.03,sin(76.*y)+y*2.);
    vec3 col = mix(vec3(.92,.075,.49),vec3(1.,.87,.25),smoothstep(0.,.74,y));
    col = mix(vec3(.31,.034,.43),col,bands);
    float grid = 0.;
    if(y<0.) {
      float depth = 1./(.13-y);
      vec2 lines = abs(fract(vec2(2.*p.x*depth,depth+.72*t))-.5);
      grid = glow(min(lines.x,lines.y),29.)*smoothstep(.01,.28,-y);
      col = vec3(.12,.017,.34)+vec3(.98,.25,.73)*grid;
    }
    float neon = glow(y,53.) + glow(r-.953,41.);
    col += vec3(1.,.43,.24)*neon;
    paint(col, .26+.69*sunset + .6*step(y,0.)+.38*grid+neon);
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
  Lagoon: /* glsl */ `
    float polar = a-.13*t;
    float fold = abs(fract(polar*6./TAU)-.5)*TAU/6.;
    vec2 q = r*vec2(cos(fold),sin(fold));
    float split = abs(fract((q.x-1.25*q.y)*5.+.12*sin(.74*t))-.5);
    float crystal = max(glow(q.y,64.),glow(split,27.)*smoothstep(.34,.65,r));
    float shine = .5+.5*cos(24.*r + 2.*t + 2.*sin(a*6.));
    vec3 col = mix(vec3(.035,.18,.72),vec3(.16,.96,1.),shine);
    col += vec3(.7,.91,1.)*(crystal + glow(r-.94,46.));
    float snow = stars(12.*p+vec2(.35*sin(t+p.y*7.),.67*t));
    paint(col+snow,.57*smoothstep(.4,1.,r)+.78*crystal+snow+.17);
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
      float edge = ${gate === "Origin" ? "length(vec2(p.x,p.y-.5*min(0.,p.y+.54)))" : "r"};
      if (edge > 1.) discard;
      float a = atan(p.y,p.x+.000001);
      ${effects[gate]}
    }
  `;
}

export const spillFragment = palette + output + /* glsl */ `
  varying vec2 aperture;
  void main() {
    vec2 p = aperture;
    float mask = max(0.,1.-dot(p,p));
    vec3 col = spectrum(p.x*3.4-.52*t+sin(10.*p.y-t)*.18);
    paint(col + vec3(.21,.38,.4), .48*mask*mask);
  }
`;
