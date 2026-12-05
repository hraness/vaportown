import {INSTRUMENT_ICON_GRID, INSTRUMENT_ICON_STROKE, INSTRUMENT_ICONS} from './dawn-icon-paths.mjs';
import {batch, quad} from './field-batch.mjs';

// Legacy patches predate stable string IDs. Labels follow the sounding patch,
// including the occasions when a chair trades its regular instrument.
const patches = {
  Celesta: ['bells', 'Celesta'], 'Pocket flute': ['woodwind', 'Flute'],
  'Silk pulse': ['lead-synth', 'Pulse'], 'Glass bells': ['bells', 'Bells'],
  'Soft triangle': ['pluck', 'Tri'], 'Gut lute': ['guitar', 'Lute'],
  'Reed organ': ['organ', 'Organ'], 'Velvet bass': ['bass-guitar', 'Velvet'],
  'Wire harp': ['harp', 'Harp'], 'Air choir': ['backing-vocal', 'Choir'],
  'Bowed silk': ['strings', 'Bowed'], 'Drum kit': ['drum-kit', 'Kit'],
  'Rosewood bars': ['mallets', 'Wood'], 'Bronze keys': ['mallets', 'Bronze'],
  'Steel bars': ['mallets', 'Bars'], 'Nylon guitar': ['guitar', 'Nylon'],
  'Steel guitar': ['guitar', 'Steel'], 'Wound bass': ['bass-guitar', 'Wound'],
  'Felt piano': ['piano', 'Piano'], 'Electric tines': ['electric-piano', 'Tines'],
  'Bamboo tubes': ['mallets', 'Bamboo'], 'Porcelain bowls': ['bells', 'Bowls'],
  'Aluminium bars': ['mallets', 'Alum'], Cello: ['cello', 'Cello'],
  Viola: ['strings', 'Viola'], 'Chamber choir': ['backing-vocal', 'Choir'],
  'Long-ring bass': ['bass-guitar', 'Ring'], 'Picked bass': ['bass-guitar', 'Pick'],
  'Felt-muted bass': ['bass-guitar', 'Felt'], 'Slit drum': ['percussion', 'Slit'],
  Crotales: ['bells', 'Crot.'], 'Stopped bamboo pipes': ['woodwind', 'Pipes'],
  'Contrabass string': ['cello', 'Contra'],
  'sine-sub': ['sub', 'Sub'], 'rubber-bass': ['bass-synth', 'Rubber'],
  'pulse-lead': ['lead-synth', 'P lead'], 'sync-lead': ['lead-synth', 'Sync'],
  'fm-keys': ['electric-piano', 'FM'], 'drawbar-keys': ['organ', 'Organ'],
  'glass-pluck': ['pluck', 'Glass'], 'pwm-strings': ['supersaw', 'PWM'],
  'air-pad': ['pad', 'Air'], 'grain-cloud': ['noise', 'Grain'],
  'solo-voice': ['lead-vocal', 'Solo'], 'vocal-chop': ['vocal-chop', 'Chops'],
  'poly-brass': ['brass', 'Brass'], 'shoegaze-guitar': ['guitar', 'Guitar'],
  'pulse-pluck': ['pluck', 'Pulse'], 'sine-pluck': ['pluck', 'Sine'],
  'analog-drone': ['pad', 'Drone'], 'celestial-harp': ['harp', 'Harp'],
  'muted-synth-bass': ['bass-synth', 'Muted'], 'acoustic-strum': ['guitar', 'Acoust'],
  'electric-strum': ['guitar', 'Elec'], 'glide-synth': ['lead-synth', 'Ribbon'],
  'contour-bass': ['bass-synth', 'Contour'], 'chorus-poly': ['pad', 'Poly'],
  'fm-bell-keys': ['electric-piano', 'FM bell'], 'circuit-kit': ['drum-kit', 'Circuit']
};
const roles = {bass: 'bass-synth', keys: 'piano', chords: 'pad', pad: 'pad', lead: 'lead-synth',
  pluck: 'pluck', voice: 'lead-vocal', texture: 'noise', guitar: 'guitar'};
