// Preserve the bone hierarchy in the DOM. This allows each transform to stay
// local and keeps the parent kick, additive tap recoil and eyes in sync.
import { writeFile } from 'node:fs/promises';
import {
  Skeleton,
  Physics,
  MixBlend,
  MixDirection,
} from '@esotericsoftware/spine-core';
import { format } from 'oxfmt';

const percent = (fraction, span) =>
  Number(((100 * fraction) / span).toFixed(4)) + '%';
const number = (v) => Number(v.toFixed(4));

function sprite({ region }) {
  const { x, y, page, width: w, height: h } = region;
  const u = percent(x, page.width - w);
  const v = percent(y, page.height - h);
  const sw = percent(page.width, w);
  const sh = percent(page.height, h);
  return `background-position:${u} ${v};background-size:${sw} ${sh};`;
}

// Every child of a group sits on the same stage-sized box. A leaf gets
// only its own painted rectangle, with the pivot inside that rectangle.
function setup(stage, bone, paint) {
  const width = paint?.width ?? stage.width;
  const height = paint?.height ?? stage.height;
  const ox = paint ? width / 2 - paint.x : bone.worldX;
  const oy = paint ? height / 2 + paint.y : -bone.worldY;
  let css = `transform-origin:${percent(ox, width)} ${percent(oy, height)};`;
  if (bone.rotation) css += `transform:rotate(${-bone.rotation}deg);`;
  if (!paint) return css;
  return (
    css +
    `left:${percent(bone.worldX - ox, stage.width)};top:${percent(-bone.worldY - oy, stage.height)};width:${percent(width, stage.width)};height:${percent(height, stage.height)};` +
    sprite(paint)
  );
}

function pose(bone, tracks, stage) {
  const paint =
    bone.skeleton.findSlot(bone.data.name)?.getAttachment() ?? stage;
  const transform = [];
  if (tracks.translate) {
    const dx = percent(bone.x - bone.data.x, paint.width);
    const dy = percent(bone.data.y - bone.y, paint.height);
    transform.push(`translate(${dx},${dy})`);
  }
  if (tracks.rotate || bone.data.rotation)
    transform.push('rotate(' + number(-bone.rotation) + 'deg)');
  if (tracks.scale)
    transform.push(
      'scale(' + number(bone.scaleX) + ',' + number(bone.scaleY) + ')',
    );
  return 'transform:' + transform.join(' ') + ';';
}

// Each animated axis in this rig uses the same ease-in-out segment.
// Reject edits that cannot use the same CSS curve without resampling.
function validateCurve(frame, next) {
  const values = frame.value === undefined ? ['x', 'y'] : ['value'];
  const third = (next.time - frame.time) * 0.42;
  const expected = values.flatMap((key) => [
    frame.time + third,
    frame[key],
    next.time - third,
    next[key],
  ]);
  if (expected.some((n, i) => !(Math.abs(n - frame.curve?.[i]) < 0.0001)))
    throw new Error('Expected Spine ease-in-out key at ' + frame.time);
}

function validateKeys(frames, keys, stepped) {
  if (frames.length !== keys.length) throw Error('Unexpected key count');
  for (const [i, frame] of frames.entries()) {
    if (frame.time !== keys[i]) throw Error('Misaligned keys on one bone');
    const next = frames[i + 1];
    if (next && !stepped) validateCurve(frame, next);
    if (next && stepped && frame.curve !== 'stepped')
      throw Error('Expected a stepped opacity key');
  }
}

function keyTimes(tracks) {
  const channels = Object.values(tracks);
  const keys = channels[0].map((k) => k.time);
  for (const frames of channels) validateKeys(frames, keys, tracks.alpha);
  return keys;
}

function sample(skeleton, animation, tracks, id, time) {
  skeleton.setToSetupPose();
  animation.apply(
    skeleton,
    -1,
    Math.fround(time),
    false,
    [],
    1,
    MixBlend.setup,
    MixDirection.mixIn,
  );
  if (tracks.alpha) return 'opacity:' + skeleton.findSlot(id).color.a + ';';
  return pose(skeleton.findBone(id), tracks, skeleton.data);
}

function timeline(skeleton, animation, entry, { prefix = '', loops = 1 }) {
  const [id, tracks] = entry;
  const className = '.m-' + id;
  const name = 'pony-' + animation.name + '-' + id;
  const ease = tracks.alpha ? 'step-end' : 'ease-in-out';
  const rules = keyTimes(tracks).map((t) => {
    const value = sample(skeleton, animation, tracks, id, t);
    return `${percent(t, animation.duration)}{${value}}`;
  });
  const anim =
    name +
    ' ' +
    number(animation.duration) +
    's ' +
    ease +
    ' ' +
    loops +
    ' forwards';
  return `${prefix}${className}{animation:${anim};}@keyframes ${name}{${rules.join('')}}`;
}

async function writeTimelines(rig, source, css, cue, output) {
  for (const animation of rig.data.animations) {
    const { bones, slots } = source.animations[animation.name];
    for (const entry of Object.entries({ ...bones, ...slots }))
      css.push(timeline(rig, animation, entry, cue(animation.name)));
  }
  const { code, errors } = await format(output, css.join('\n'), {
    singleQuote: true,
  });
  if (errors.length) throw new Error(JSON.stringify(errors));
  await writeFile(output, code);
}

export async function compilePoster(data, source, print) {
  const rig = new Skeleton(data);
  rig.updateWorldTransform(Physics.none);
  const css = [
    '/* Generated by scripts/art/marquee/print.mjs from the Spine 4.2 title rig. */',
  ];
  for (const bone of rig.bones.slice(1)) {
    const name = bone.data.name;
    const slot = rig.findSlot(name);
    const paint = slot?.getAttachment();
    const base = slot?.color.a === 0 ? 'opacity:0;' : '';
    css.push(`.m-${name}{${setup(data, bone, paint)}${base}}`);
  }
  const logo = print === 'wordmark';
  const prefix = logo
    ? '.cover-art:has(.sky-surprise) '
    : '.sky-surprise ~ .boop ';
  const cue = (name) => (name === 'booped' ? { prefix } : { loops: 3 });
  const output = logo ? 'lettering.css' : 'flight.css';
  await writeTimelines(rig, source, css, cue, 'app/arcade/marquee/' + output);
}

export async function compileCurtain(data, source) {
  const rig = new Skeleton(data);
  rig.updateWorldTransform(Physics.none);
  const css = [
    '/* Generated by scripts/art/marquee/results.mjs from the Spine 4.2 curtain call. */',
  ];
  for (const bone of rig.bones.slice(1)) {
    const name = bone.data.name;
    if (!rig.findSlot(name))
      css.push('.m-' + name + '{' + setup(data, bone) + '}');
  }
  for (const skin of data.skins) {
    rig.setSkinByName(skin.name);
    rig.setSlotsToSetupPose();
    for (const slot of rig.slots) {
      const selector = '[data-skin="' + skin.name + '"] .m-' + slot.data.name;
      css.push(
        selector + '{' + setup(data, slot.bone, slot.getAttachment()) + '}',
      );
    }
  }
  const cue = (name) =>
    name === 'curtain'
      ? { loops: 2 }
      : { prefix: '[data-mood="' + name + '"] ' };
  await writeTimelines(rig, source, css, cue, 'app/scoreboard/press.css');
}
