import { useState } from 'react';
import { AlbumLink } from '../post/postmark';
import { Destinations } from '../post/destinations';
import { ChevronRight, Film, Skull, Trophy } from 'lucide-react';
import { CATASTROPHES } from '@/lib/game/catalogue/catastrophes';
import { kitFor } from '@/lib/game/catalogue/kits';
import {
  CONTENT_VERSION,
  DISASTER_COUNT,
  RELICS,
  WORLDS,
  worldById,
} from '@/lib/game/content';
import { LANDINGS } from '@/lib/game/simulation';
import type { Recording } from '@/lib/game/session/model';
import type { IncidentShelf } from './use-incidents';
import type { SaveData } from '@/lib/game/storage';

/** Strips the `v<n>:` content-version prefix a daily key carries. */
function dayOf(key: string) {
  return key.replace(/^v\d+:/, '');
}

/** Formats a daily key's date in the UK short form, fixed to UTC noon. */
function dailyDate(key: string) {
  const iso = `${dayOf(key).slice(0, 10)}T12:00:00Z`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function PreviousQuick({ save }: { save: SaveData }) {
  const entries = Object.entries(save.priorQuick);
  if (!entries.length) return null;
  return (
    <section className="daily-records" aria-label="Previous Quick Play records">
      <div>
        <h3>QUICK PLAY</h3>
        <span>Retired courses · old scoring rules</span>
      </div>
      <ol>
        {entries.reverse().map(([revision, points]) => (
          <li key={revision}>
            <b>{revision}</b>
            <strong>
              {points.toLocaleString()} <small>pts</small>
            </strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The five most recent completed dailies, newest first. */
function DailyRecords({ save }: { save: SaveData }) {
  const entries = Object.entries(save.daily)
    .sort(([a], [b]) => dayOf(b).localeCompare(dayOf(a)))
    .slice(0, 5);
  return (
    <section className="daily-records" aria-label="Daily Disaster records">
      <div>
        <h3>DAILY DISASTER RECORDS</h3>
        <span>Completed tours · this device</span>
      </div>
      {entries.length ? (
        <ol>
          {entries.map(([day, score]) => (
            <li key={day}>
              <span>
                <b>{dailyDate(day)}</b>
                <small>
                  {!day.startsWith(`v${CONTENT_VERSION}:`) &&
                    'Previous course · '}
                  {day.endsWith(':assisted') ? 'Hold to run' : 'Daily score'}
                </small>
              </span>
              <strong>
                {score.toLocaleString()} <small>pts</small>
              </strong>
            </li>
          ))}
        </ol>
      ) : (
        <p>Finish today’s nine-event tour to pin your first score here.</p>
      )}
    </section>
  );
}

/** Match the machine in the actual incident. The little souvenirs load
 * independently of the course sheets, even for a complete collection. */
export function evidence(
  world: (typeof WORLDS)[number],
  index: number,
  part: 'trap' | 'prop' = 'trap',
) {
  const sprite = CATASTROPHES[world.id][index]?.[part];
  if (!sprite) throw new Error('No such incident in ' + world.name);
  const kit = kitFor(world.id);
  const folder =
    kit && (sprite === kit.prop || sprite === kit.cargo)
      ? '/arcade/cards/'
      : '/art/sprites/';
  return folder + sprite + '.webp';
}

/** One world disaster, hidden until the player has caused it at least once. */
function LandingCard({
  world,
  index,
  name,
  found,
}: {
  world: (typeof WORLDS)[number];
  index: number;
  name: string;
  found: boolean;
}) {
  return (
    <div className={`landing-card ${found ? 'discovered' : ''}`}>
      <span className="landing-number">FILE 0{index + 1}</span>
      {found ? (
        <span className="evidence" aria-hidden="true">
          <img
            src={evidence(world, index)}
            loading="lazy"
            alt=""
            width={90}
            height={78}
          />
          <img
            src={evidence(world, index, 'prop')}
            loading="lazy"
            alt=""
            width={45}
            height={45}
          />
        </span>
      ) : (
        <Skull size={22} />
      )}
      <b>{found ? name : 'Unsolved'}</b>
      <small>
        {found
          ? CATASTROPHES[world.id][index]?.punchline
          : [
              'Body on back order.',
              'Still attached.',
              'No guts. No clues.',
              'Check the freezer.',
            ][index]}
      </small>
    </div>
  );
}

/** Open at the last discovery. Only one world's evidence needs loading. */
function Disasters({ discoveries }: Pick<SaveData, 'discoveries'>) {
  const [current, turn] = useState(() => {
    const last = discoveries[discoveries.length - 1];
    return WORLDS.find(({ id }) => last?.startsWith(id + ':'))?.id ?? 'farm';
  });
  const world = worldById(current);
  const filed = new Set(discoveries);
  return (
    <section aria-labelledby="disasters-heading" className="case-files">
      <h3 id="disasters-heading">
        Disasters · {discoveries.length}/{DISASTER_COUNT}
      </h3>
      <Destinations
        label="Choose discovery world"
        current={current}
        turn={turn}
        report={({ id, disasters }) => {
          const total = disasters.filter((_, index) =>
            filed.has(`${id}:${index}`),
          ).length;
          return total + '/' + disasters.length;
        }}
      />
      <div className="landing-grid" aria-live="polite">
        {world.disasters.map((name, index) => (
          <LandingCard
            key={`${world.id}:${index}`}
            world={world}
            index={index}
            name={name}
            found={filed.has(`${world.id}:${index}`)}
          />
        ))}
      </div>
    </section>
  );
}

/** The award for each landing style, revealed once it has been performed. */
function LandingAwards({ save }: { save: SaveData }) {
  return (
    <div className="awards-grid">
      {Object.entries(LANDINGS).map(([id, landing]) => {
        const found = save.landings.includes(id as keyof typeof LANDINGS);
        return (
          <div className={found ? 'discovered' : ''} key={id}>
            <Trophy size={24} />
            <span>
              <b>{landing.award}</b>
              <small>
                {found
                  ? landing.description
                  : 'Finish a new kind of very bad landing.'}
              </small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function RecentClips({
  archive,
  onSelectIncident,
}: {
  archive: IncidentShelf;
  onSelectIncident: (recording: Recording) => void;
}) {
  return (
    <>
      <h3>
        Recent landings <small>Last five saved on this device</small>
      </h3>
      {archive.error && (
        <div className="archive-error" role="alert">
          <span>{archive.error}</span>
          <button className="table-link" onClick={() => void archive.refresh()}>
            Refresh landings
          </button>
        </div>
      )}
      <div className="saved-incidents" aria-busy={archive.listing}>
        {archive.listing && <output>Finding your landings…</output>}
        {!archive.listing && !archive.error && !archive.cards.length && (
          <p>Your next landing goes here.</p>
        )}
        {archive.cards.map((incident) => (
          <button
            key={incident.id}
            aria-busy={archive.opening === incident.id}
            onClick={() => void archive.select(incident, onSelectIncident)}
          >
            <Film size={18} />
            <span>
              <b>{incident.name}</b>
              <small>
                {incident.distance.toFixed(1)}m · {incident.havoc} havoc
              </small>
            </span>
            {archive.opening === incident.id ? (
              <output>…</output>
            ) : (
              <ChevronRight size={18} />
            )}
          </button>
        ))}
      </div>
    </>
  );
}

/** The collection screen: personal bests, saved clips, and everything unfound. */
export function ScrapbookPanel({
  save,
  archive,
  onSelectIncident,
  onStamps,
}: {
  onStamps: () => void;
  save: SaveData;
  archive: IncidentShelf;
  onSelectIncident: (recording: Recording) => void;
}) {
  return (
    <>
      <div className="scrapbook-stats" data-points={!!save.bestQuick}>
        <span>
          <b>{save.best.toFixed(1)}m</b> FURTHEST YEET
        </span>
        {!!save.bestQuick && (
          <span className="scrapbook-points">
            <b>{save.bestQuick.toLocaleString()}</b> QUICK PLAY PTS
          </span>
        )}
        <span>
          <b>{save.bestHavoc}</b> MAXIMUM HAVOC
        </span>
        <span>
          <b>
            {save.unlocked.length}/{RELICS.length}
          </b>{' '}
          BAD IDEAS
        </span>
      </div>
      <AlbumLink stamps={save.stamps} onOpen={onStamps} />
      <PreviousQuick save={save} />
      <DailyRecords save={save} />
      <RecentClips archive={archive} onSelectIncident={onSelectIncident} />
      <Disasters discoveries={save.discoveries} />
      <h3>
        LANDING AWARDS · {save.landings.length}/{Object.keys(LANDINGS).length}
      </h3>
      <LandingAwards save={save} />
      <h3>YOUR TERRIBLE IDEAS</h3>
      <div className="relic-index">
        {RELICS.map((relic) => (
          <span
            key={relic.id}
            className={save.unlocked.includes(relic.id) ? 'unlocked' : ''}
            title={relic.description}
          >
            {relic.icon} {save.unlocked.includes(relic.id) ? relic.name : '???'}
          </span>
        ))}
      </div>
    </>
  );
}
