// Horizontal bands cross both seams. Keep posts, lights and other interruptions
// inside the repeat, and leave the top of the strip open for the fans’ faces.
export function ribbon(y, height, fill) {
  return `<rect x="-2" y="${y}" width="1028" height="${height}" fill="${fill}"/>`;
}

export function row(count, y, draw) {
  return Array.from({ length: count }, (_, i) => {
    const x = (1024 / count) * (i + 0.5);
    return `<g transform="translate(${x} ${y})">${draw(i)}</g>`;
  }).join('');
}

export function gem(x, y, r, fill) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
}
