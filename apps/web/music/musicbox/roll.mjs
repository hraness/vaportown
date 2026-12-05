import {environmentHeight} from './environment-lane.mjs';
import {editsFor} from './score-edits.mjs';
import {editLifetime, glyphLift, recentRollEdits, trackInk} from './roll-edits.mjs';
import {effectReader, parameters, lanes, tomNames} from './effect-moves.mjs';
import {rackBounds, rackName} from './effect-rack.mjs';
import {vowels} from './choir.mjs';
import * as T from '../three.mjs';
import {batch, quad, strip} from './field-batch.mjs';
import {headsUp} from './field-hud.mjs';
import {
  bendAt,
  bowEnvelope,
  chokeGroup,
  chokeTime,
  drumRow,
  groupColors,
  groupOf,
  releaseFor,
  roomSeconds
} from './production.mjs';
import {timbres} from './forms.mjs';
import {heldLevel, pedalName} from './pedaling.mjs';

const low = 24, activityWidth = 128;
const black = p => [1, 3, 6, 8, 10].includes(p % 12);

function keyboardGeometry(edition) {
  const high = edition >= 11 ? 108 : 87;
  const centers = new Map();
  let whites = 0;
  for (let p = low; p <= high; p++) {
    if (black(p)) centers.set(p, whites - 0.5);
    else centers.set(p, whites++);
  }
  const laneWidth = 1.64 / whites;
  const pianoX = p => -0.99 + (centers.get(p) + 0.5) * laneWidth;
  const pitchCenter = p => {
    const lo = Math.max(low, Math.min(high, Math.floor(p)));
    const hi = Math.min(high, lo + 1);
    return pianoX(lo) + (pianoX(hi) - pianoX(lo)) * Math.max(0, Math.min(1, p - lo));
  };
  const kitCount = edition >= 18 ? 6 : 5;
  const kitWidth = .295 / kitCount;
  const kitX = row => .7 + (row + .5) * kitWidth;
  return {high, whites, laneWidth, pianoX, pitchCenter, kitKey: high - low + 1, kitCount, kitWidth, kitX};
}

const rgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// Each scored part has its own height even when two plucks use the same timbre.
const partHeight = [1.13, 2.30, 1.54, .46, 1.87, 2.78, .30, .80, 2.54, 3.12, 3.50, 3.90, 4.22, .08, .65];
const partColors = partHeight.map((_, voice) => groupColors.map((_, group) => rgba(trackInk(voice, group))));
const tones = [
  'pluck',
  'mute',
  'chime',
  'snap',
  'edge',
  'bend',
  'slide',
  'legato',
  'flautando',
  'crescendo',
  'ponticello',
  'vowel',
  'prepared',
  'tongue',
  'breath',
  'finger',
  'blocked',
  'rolled',
  'downstroke'
];
const pickups = ['body', 'neck', 'bridge', 'pair', 'piezo', 'close', 'offset'];
const m4 = 'uniform mat4 projectionMatrix,modelViewMatrix;';
const screenVS = `precision highp float;attribute vec3 position;varying vec2 uv;void main(){uv=position.xy;gl_Position=vec4(position.xy*2.-1.,0.,1.);}`;
const skyFS = `precision highp float;varying vec2 uv;
void main(){vec3 c=mix(vec3(.066,.080,.073),vec3(.040,.050,.047),uv.y);
c+=vec3(.068,.070,.043)*exp(-length((uv-vec2(.58,.68))*vec2(1.55,2.8))*2.4);
c+=vec3(.020,.039,.030)*exp(-length((uv-vec2(.20,.34))*vec2(2.,3.))*3.);
float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.31,37.71)))*4517.56);
gl_FragColor=vec4(c+(grain-.5)*.009,1.);}`;
const planeVS = `precision highp float;attribute vec3 position;attribute vec4 a0,a1;uniform float scaleX; ${m4}
varying vec2 uv;varying vec4 ink;
void main(){uv=position.xy;ink=a1;gl_Position=projectionMatrix*modelViewMatrix*vec4(mix(a0.x,a0.y,uv.x)*scaleX,-.065,mix(a0.z,a0.w,uv.y),1.);}`;
const planeFS = `precision highp float;varying vec2 uv;varying vec4 ink;
void main(){gl_FragColor=vec4(ink.rgb,ink.a*mix(1.,.10,uv.y));}`;
const beatsVS = `precision highp float;attribute vec3 position;attribute vec4 a0;uniform float scaleX,clock; ${m4}
varying float strength,phaseMark,edge;uniform float nextPhrase;
void main(){phaseMark=a0.z*step(abs(a0.x-nextPhrase),.001);edge=position.x;
float z=(clock-a0.x)*3.8+position.y*(a0.y>.5?.035+phaseMark*.046:.016);strength=(a0.y>.5?.43:.13)*smoothstep(-44.,-9.,z)*step(z,.10);
gl_Position=projectionMatrix*modelViewMatrix*vec4((position.x*1.995-.994)*scaleX,-.025,z,1.);}`;
const beatsFS = `precision highp float;varying float strength,phaseMark,edge;
void main(){
 float flag=phaseMark*(.40+.60*step(.30,fract(edge*38.)));
 gl_FragColor=vec4(mix(vec3(.65,.67,.59),vec3(.97,.67,.40),flag),strength*(1.+flag*.64));
}`;
const keyVS = `precision highp float;attribute vec3 position;attribute vec4 a0,a1;uniform float scaleX;uniform sampler2D activity;${m4}
varying vec2 uv;varying vec4 kind,light;void main(){uv=position.xy;kind=a1;light=texture2D(activity,vec2((a1.y+.5)/${activityWidth}.,.5));
float x=(a0.x+(uv.x-.5)*a0.y)*scaleX;float z=mix(a0.z,a0.w,uv.y);
gl_Position=projectionMatrix*modelViewMatrix*vec4(x,a1.z-light.a*.036,z,1.);}`;
const keyFS = `precision highp float;varying vec2 uv;varying vec4 kind,light;
void main(){vec3 c=kind.x<.5?mix(vec3(.79,.77,.69),vec3(.93,.90,.81),uv.y):kind.x<1.5?mix(vec3(.22,.23,.21),vec3(.10,.12,.11),uv.y):vec3(.24,.23,.20);
float edge=min(uv.x,1.-uv.x); c*=.74+.26*smoothstep(0.,.055,edge);
c+=.075*(1.-smoothstep(.008,.034,abs(uv.y-.96)));c=mix(c,light.rgb,min(1.,light.a*1.25));
if(kind.x>1.5)c+=vec3(.22,.13,.19)*(1.-smoothstep(.008,.024,abs(uv.y-.15)));
gl_FragColor=vec4(c,1.);}`;
// At the strike line, a fine stem joins each sounding layer to its own key.
// Its width is in screen pixels so the pitch stays readable on a small phone.
const stemVS = `precision highp float;attribute vec3 position;attribute vec4 a0,a1,a2;
uniform float clock,scaleX,focused,started;uniform vec2 viewport;${m4}
varying vec4 ink;
void main(){
  float age=clock-a0.y;
  vec4 base=projectionMatrix*modelViewMatrix*vec4(a0.x*scaleX,.04,.03,1.);
  vec4 tip=projectionMatrix*modelViewMatrix*vec4(a0.x*scaleX,a0.w+.02,0.,1.);
  vec4 pos=mix(base,tip,position.y);
  pos.x+=(position.x-.5)*2.4*pos.w/viewport.x;
  gl_Position=pos;
  float active=step(0.,age)*(1.-smoothstep(a0.z,a0.z+.10,age))*started;
  if(focused>=0. && abs(focused-a1.x)>.1)active*=.12;
  ink=vec4(a2.rgb,active*(.12+.23*position.y));
}`;
const stemFS = `precision mediump float;varying vec4 ink;
void main(){if(ink.a<.01)discard;gl_FragColor=ink;}`;
const noteVS = `precision highp float;attribute vec3 position;attribute vec4 a0,a1,a2,a3,a4,a5,a6;
uniform float scaleX,clock,focused,keyUnit,selected;${m4}
varying vec2 uv;varying vec4 ink,style,detail;varying float fog,liveNote,changed;
float bend(float u){float v=mix(a3.x,a3.y,clamp(u/max(.001,a4.y),0.,1.));v=mix(v,a3.z,clamp((u-a4.y)/max(.001,a4.z-a4.y),0.,1.));return mix(v,a3.w,clamp((u-a4.z)/max(.001,1.-a4.z),0.,1.));}
void main(){changed=1.-smoothstep(.65,${editLifetime},clock-a6.y);uv=position.xy;style=a1;detail=a5;ink=vec4(a2.rgb,a2.w);
float z=(clock-a0.y-uv.y*a0.z)*3.8;
float g=a1.x,glow=a1.w;
float width=a0.w*(glow>1.5 && glow<2.5?2.8:1.);float arch=.02+.055*sin(uv.y*3.14159);
float delta=bend(min(1.,uv.y*a0.z/max(.001,a6.z)));
float x=(a0.x+(uv.x-.5)*width+(g==4.?0.:delta))*scaleX;
float y=a6.x+arch+((g==2.)?.05*sin(uv.y*3.14159):0.);
if(glow>1.5 && glow<2.5)y-=.055;
if(g==4.)y+=delta*.12;
if(glow>2.5){
  float dome=g==4.? (a5.y==0.?.24:a5.y==4.?.16:.055):g==3.?(a5.y==3.?.23:.08):.045;
  y+=sin(uv.y*3.14159)*dome;
}
if(g==0. && glow<.5)y+=sin(uv.y*9.4248)*.065*(1.-uv.y)*(a1.y==3.?2.:1.);
gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z,1.);
fog=smoothstep(-54.,-12.,z)*(1.-smoothstep(.02,.32,z));
liveNote=1.-smoothstep(.05,1.25,abs(z));
if(focused>=0. && abs(focused-g)>.1)ink.a*=.14;
if(abs(selected-a6.w)<.25)ink.rgb=mix(ink.rgb,vec3(1.,.97,.76),.73);
}`;
const noteFS = `precision highp float;varying vec2 uv;varying vec4 ink,style,detail;varying float fog,liveNote,changed;
void main(){float group=style.x,touch=style.y,mode=style.w;float x=uv.x*2.-1.,side=abs(x),u=uv.y;
if(mode>3.5){
  float wire=exp(-abs(side-.63)*12.)+.37*exp(-abs(x)*12.);
  gl_FragColor=vec4(mix(ink.rgb,vec3(.97,.83,.63),.48),wire*(1.-.62*u)*ink.a*fog);return;
}
if(mode>2.5){
  vec2 p=vec2(x,(u-.50)*2.);float d=length(p),mat=detail.y;
  float edge=d,inkLine=0.;
  if(group==4.){
    if(mat==1.){edge=max(abs(p.x),abs(p.y)*1.9);inkLine=exp(-abs(p.y)*12.);}
    else if(mat==2.){edge=d;inkLine=.6*exp(-abs(d-.77)*15.)+.26*(.5+.5*cos(p.x*26.));}
    else if(mat==3.){edge=max(abs(p.x),abs(p.y)*1.4);inkLine=exp(-abs(abs(p.y)-.32)*13.);}
    else if(mat==4.){edge=d;inkLine=.46*exp(-abs(d-.25)*16.)+.34*(.5+.5*cos(d*24.));}
    else if(mat==5.){edge=d;inkLine=.65*exp(-abs(d-.68)*14.)+.22*exp(-abs(d-.91)*18.);}
    else {inkLine=.68*exp(-abs(d-.76)*12.)+.22*exp(-d*d*6.);}
  }else if(group==3.){
    if(mat<=1. || mat==4. || mat==6.){edge=max(abs(p.x),abs(p.y));inkLine=.48*exp(-abs(abs(p.x)-.55)*10.)+.20*(.5+.5*cos(p.x*(mat<=1.?20.:8.)));}
    else {inkLine=.65*exp(-abs(d-.72)*12.);}
  }else {edge=max(abs(p.y),abs(p.x));if(abs(p.x)<.27 && p.y>.05)discard;inkLine=.6*exp(-abs(abs(p.x)-.62)*9.);}
  if(edge>1.)discard;
  float contact=detail.z>.5?exp(-abs(p.x-.67)*8.):exp(-d*d*5.);
  vec3 c=ink.rgb*(.67+inkLine+.17*contact+.24*max(0.,.58-dot(p,vec2(.32,.55))));
  gl_FragColor=vec4(c,(1.-smoothstep(.86,1.,edge))*fog*ink.a);return;
}
if(mode>1.5){float a=exp(-3.5*x*x)*(1.-u)*(1.-u)*ink.a*fog;gl_FragColor=vec4(ink.rgb,a);return;}
float shape=1.,line=0.;vec3 c=ink.rgb;
if(group<.5){
  shape=(touch==1.? .70:.85)-.25*u;
  line=exp(-abs(x)*7.)*.41;
  if(touch==2.){shape=.90;line=exp(-abs(side-.52)*12.)*.8;}
  if(touch==3.)line+=.4*exp(-abs(side-.7)*10.)*(1.-u);
  if(touch==4.||detail.x==3.)line+=.3*exp(-abs(x-.48)*11.);
  if(touch==1.)line+=.17*step(.52,fract(u*4.));
} else if(group<1.5){
  shape=.94-.17*u;line=.36*exp(-abs(sin(x*5.15))*4.);c=mix(c,vec3(1.),.12);
} else if(group<2.5){
  shape=.95-.30*u;line=.65*exp(-abs(side-.43)*12.);
  if(u>.22 && side<.21*(1.-u))discard;
} else if(group<3.5){
  shape=(1.-.70*u)*(.81+.19*cos(u*9.));line=.45*(1.-smoothstep(.02,.14,abs(u-.17)))+.29*exp(-abs(x)*7.);
  c=mix(c,vec3(.73,1.,.94),.12*detail.y);
 } else if(group>8.5){
  shape=.62-.30*u; line=.54*exp(-abs(x)*5.)+.22*exp(-abs(side-.49)*17.);
 } else if(group>7.5){
  shape=.24+.62*sin(3.14159*pow(u,.68)); line=.56*exp(-abs(side-.32)*14.)+.32*exp(-abs(x)*8.);
 } else if(group>6.5 && detail.z<-.5){
  shape=.83; line=.17+.42*exp(-abs(side-.47)*12.);
 } else if(group>6.5){
  float v=mix(detail.x,detail.y,smoothstep(.18,.80,u));
  shape=.61+.24*sin(u*3.1416); line=.60*exp(-abs(side-(.14+.12*v))*14.)+.32*exp(-abs(x+.15*sin(5.*u+v))*12.);
 } else if(group>5.5){
  shape=(touch==9.?.42+.52*sin(u*2.35):.55+.33*sin(u*3.1416));
  line=.40*exp(-abs(side-.48)*13.)+.20*exp(-abs(x-.09*sin(u*22.))*11.);
  c=mix(c,vec3(1.,.86,.97),.14*sin(u*3.1416));
} else if(group>4.5){
  shape=(touch==1.||detail.y==3.?.65:.90)-(detail.y==1.?.07:.22)*u; line=.58*exp(-abs(x)*6.)+.22*exp(-abs(side-.66)*13.);
  if(detail.y==2.)line+=.3*exp(-u*15.);
  if(touch==1.)line+=.17*step(.55,fract(u*4.));
} else {
  float rim=length(vec2(x,(u-.42)*2.15));shape=.98; if(rim>1.)discard;
  line=.58*exp(-abs(rim-.66)*15.);if(detail.y>=3.)line+=.28*exp(-abs(rim-.37)*18.);
}
if(side>shape)discard;
float edge=1.-smoothstep(shape-.11,shape,side);
float attack=detail.z<-.5?0.:(1.-smoothstep(.025,.15,u))*.38;
if(mode>.5){c=mix(c,vec3(.53,.54,.88),.36);line*=.6;}
if(detail.x==2. && group<.5)c+=vec3(.14,.08,.025)*line;
if(detail.x==4. && group<.5)c=mix(c,vec3(.93,.67,.54),.23);
if(detail.z>.5)line+=.22*exp(-abs(side-.72)*9.);
float processor=floor(detail.w);
line+=fract(detail.w)*.49*(.5+.5*cos(u*44.))*side;
if(processor==1.)line+=.36*(1.-u)*exp(-abs(side-.16-.54*(1.-u))*13.);
if(processor==2.)line+=.26*(.5+.5*cos(u*38.+x*8.));
if(processor==3.)line*=.55+.45*smoothstep(.1,.7,fract(u*5.));
if(touch==12.)line+=.38*exp(-abs(x-.26*sin(u*52.))*12.);
if(processor==4.)c=mix(c,vec3(.63,.61,.51),.22);
if(group>3.5 && group<4.5 && touch==13.)line+=.38*step(.7,fract(u*3.));
if(group>3.5 && group<4.5 && touch==14.)line+=.36*step(.65,fract(x*3.+u*6.));
if(mode<.5)c=mix(c,vec3(1.),.22*changed*(1.-smoothstep(.06,.38,u)));
float a=fog*ink.a*(.68+.30*edge);gl_FragColor=vec4(c*(.70+line+attack+liveNote*.34),a);
}`;
// Small signs sit just above the exact attack. Ribbons retain their part's ink.
const editVS = `precision highp float;attribute vec3 position;attribute vec4 a0,a1,a2;
uniform float clock,scaleX,selected;uniform vec2 viewport;${m4}
varying vec2 pixel;varying float kind,strength,selectedEdit;varying vec3 ink;
void main(){
  kind=a1.y;ink=a2.rgb;selectedEdit=1.-step(.25,abs(selected-a1.z));
  float age=clock-a0.y;
  vec4 head=projectionMatrix*modelViewMatrix*vec4(a0.x*scaleX,a0.w+.055,min(0.,age)*3.8,1.);
  pixel=(position.xy*2.-1.)*7.;
  head.xy+=(pixel+vec2(0.,${glyphLift}.))*2./viewport*head.w;
  gl_Position=head;
  strength=max(selectedEdit,1.-smoothstep(.65,${editLifetime},clock-a1.w))*(1.-smoothstep(.06,.18,age));
}`;
const editFS = `precision highp float;varying vec2 pixel;varying float kind,strength,selectedEdit;varying vec3 ink;
void main(){
  vec2 p=abs(pixel);
  float horizontal=max(p.x-3.2,p.y-.72);
  float glyph=horizontal;
  if(kind<1.5)glyph=max(max(p.x,p.y)-2.55,abs(pixel.x-pixel.y)*.707-.75);
  else if(kind<2.5)glyph=min(horizontal,max(p.x-.72,p.y-3.2));
  else if(kind>3.5)glyph=abs(length(pixel)-2.15)-.70;
  float line=1.-smoothstep(-.3,.60,glyph);
  float disc=1.-smoothstep(4.45,5.45,length(pixel));
  float stem=(1.-smoothstep(.4,1.15,p.x))*step(pixel.y,-4.);
  vec3 sign=mix(ink,vec3(1.),selectedEdit*.33);
  float body=max(disc,stem);
  if(body*strength<.012)discard;
  gl_FragColor=vec4(mix(vec3(.055,.073,.067),sign,max(line,stem)),body*strength);
}`;
function points(n) {
  const p = n.bend ?? [
      [0, 0],
      [1, 0]
    ],
    v = p.slice();
  while (v.length < 4) v.push([1, v.at(-1)[1]]);
  return [v.map((x) => x[1]), v.map((x) => x[0])];
}
function typeOf(n, kitCount) {
  const g = groupOf(n);
  return g === 4
    ? (kitCount === 6 && tomNames[n.pitch] ? 5 : drumRow(n.pitch))
    : g === 3
      ? ['wood', 'bamboo', 'glass', 'ceramic', 'steel', 'bronze', 'aluminium', 'slit', 'crotales'].indexOf(
          timbres[n.tone].family
        )
      : 0;
}
function windowData(records, {laneWidth, pianoX, pitchCenter, kitKey, kitX, kitCount, kitWidth}) {
  const notes = [],
    stems = [],
    beats = [],
    keys = [];
  // A closed hi-hat or a repicked course stops the previous source and all its
  // sends. Echoes already in the tape and the room continue on their own.
  const nextAttack = new Map(),
    cutoffs = new Map();
  const nextHeld = new Map(), tiedFrom = new Set(), tiedInto = new Set();
  for (let j = records.length - 1; j >= 0; j--) {
    const {bar, start} = records[j];
    for (let i = bar.notes.length - 1; i >= 0; i--) {
      const n = bar.notes[i],
        group = chokeGroup(n);
      const bassChair = bar.edition >= 18 && n.voice === 3;
      const chair = n.droneRole || (bassChair ? 'bass' : undefined);
      if (chair) {
        const when = start + n.at * 60 / bar.qpm;
        const next = nextHeld.get(chair);
        const joins = n.droneRole || (next?.n.bassTie && next.n.tone === n.tone &&
          timbres[n.tone].id === 'contour-bass');
        if (joins && next?.n.pitch === n.pitch && Math.abs(when + n.length * 60 / bar.qpm - next.when) < .001) {
          tiedInto.add(n);
          tiedFrom.add(next.n);
        }
        nextHeld.set(chair, {n, when});
      }
      if (group === null) continue;
      if (nextAttack.has(group)) cutoffs.set(n, nextAttack.get(group) + chokeTime);
      nextAttack.set(group, start + (n.at * 60) / bar.qpm);
    }
  }
  for (const {bar, start, planner, phraseStart, writtenAt} of records) {
    const sec = 60 / bar.qpm, edits = editsFor(bar);
    for (let b = 0; b < bar.meter[0]; b++)
      beats.push([
        start + ((b * 4) / bar.meter[1]) * sec,
        b === 0 ? 1 : 0,
        b === 0 && phraseStart && planner === 'Local model' ? 1 : 0,
        0
      ]);
    for (const n of edits?.removed.length ? [...bar.notes, ...edits.removed] : bar.notes) {
      const g = groupOf(n),
        mat = typeOf(n, kitCount),
        kit = g === 4;
      const center = kit ? kitX(mat) : pianoX(n.pitch);
      if (!Number.isFinite(center)) continue;
      const when = start + n.at * sec,
        length = Math.max(0.018, n.length * sec),
        until = (cutoffs.get(n) ?? Infinity) - when,
        dur = Math.min(length, until),
        ringing = Math.min(length + (n.ringBeats ?? 0) * sec, until),
        width = kit
          ? kitWidth * .76
          : laneWidth * (g === 5 ? 0.94 : g === 6 ? 0.96 : g === 0 ? 0.5 : g === 2 ? 0.67 : 0.78);
      const [cents, phases] = points(n),
        shifts = cents.map((c) => (kit ? c / 100 : pitchCenter(n.pitch + c / 100) - center)),
        color = partColors[n.voice][g],
        touch =
          kit && n.pitch === 39 ? 13 : kit && n.pitch === 70 ? 14 : Math.max(0, tones.indexOf(n.technique));
      const height =
        partHeight[n.voice] + (n.velocity - 55) * 0.002;
      const kind = [
        Math.max(0, pickups.indexOf(n.pickup)),
        mat,
        n.droneRole ? -1 : n.strike === 'edge' ? 1 : 0,
        (n.drive ?? 0) + (n.filterHz ? 1 : n.ringRatio ? 2 : n.tremolo ? 3 : n.baffleHz ? 4 : 0)
      ];
      if (g === 7 && n.vowels) {
        kind[0] = vowels.indexOf(n.vowels[0]);
        kind[1] = vowels.indexOf(n.vowels[1]);
      }
      if (g === 5) kind[1] = ['', 'ring', 'pick', 'damp'].indexOf(timbres[n.tone].variant ?? '');
      let id = keys.length + 1;
      const removed = edits?.removed.includes(n) ?? false;
      const edit = removed ? {kind:'removed', detail:'Removed from the seeded phrase'} : edits?.marks.get(n);
      if (removed) {
        keys.push({id, n, g, color, center, height, time:when, length, duration:Math.min(length,.18), bar, edit, removed, writtenAt});
        continue;
      }
      if (!tiedFrom.has(n)) stems.push([center, when, dur, height, g, 0, 0, 0, ...color, 1]);
      const row = (time, span, alpha, mode, lift, w = width) => [
        center,
        time,
        span,
        w,
        g,
        touch,
        n.velocity,
        mode,
        ...color,
        alpha,
        ...shifts,
        ...phases,
        ...kind,
        height + lift,
        edit ? (writtenAt ?? -1000) : -1000,
        length,
        id
      ];
      notes.push(row(when, dur, 0.84 + n.velocity * 0.001, 0, 0));
      if (ringing > dur + 0.001)
        notes.push(row(when + dur, ringing - dur, n.pedalDepth / 127, 4, -0.015));
      if ((g >= 2 && g <= 4) || touch === 2 || touch === 3)
        notes.push(
          row(when, Math.min(0.25, Math.max(0.09, dur * 0.38)), 0.88, 3, 0.1, width * (g === 3 ? 1.65 : 1.15))
        );
      const release = tiedInto.has(n) ? 0 : Math.max(0, Math.min(releaseFor(n), until - ringing)),
        room = n.room ?? 0.1;
      if (!tiedInto.has(n))
        notes.push(row(when, Math.max(0.16, ringing + release + room * roomSeconds), 0.07 + room * 0.28, 2, -0.06));
      const key = kit ? kitKey + mat : n.pitch - low;
      keys.push({
        id,
        edit,
        writtenAt,
        bowShape: !n.droneRole && g >= 6 && g <= 8 ? bowEnvelope(n, length) : null,
        length,
        time: when,
        duration: ringing,
        release,
        velocity: n.velocity / 100,
        color,
        g,
        key,
        n,
        bar,
        center,
        height
      });
      for (const [delay, level, pan] of n.taps ?? []) {
        id = keys.length + 1;
        notes.push(row(when + delay * sec, ringing, 0.18 + level * 0.8, 1, 0.1 + pan * 0.11, width * 0.52));
        keys.push({
          id,
          length,
          echo: true,
          pan,
          time: when + delay * sec,
          duration: ringing,
          release,
          velocity: (level * n.velocity) / 100,
          color,
          g,
          key,
          n,
          bar,
          center,
          height: height + 0.1 + pan * 0.11
        });
      }
    }
  }
  keys.sort((a, b) => a.time - b.time);
  return {notes, beats, keys, stems};
}
function instrumentCaption(e) {
  const {n, g} = e;
  const name =
    g === 4
      ? {
          36: 'Kick',
          37: 'Rim',
          38: 'Snare',
          42: 'Closed hat',
          46: 'Open hat',
          49: 'Crash',
          51: 'Ride',
          39: 'Handclap',
          70: 'Shaker'
        }[n.pitch] ?? tomNames[n.pitch] ?? 'Percussion'
      : timbres[n.tone].name;
  const techniques = {
    pluck: 'Pluck',
    strum: n.strumDirection ? (n.strumDirection === 'up' ? 'Upstroke' : 'Downstroke') : 'Strum',
    mute: 'Palm mute',
    prepared: 'Bead on string',
    snap: 'Snap',
    chime: 'Harmonic',
    edge: 'Near bridge',
    slide: 'Slide',
    bend: 'Bend',
    portamento: 'Portamento',
    legato: timbres[n.tone].id === 'glide-synth' ? 'Connected synth line' : 'Broad bow',
    flautando: 'Flautando',
    crescendo: 'Swelling bow',
    ponticello: 'Sul ponticello',
    tongue: 'Tongued pipe rim',
    breath: 'Connected breath',
    finger: 'Fingered foundation',
    rolled: 'Rolled chord',
    downstroke: 'Descending roll',
    blocked: 'Block chord',
    lean: 'Leaning tone',
    resolution: 'Resolution',
    vowel: n.vowels?.join(' to '),
    sing: n.syllable && 'Sung ' + n.syllable,
    slice: n.syllable && n.syllable + ' · ' + n.chop + ' chop',
    lead: 'Synth lead', pad: 'Sustained pad', keys: 'Keyboard', texture: 'Evolving texture',
    chords: 'Chord stab', bass: 'Synth bass', drone: 'Sustained drone'
  };
  const pedal = n.droneRole === 'fifth' && e.bar?.notes.find(other => other.droneRole === 'pedal');
  const upper = pedal && (n.pitch - pedal.pitch) % 12 === 7 ? 'Held fifth' : 'Held upper tone';
  const action =
    ({pedal: 'Pedal tone', fifth: upper, colour: 'Colour tone'})[n.droneRole] ??
    techniques[n.technique] ??
    (n.pedal
      ? 'Pedal down'
      : n.strike === 'edge'
        ? 'Edge strike'
        : g === 4
          ? n.pitch === 36
            ? 'Beater'
            : 'Stick'
          : g === 3
            ? 'Mallet'
            : 'Hammer');
  const fx = e.echo
    ? 'Tape return'
    : (n.treatment ?? (n.taps?.length ? 'Echo' : n.room > 0.3 ? 'Plate' : null));
  const pitch =
    ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][n.pitch % 12] +
    (Math.floor(n.pitch / 12) - 1);
  return [
    e.edit ? (e.removed ? 'Removed' : e.edit.kind === 'added' ? 'Added' : e.edit.kind === 'effect' ? 'Effect edit' : e.edit.kind === 'performance' ? 'Edited touch' : 'Edited') : null,
    name,
    n.voice === 6 && timbres[n.tone].id === 'circuit-kit' ? timbres[n.tone].name : null,
    g === 4 ? null : pitch,
    n.kitShell?.startsWith('circuit-')
      ? n.pitch === 36 ? 'Swept sine and membrane' : n.pitch === 38 ? 'Compressed head and wires' : 'Metal oscillators and plate'
      : null,
    e.edit?.detail && !['added','removed'].includes(e.edit.kind) ? e.edit.detail :
      ({'bass anticipation': 'Anticipated bass', bass: n.bassTie ? 'Tied bass' : 'Held synth bass',
        pad: 'Held synth chord', comp: 'Offbeat chord', clock: 'Sequencer pulse',
        hocket: 'Alternating synth answer', 'kit answer': 'Tom fill'})[n.popRole] ?? action,
    n.pedalDepth !== undefined ? pedalName(n.pedalDepth) + ' at key release' : null,
    n.voice === 3 ? n.bassStyle : null,
    n.guitarMode === 'swell' ? 'Volume swell' : n.guitarMode === 'fuzz' ? 'Fuzz and cabinet' : null,
    n.pickup && n.pickup !== 'body' ? n.pickup + ' pickup' : null,
    fx
  ]
    .filter(Boolean)
    .join(' · ');
}
export async function createField(canvas, edition = 1) {
  const keyboard = keyboardGeometry(edition);
  const {high, whites, laneWidth, pianoX, pitchCenter, kitKey, kitCount, kitWidth, kitX} = keyboard;
  const octavePositions = [];
  for (let p = 36; p <= high; p += 12) octavePositions.push(pianoX(p));
  const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: false, powerPreference: 'low-power'});
  renderer.autoClear = false;
  const bg = new T.Scene(),
    world = new T.Scene(),
    hud = new T.Scene(),
    flat = new T.Camera();
  const cam = new T.PerspectiveCamera(46, 1, 0.1, 180);
  const live = new Uint8Array(activityWidth * 4),
    texture = new T.DataTexture(live, activityWidth, 1, T.RGBAFormat);
  texture.magFilter = T.NearestFilter;
  texture.needsUpdate = true;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const U = {
    scaleX: {value: 10},
    clock: {value: 0},
    stillKnobs: {value: Number(reducedMotion.matches)},
    fieldGain: {value: 0}, fieldPan: {value: 0},
    started: {value: 0},
    nextPhrase: {value: -1000},
    focused: {value: -1},
    selected: {value: -1},
    activity: {value: texture},
    keyUnit: {value: laneWidth * 0.6},
    viewport: {value: new T.Vector2()}
  };
  batch(T, bg, quad, 1, screenVS, skyFS, U, 0)([[0, 0, 0, 0]]);
  const floor = batch(T, world, quad, 2, planeVS, planeFS, U, 0);
  const bed = [[-0.997, 1.003, 1, -54, 0.135, 0.16, 0.144, 0.88]];
  for (let i = 0; i <= whites; i++) {
    const x = -0.99 + i * laneWidth;
    bed.push([x, x + 0.0013, 0, -54, 0.6, 0.63, 0.52, i % 7 === 2 ? 0.54 : 0.23]);
  }
  for (let i = 0; i <= 5; i++) {
    const x = 0.7 + i * 0.059;
    bed.push([x, x + 0.0019, 0, -54, 0.65, 0.56, 0.42, 0.38]);
  }
  bed.push([-0.995, 0.999, 0.052, -0.065, 0.83, 0.79, 0.64, 1]);
  floor(bed);
  const ruler = batch(T, world, quad, 1, beatsVS, beatsFS, U, 1);
  const stems = batch(T, world, quad, 3, stemVS, stemFS, U, 1);
  const heads = batch(T, world, quad, 3, editVS, editFS, U, 4);
  heads([]);
  const strokes = batch(T, world, strip(12), 7, noteVS, noteFS, U, 2);
  const keys = batch(T, world, quad, 2, keyVS, keyFS, U, 3, {depth: true, write: true});
  const board = [];
  for (let p = low; p <= high; p++) {
    const dark = black(p);
    board.push([
      pianoX(p),
      laneWidth * (dark ? 0.58 : 0.965),
      dark ? -0.065 : 0.06,
      dark ? 1.46 : 2.57,
      dark ? 1 : 0,
      p - low,
      dark ? 0.19 : 0.02,
      0
    ]);
  }
  for (let i = 0; i < kitCount; i++) board.push([kitX(i), kitWidth - .005, 0.06, 2.57, 2, kitKey + i, 0.025, 0]);
  keys(board);
  function releaseGraphics() {
    for (const scene of [bg, world, hud]) {
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      scene.clear();
    }
    U.atlas?.value.dispose();
    texture.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  const ui = await headsUp(T, hud, U).catch(error => {
    releaseGraphics();
    throw error;
  });
  const readEffects = effectReader();
  let rackGeometry, layoutKey, lastEffects = -1;
  let records,
    events = [],
    editedEvents = [],
    trail = {heads: [], ordered: [], tracks: []},
    nextTrailCheck = 0,
    w,
    h,
    yaw = 0,
    tilt = 0,
    previousState = '',
    targets = [],
    glyphObstacles = [],
    axes = [],
    uploads = 0;
  const viewPoint = new T.Vector3();
  const glyphKinds = {changed: 1, added: 2, removed: 3, performance: 4, effect: 4};
  function headCenter(e) {
    return e.g === 4 ? e.center : pitchCenter(e.n.pitch + bendAt(e.n.bend, 0) / 100);
  }
  function glyphPoint(e) {
    const age = U.clock.value - e.time;
    // Beyond the floor the note itself has disappeared into the distance.
    if (age < -14 || age >= .18) return null;
    const p = viewPoint.set(headCenter(e)*U.scaleX.value, e.height+.055, Math.min(0,age)*3.8).project(cam);
    const x = (p.x+1)*w/2, y = (1-p.y)*h/2-glyphLift;
    if (x <= 6 || x >= w - 6 || y <= 7 || y >= h - 7) return null;
    const covered = glyphObstacles.some(t =>
      x >= t.x - 6 && x <= t.x + t.w + 6 && y >= t.y - 6 && y <= t.y + t.h + 6
    );
    return covered ? null : {x, y};
  }
  let fieldSelected = false;
  function camera() {
    const scoreTop = h < 450 ? Math.min(60, h * .18) : rackGeometry.side ? 0 : 28;
    const scoreHeight = Math.max(45, rackGeometry.scoreH - scoreTop - (rackGeometry.fieldH ? environmentHeight(fieldSelected) : 0));
    const aspect = rackGeometry.scoreW / scoreHeight;
    // Give a wide screen a stronger side view. A tall phone can see the
    // same layers with a gentler yaw and a longer view down the keyboard.
    const mix = Math.max(0, Math.min(1, (aspect - .60) / .88));
    const z = 29 - 10 * mix;
    const x = -(3.5 + 3.8 * mix) + yaw * Math.min(aspect, 1.6);
    const y = 17.5 - 7.1 * mix + tilt;
    const lookZ = -10;
    cam.aspect = aspect;
    cam.fov = 34 + 12 * mix;
    cam.position.set(x, y, z);
    cam.lookAt(x * lookZ / z * .76, .70, lookZ);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    // Fit the entire keyboard including the near corner as its perspective
    // changes. This also keeps the percussion lanes reachable after rotation.
    const v = new T.Vector3();
    let lo = .1, hi = 60;
    for (let i = 0; i < 12; i++) {
      const half = (lo + hi) / 2;
      const corner = v.set(-half, 0, 2.57).project(cam);
      const left = corner.x, nearEdge = corner.y;
      const right = v.set(half, 0, 2.57).project(cam).x;
      if (left < -.94 || right > .94 || nearEdge < -.90) hi = half;
      else lo = half;
    }
    U.scaleX.value = lo;
    // Remap the fitted score into its part of the full canvas. Picking and
    // glyph projection use this same matrix, including after folding the rack.
    const sx = rackGeometry.scoreW / w, sy = scoreHeight / h;
    let horizontal = 1, offset = 0;
    if (rackGeometry.fieldH && !rackGeometry.side && w < 480 && scoreHeight < w * .64) {
      // A tall portrait rack limits keyboard depth. Bring the two ends of the
      // keyboard back into the available width while keeping every time and
      // pitch projected by the same camera, including after a drag or selection.
      const left = v.set(-lo, 0, 2.57).project(cam).x, right = v.set(lo, 0, 2.57).project(cam).x;
      horizontal = Math.max(1, Math.min(2.25, 1.78 / (right - left)));
      offset = -(left + right) * horizontal / 2;
    }
    cam.projectionMatrix.premultiply(new T.Matrix4().set(
      sx * horizontal, 0, 0, sx - 1 + offset * sx, 0, sy, 0, 1 - sy - 2 * scoreTop / h, 0, 0, 1, 0, 0, 0, 0, 1
    ));
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const positions = octavePositions.concat(Array.from({length: kitCount}, (_, i) => kitX(i)));
    axes = positions.map((x) => {
      const p = new T.Vector3(x * U.scaleX.value, 0.035, 2.13).project(cam);
      return {x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2};
    });
    previousState = '';
  }
  function updateEditTrail(now, group, selected) {
    const old = trail;
    trail = recentRollEdits(editedEvents, now, {
      group, compact: w < 590 || h < 450, project: glyphPoint, selected, previous: old.heads
    });
    if (trail.heads.length !== old.heads.length || trail.heads.some((e, i) => e !== old.heads[i])) {
      heads(trail.heads.map(e => [
        headCenter(e), e.time, 0, e.height, e.g, glyphKinds[e.edit.kind], e.id, e.writtenAt ?? -1000, ...e.color, 1
      ]));
    }
    nextTrailCheck = now + .32;
    for (const e of editedEvents) {
      const expiry = e.writtenAt + editLifetime;
      if (expiry > now) nextTrailCheck = Math.min(nextTrailCheck, expiry);
    }
    if (canvas.dataset.editHeads !== String(trail.heads.length))
      canvas.dataset.editHeads = String(trail.heads.length);
  }
  function paint(frame, state) {
    const nw = canvas.clientWidth,
      nh = canvas.clientHeight;
    fieldSelected = !!state.fieldSelection;
    const key = [nw, nh, fieldSelected, state.rackOpen, frame.bar.palette.length, frame.bar.edition, state.blend !== undefined, state.harmony !== undefined].join('/');
    if (key !== layoutKey) {
      layoutKey = key;
      w = nw;
      h = nh;
      rackGeometry = rackBounds(w, h, state.rackOpen, frame.bar.palette, state.blend !== undefined, state.harmony !== undefined, !!frame.environment, frame.bar.edition);
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
      renderer.setSize(w, h, false);
      canvas.dataset.viewport = w + 'x' + h;
      U.viewport.value.set(w, h);
      camera();
    }
    if (frame.records !== records) {
      records = frame.records;
      const data = windowData(records, keyboard);
      events = data.keys;
      editedEvents = events.filter(e => e.edit);
      strokes(data.notes);
      stems(data.stems);
      ruler(data.beats);
      canvas.dataset.events = String(data.notes.length);
      canvas.dataset.uploads = String(++uploads);
      nextTrailCheck = 0;
    }
    U.clock.value = frame.time;
    U.started.value = Number(state.started);
    U.nextPhrase.value = state.conduct?.start ?? -1000;
    const selected = state.inspect && events.find(e => e.n === state.inspect.n && e.time === state.inspect.time);
    if (U.focused.value !== state.group || U.selected.value !== (selected?.id ?? -1) || !previousState)
      nextTrailCheck = 0;
    U.focused.value = state.group;
    U.selected.value = selected?.id ?? -1;
    if (frame.time >= nextTrailCheck) updateEditTrail(frame.time, state.group, selected);
    live.fill(0);
    for (const e of events) {
      const age = frame.time - e.time;
      if (e.removed || age < 0 || age > e.duration + e.release || !state.started) continue;
      const amp =
        e.velocity *
        heldLevel(e.n.pedalDepth, Math.min(age, e.duration) - e.length) *
        (e.bowShape ? bendAt(e.bowShape, age) : 1) *
        (age <= e.duration ? 1 : Math.exp((-5 * (age - e.duration)) / e.release)) *
        (state.group === -1 || state.group === e.g ? 1 : 0.18);
      function light(key, strength) {
        const j = key * 4;
        if (key < 0 || key >= activityWidth || live[j + 3] >= strength * 245) return;
        for (let c = 0; c < 3; c++) live[j + c] = Math.round(e.color[c] * 255);
        live[j + 3] = Math.round(strength * 245);
      }
      if (e.g === 4 || !e.n.bend) {
        light(e.key, amp);
        continue;
      }
      const key = e.key + bendAt(e.n.bend, age / e.length) / 100;
      const left = Math.floor(key),
        frac = key - left;
      light(left, amp * (1 - frac));
      light(left + 1, amp * frac);
    }
    texture.needsUpdate = true;
    const bar = frame.bar,
      now = frame.time;
    const current =
      state.inspect ??
      (state.group >= 0
        ? events.findLast(
            (e) => e.g === state.group && e.time <= now + 0.03 && now - e.time < Math.max(0.75, e.duration)
          )
        : null);
    const detail = current && !state.fieldSelection ? instrumentCaption(current) : '';
    const env = frame.environment, reading = env?.live;
    U.fieldGain.value = reading ? Math.max(0, Math.min(1, 1 + 20 * Math.log10(reading.gain) / 60)) : 0;
    U.fieldPan.value = reading?.pan ?? 0;
    const recentEdits = trail.tracks, editCount = recentEdits.reduce((n, t) => n + t.count, 0);
    const editLabel = recentEdits.map(t => t.name + ' ' + t.count).join(', ');
    if (canvas.dataset.editTracks !== editLabel) {
      canvas.dataset.editTracks = editLabel;
      canvas.dataset.edits = String(editCount);
    }
    const latest = state.editFeed[0];
    if (canvas.dataset.latestEdit !== String(latest?.id ?? '')) {
      canvas.dataset.latestEdit = String(latest?.id ?? '');
      document.getElementById('edits').textContent = latest?.summary ?? 'Waiting for the first edit.';
    }
    const description = state.fieldCaption || detail;
    if (canvas.dataset.detail !== description) canvas.dataset.detail = description;
    const sounding = state.started ? records.findLast(r => r.start <= now) : null;
    const rack = readEffects(sounding?.effects, now);
    U.stillKnobs.value = Number(reducedMotion.matches);
    if (lastEffects !== rack.revision) {
      lastEffects = rack.revision;
      const info = [...rack.values.values()].filter(f => f.touched).map(f =>
        (f.column === 8 ? f.instrument : rackName(bar, lanes[f.row])) +
        ' · ' + parameters[f.column][0] + ' ' + f.label).join('. ');
      document.getElementById('effects').textContent = info;
      canvas.dataset.effects = String([...rack.values.values()].filter(f => f.touched).length);
    }
    const id = [
      bar.number,
      bar.title,
      bar.layer,
      state.playing,
      state.model,
      state.group,
      state.focus,
      state.error,
      state.legend,
      editLabel, latest?.id, state.feedAnchor,
      state.conduct?.activity,
      rack.revision,
      state.rackOpen,
      state.selectedSlot,
      state.blend,
      state.harmony, state.density, state.atmosphere,
      state.library?.revision,
      state.canShare,
      state.feedback,
      state.conduct?.name,
      state.conduct?.next,
      state.conduct?.at,
      state.conduct?.start,
      state.conductorOpen,
      env?.start, env?.end, env?.clips.map(clip => clip.id + '.' + clip.end).join(','), reading?.kind,
      state.fieldSelection, state.fieldCaption, state.started,
      state.conduct?.scoreView ? Math.floor(state.conduct.scoreView.time * 24) : -1,
      detail
    ].join('/');
    if (id !== previousState) {
      previousState = id;
      const previousTargets = targets;
      targets = ui.layout({...state, w, h, bar, axes, detail, editCount, recentEdits, rack, environment: env, time: now});
      if (targets !== previousTargets) {
        // The rack's surface covers all of its cells. Reserve the whole glyph at
        // every control, including Copy link when it appears on a paused phone.
        glyphObstacles = targets.filter(t => !t.id.startsWith('knob-'));
        if (trail.ordered.length || selected?.edit) updateEditTrail(now, state.group, selected);
      }
    }
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.clear();
    renderer.render(bg, flat);
    renderer.render(world, cam);
    renderer.render(hud, flat);
    if (canvas.dataset.calls !== String(renderer.info.render.calls)) canvas.dataset.calls = String(renderer.info.render.calls);
    if (canvas.dataset.bar !== String(bar.number)) canvas.dataset.bar = String(bar.number);
    return targets;
  }
  return {
    paint,
    hit: (x, y) => targets.find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h)?.id,
    pick(x, y) {
      let best = null,
        distance = w < 650 ? 18 : 16;
      const proj = new T.Vector3();
      // Only visible glyphs take precedence over a crossing echo or note.
      let marker, nearest = Infinity;
      for (const e of trail.heads) {
        const point = glyphPoint(e);
        if (!point || (e.id !== U.selected.value && U.clock.value - e.writtenAt >= editLifetime)) continue;
        const dx = x - point.x, dy = y - point.y;
        const gap = dx*dx+dy*dy;
        const pad = w < 590 ? 9 : 7;
        if (gap <= pad*pad && gap <= nearest) { marker=e; nearest=gap; }
      }
      if (marker) return marker;
      for (const e of events) {
        if (e.removed) continue;
        if (e.time + e.duration < U.clock.value - 0.04 || e.time > U.clock.value + 13) continue;
        if (U.focused.value >= 0 && U.focused.value !== e.g) continue;
        const z = (U.clock.value - e.time) * 3.8;
        const project = (phase) => {
          const pitch = bendAt(e.n.bend, (phase * e.duration) / e.length) / 100;
          const x = e.g === 4 ? e.center : pitchCenter(e.n.pitch + pitch);
          proj
            .set(
              x * U.scaleX.value,
              e.height + 0.02 + 0.055 * Math.sin(phase * Math.PI) + (e.g === 4 ? 0.12 * pitch : 0),
              z - 3.8 * e.duration * phase
            )
            .project(cam);
          return [((proj.x + 1) * w) / 2, ((1 - proj.y) * h) / 2];
        };
        const start = Math.min(1, Math.max(0, (U.clock.value - e.time - .04) / e.duration));
        let from = project(start);
        const steps = e.n.bend ? 4 : 1;
        for (let i = 1; i <= steps; i++) {
          const to = project(start + (1 - start) * i / steps),
            dx = to[0] - from[0],
            dy = to[1] - from[1];
          const u = Math.max(
            0,
            Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1))
          );
          const gap = Math.hypot(x - from[0] - u * dx, y - from[1] - u * dy);
          if (gap < distance) {
            distance = gap;
            best = e;
          }
          from = to;
        }
      }
      return best;
    },
    describe: instrumentCaption,
    feedNote(entry) {
      return events.find(e => !e.echo && e.n === entry.note) ?? {
        n: entry.note, g: groupOf(entry.note), edit: entry.edit, removed: entry.edit.kind === 'removed'
      };
    },
    home() {
      yaw = 0;
      tilt = 0;
      camera();
    },
    move: (dx, dy) => {
      yaw = Math.max(-2.1, Math.min(2.1, yaw + dx * 4));
      tilt = Math.max(-1.8, Math.min(1.8, tilt + dy * 5));
      camera();
    },
    restore() {
      records = null;
      previousState = '';
      texture.needsUpdate = true;
    },
    dispose() {
      releaseGraphics();
      records = null;
      events = [];
      editedEvents = [];
      trail = {heads: [], ordered: [], tracks: []};
      targets = [];
      glyphObstacles = [];
    },
    renderer
  };
}