const drumIcons = {35: 'kick', 36: 'kick', 37: 'snare', 38: 'snare', 39: 'clap', 40: 'snare',
  41: 'tom', 42: 'hi-hat', 43: 'tom', 44: 'hi-hat', 45: 'tom', 46: 'hi-hat', 47: 'tom',
  48: 'tom', 49: 'cymbal', 50: 'tom', 51: 'cymbal', 52: 'cymbal', 55: 'cymbal', 57: 'cymbal',
  59: 'cymbal', 70: 'percussion'};
const drumLabels = {42: 'Hat', 46: 'Open H'};
const environments = {surf: 'Surf', shore: 'Shore', brook: 'Brook', insects: 'Insects', wind: 'Wind'};

export function instrumentIcon(patch, lane) {
  if (lane.environment || lane.id === 'environment') {
    const kind = environments[lane.kind];
    return {id: 'noise', label: kind ? 'Environment · ' + kind : 'Environment', shortLabel: kind ?? 'Env'};
  }
  if (lane.voice === 6) {
    const pitch = lane.pitch ?? lane.id;
    const label = patch?.id === 'circuit-kit' ? lane.name + ' · ' + patch.name : lane.name;
    return {id: drumIcons[pitch] ?? 'percussion', label, shortLabel: drumLabels[pitch] ?? lane.name};
  }
  const label = patch?.name || lane.name;
  const known = patches[patch?.id] ?? patches[label];
  return {id: known?.[0] ?? roles[patch?.role] ?? 'generic', label, shortLabel: known?.[1] ?? label};
}

const vertex = `precision highp float; attribute vec3 position; attribute vec4 a0,a1,a2;
uniform vec2 viewport; varying vec2 uv; varying vec4 ink;
void main() {
  vec2 xy=a0.xy+position.xy*a0.zw;
  gl_Position=vec4(2.*xy.x/viewport.x-1.,1.-2.*xy.y/viewport.y,0.,1.);
  uv=(a1.xy+position.xy)*a1.z; ink=a2;
}`;
const fragment = `precision highp float; uniform sampler2D icons;
varying vec2 uv; varying vec4 ink;
void main(){gl_FragColor=vec4(ink.rgb,ink.a*texture2D(icons,vec2(uv.x,1.-uv.y)).a);}`;

// Rasterize Dawn's original SVG paths once per open player. All rack rows
// share one mipmapped texture and draw call, including changes of timbre.
export function makeInstrumentIcons(T, scene, uniforms) {
  const names = Object.keys(INSTRUMENT_ICONS);
  const side = 2 ** Math.ceil(Math.log2(Math.sqrt(names.length)));
  const tile = 64, canvas = document.createElement('canvas');
  canvas.width = canvas.height = side * tile;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = INSTRUMENT_ICON_STROKE;
  ctx.lineCap = ctx.lineJoin = 'round';
  const cells = new Map();
  for (const [index, name] of names.entries()) {
    const column = index % side, row = Math.floor(index / side);
    cells.set(name, [column, row]);
    ctx.setTransform(tile / INSTRUMENT_ICON_GRID, 0, 0, tile / INSTRUMENT_ICON_GRID, column * tile, row * tile);
    ctx.stroke(new Path2D(INSTRUMENT_ICONS[name]));
  }
  const texture = new T.CanvasTexture(canvas);
  const upload = batch(T, scene, quad, 3, vertex, fragment,
    {viewport: uniforms.viewport, icons: {value: texture}}, 1.8, {dispose: () => texture.dispose()});
  return icons => upload(icons.map(([id, x, y, size, rgb, opacity]) => {
    const [column, row] = cells.get(id) ?? cells.get('generic');
    return [x, y, size, size, column, row, 1 / side, 0, ...rgb, opacity];
  }));
}
