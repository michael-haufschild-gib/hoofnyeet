import fs from 'node:fs/promises';
import sharp from 'sharp';

// Paint every sheet in prompts.json that has no PNG yet.
// Usage: node --env-file=.env scripts/art/mayhem/draw.mjs [id ...]
const root = 'assets/source-art/mayhem';
const references = ['react', 'black-eye'].map(
  (name) => `assets/source-art/arcade/${name}.png`,
);
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error('OPENAI_API_KEY is missing');
const prompts = JSON.parse(await fs.readFile(`${root}/prompts.json`, 'utf8'));
const chosen = process.argv.slice(2);

/** The intact places of one or two finished sheets, to be acted out again. */
async function cast(sheets) {
  const rows = sheets.map(async (id, i) => ({
    input: await sharp(`${root}/${id}.png`)
      .extract({ left: 0, top: 0, width: 1536, height: 474 })
      .png()
      .toBuffer(),
    left: 0,
    top: i * 512,
  }));
  return sharp({
    create: { width: 1536, height: 1024, channels: 3, background: '#0000ff' },
  })
    .composite(await Promise.all(rows))
    .png()
    .toBuffer();
}

const mime = (name) => 'image/' + name.split('.').at(-1);

async function originals({ again, from = references }) {
  if (again) return [{ name: 'sheet.png', data: await cast(again) }];
  return Promise.all(
    from.map(async (file) => ({
      name: file.split('/').at(-1),
      data: await fs.readFile(file),
    })),
  );
}

async function paint(id, spec) {
  const { prompt, size } = spec;
  const form = new FormData();
  form.set('model', 'gpt-image-2');
  form.set('prompt', prompt);
  form.set('size', size);
  form.set('quality', 'high');
  for (const { name, data } of await originals(spec))
    form.append('image[]', new Blob([data], { type: mime(name) }), name);
  const response = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`${id}: ${body.error?.message}`);
  await fs.writeFile(
    `${root}/${id}.png`,
    Buffer.from(body.data[0].b64_json, 'base64'),
  );
  console.log(id);
}

const jobs = [];
for (const [id, spec] of Object.entries(prompts)) {
  if (chosen.length && !chosen.includes(id)) continue;
  const done = await fs.access(`${root}/${id}.png`).then(
    () => true,
    () => false,
  );
  if (!done) jobs.push(paint(id, spec));
}
for (const result of await Promise.allSettled(jobs))
  if (result.status === 'rejected') {
    console.error(result.reason.message);
    process.exitCode = 1;
  }
