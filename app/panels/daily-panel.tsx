import { campaignStep } from '@/lib/game/campaign';
import { savedRun } from '@/lib/game/session/checkpoints';
import type { SaveData } from '@/lib/game/storage';
import { Sticker } from '../arcade/sticker';

/** Keep yesterday's unfinished daily playable past midnight on this device. */
export function DailyPanel({
  save,
  resume,
  start,
}: {
  save: SaveData;
  resume: () => void;
  start: () => void;
}) {
  const run = savedRun(save, 'daily');
  if (!run) return null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="daily-progress">
      <Sticker name="calendar" />
      <h3>
        Event {run.stage + 1} of {campaignStep(run).events}
      </h3>
      <p>
        {run.dailyDate} · {run.score.toLocaleString()} points
      </p>
      <button className="start-button arcade-button" onClick={resume}>
        Resume daily
      </button>
      <button className="text-button" onClick={start}>
        {run.dailyDate === today
          ? 'Restart today’s course'
          : 'Play today’s course'}
      </button>
      <p>Starting over replaces this daily. Your tour stays saved.</p>
    </section>
  );
}
