/** A keyboard layout switch or unplugged pointer may swallow its final
 * release. Ordinary rotation and switching hands leave other presses intact. */
export function watchInputDevices(release: () => void) {
  const pointers =
    typeof window.matchMedia === 'function'
      ? [
          window.matchMedia('(any-pointer: fine)'),
          window.matchMedia('(any-pointer: coarse)'),
        ]
      : [];
  const keyboard =
    'keyboard' in navigator && navigator.keyboard instanceof EventTarget
      ? navigator.keyboard
      : undefined;
  for (const media of pointers) media.addEventListener('change', release);
  keyboard?.addEventListener('layoutchange', release);
  return () => {
    for (const media of pointers) media.removeEventListener('change', release);
    keyboard?.removeEventListener('layoutchange', release);
  };
}
