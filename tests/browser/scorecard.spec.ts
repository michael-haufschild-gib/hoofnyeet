import { expect, test } from './fixtures';
import type { GameRenderer } from '../../lib/game/renderer';
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
});

test('a scorecard prints the final world headline, distance, style, havoc and total even when a second WebGL context cannot start', async ({
  page,
}, info) => {
  const cards = await page.evaluate(async () => {
    const path = '/lib/game/session/incident-output.ts';
    const { incidentCard } = await import(path);
    const c = window.__hoof;
    c.setExporting(true);
    const renderer: GameRenderer = Object.getPrototypeOf(c.renderer);
    const load = Reflect.get(renderer, 'load');
    const proto = CanvasRenderingContext2D.prototype;
    const nativeText = Reflect.get(proto, 'fillText');
    const words: string[] = [];
    proto.fillText = function (text, ...coords) {
      if (this.canvas.width === 1200 && this.canvas.height === 900)
        words.push(text);
      Reflect.apply(nativeText, this, [text, ...coords]);
    };
    const frame = {
      ...c.state,
      phase: 'flight',
      world: 'moon',
      disaster: 3,
      time: 1,
      x: 2150,
      y: -130,
      distance: 12.3,
      style: 15,
      havoc: 2,
    };
    const frames = [
      frame,
      {
        ...frame,
        time: 10,
        x: 2570,
        y: -40,
        distance: 483.66,
        style: 403,
        havoc: 3445,
      },
    ];
    async function draw() {
      words.length = 0;
      const png: Blob = await incidentCard({ frames, duration: 9, events: [] });
      const image = await createImageBitmap(png);
      const size = [image.width, image.height];
      image.close();
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        const prefix = 'data:image/png;base64,';
        reader.onerror = () => reject(reader.error);
        reader.onload = () => {
          const url = reader.result;
          if (
            typeof url !== 'string' ||
            !url.startsWith(prefix) ||
            url.length === prefix.length
          )
            return reject(new Error('The poster produced no PNG data'));
          resolve(url.slice(prefix.length));
        };
        reader.readAsDataURL(png);
      });
      return {
        data,
        size,
        type: png.type,
        words: words.join(' ').replace(/,/g, '').toUpperCase(),
      };
    }
    try {
      const photo = await draw();
      renderer.load = async () => {
        throw new Error('No second context');
      };
      const fallback = await draw();
      const images = HTMLImageElement.prototype;
      const src = Object.getOwnPropertyDescriptor(images, 'src');
      if (!src) throw new Error('Image source descriptor is unavailable');
      try {
        Object.defineProperty(images, 'src', {
          configurable: true,
          set(this: HTMLImageElement) {
            this.dispatchEvent(new Event('error'));
          },
        });
        return { photo, fallback, offline: await draw() };
      } finally {
        Object.defineProperty(images, 'src', src);
      }
    } finally {
      renderer.load = load;
      proto.fillText = nativeText;
      c.setExporting(false);
    }
  });
  for (const [label, card] of Object.entries(cards)) {
    await info.attach('scorecard-' + label, {
      body: Buffer.from(card.data, 'base64'),
      contentType: card.type,
    });
    expect(card.type).toBe('image/png');
    expect(card.size).toEqual([1200, 900]);
    expect(card.words).toContain('ONE GIANT LEAK FOR HORSEKIND');
    expect(card.words).toContain('483.7');
    expect(card.words).toContain('403');
    expect(card.words).toContain('3445');
    expect(card.words).toContain('8685');
  }
  expect(cards.photo.words).toContain('PHOTO FINISH');
  expect(cards.fallback.words).toContain('ARTIST’S IMPRESSION');
  expect(cards.offline.words).toContain('HOOF & YEET');
  expect(cards.photo.data).not.toBe(cards.fallback.data);
  expect(cards.fallback.data).not.toBe(cards.offline.data);
});

test('a mobile image whose gesture expired can be downloaded on the next tap without rendering twice', async ({
  page,
}) => {
  await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const { saveIncident } = await import(path);
    const c = window.__hoof;
    await saveIncident({
      id: 'image',
      created: 1,
      distance: 111,
      havoc: 10,
      name: 'Late photograph',
      recording: {
        frames: [{ ...c.state, phase: 'flight', distance: 111, havoc: 10 }],
        events: [],
        duration: 0,
      },
    });
    Object.defineProperty(navigator, 'maxTouchPoints', {
      value: 1,
      configurable: true,
    });
    Object.defineProperty(navigator, 'userActivation', {
      value: { isActive: false },
      configurable: true,
    });
    HTMLAnchorElement.prototype.click = function () {
      document.body.dataset.early = this.download;
    };
  });
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  await page.getByRole('button', { name: /Scrapbook/ }).click();
  await page.getByRole('button', { name: /Late photograph/ }).click();
  const save = page.getByRole('button', { name: 'Save image', exact: true });
  await save.click();
  await expect(page.getByText(/Tap Save image again/)).toBeVisible({
    timeout: 20000,
  });
  const files = await save.evaluate((button: HTMLButtonElement) => {
    const downloads: string[] = [];
    HTMLAnchorElement.prototype.click = function () {
      downloads.push(this.download);
    };
    button.click();
    return { early: document.body.dataset.early ?? '', downloads };
  });
  expect(files).toEqual({
    early: '',
    downloads: ['hoof-and-yeet-incident.png'],
  });
});
