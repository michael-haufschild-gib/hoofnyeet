// Production has no controller hook. Read the same buttons as a player, even
// while a borrowed power changes the name on the right half of the screen.
function observe() {
  function pad(side) {
    const button = document.querySelector('.action-pad.' + side);
    return {
      label: button?.getAttribute('aria-label'),
      enabled: !!button && !button.disabled,
      hot: !!button?.classList.contains('hot'),
    };
  }
  const primary = pad('primary');
  const secondary = pad('secondary');
  const done = Boolean(document.querySelector('.result-screen'));
  const measurement = window.__frameMeasurement;
  if (measurement) measurement.phase = secondary.label ?? 'Between';
  return { primary, secondary, done, now: performance.now() };
}

function approach({ primary, secondary, now }, timing) {
  if (!primary.enabled || timing.jumped) return;
  if (!secondary.hot) return 'run';
  timing.rail ??= now;
  if (now - timing.rail < 105) return;
  timing.jumped = true;
  return 'jump';
}
function landing({ primary, secondary, now }, timing) {
  if (primary.enabled && primary.hot) {
    timing.bounce = now;
    return 'bounce';
  }
  if (secondary.enabled && secondary.hot && now - timing.bounce >= 370)
    return 'power';
  return;
}
function nextInput(pads, timing) {
  const { primary, secondary } = pads;
  if (secondary.label === 'JUMP') return approach(pads, timing);
  // Between charges the left pad offers PUNCH. The right pad still
  // spends the last bounce and must count as a ground power.
  if (primary.label === 'BOUNCE' || primary.label === 'PUNCH')
    return landing(pads, timing);
  if (secondary.enabled && secondary.hot) return 'trick';
  if (!primary.enabled) return;
  if (primary.hot || ['FLAP', 'FART BOOST'].includes(primary.label))
    return 'flap';
}

/** Keep a native input ledger and split out both roles of the changing power. */
export async function driveRound(page, tap) {
  const presses = {},
    actions = {},
    timing = {};
  for (let tick = 0; tick < 900; tick++) {
    const pads = await page.evaluate(observe);
    if (pads.done) return { presses, actions };
    const action = nextInput(pads, timing);
    if (action) {
      const primary = ['run', 'bounce', 'flap'].includes(action);
      const { label } = primary ? pads.primary : pads.secondary;
      actions[action] = (actions[action] ?? 0) + 1;
      presses[label] = (presses[label] ?? 0) + 1;
      // RUN starts on the right. After JUMP the primary move is on the left.
      await tap(primary !== (pads.secondary.label === 'JUMP'));
    }
    await page.waitForTimeout(60);
  }
  throw new Error('Attempt did not finish with ' + JSON.stringify(presses));
}
