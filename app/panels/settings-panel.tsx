import type { Binding } from '@/lib/game/session/bindings';
import { KeyPicker } from './key-picker';
import {
  BookOpen,
  ChevronRight,
  Music2,
  Volume2,
  Feather,
  Aperture,
  Signpost,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { PONIES, ponyUnlocked } from '@/lib/game/catalogue/cosmetics';
import { WardrobeTab } from './wardrobe-tab';
import {
  CHALLENGE_RULES,
  challengeUnlocked,
} from '@/lib/game/catalogue/challenge-rules';
import type { SaveData } from '@/lib/game/storage';
import type { ViewState } from '@/lib/game/controller';
import type { ControllerRef } from '../screens/types';

/** Which tab of the settings dialog is showing. */
export type SettingsTab = 'controls' | 'wardrobe' | 'rules';

/** Which key binding is waiting for the next keypress, or `null` when none is. */
export type RemapTarget = Binding | null;

const TABS: SettingsTab[] = ['controls', 'wardrobe', 'rules'];

/** The boolean preferences, in the order the dialog lists them. */
const TOGGLES = [
  { key: 'music', label: 'Music', Icon: Music2 },
  { key: 'effects', label: 'Sound effects', Icon: Volume2 },
  { key: 'reduced', label: 'Reduced motion', Icon: Aperture },
  { key: 'gentle', label: 'Gentle mode', Icon: Feather },
  { key: 'guide', label: 'Controls before each run', Icon: Signpost },
] as const;

/** The tab the arrow, Home and End keys move to from `current`. */
function nextTab(key: string, current: SettingsTab): SettingsTab | null {
  if (key === 'Home') return TABS[0];
  if (key === 'End') return TABS[2];
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return null;
  return TABS[(TABS.indexOf(current) + (key === 'ArrowRight' ? 1 : 2)) % 3];
}

/** The three settings tabs, with the roving focus a tablist is expected to have. */
function SettingsTabs({
  save,
  tab,
  onSelect,
}: {
  save: SaveData;
  tab: SettingsTab;
  onSelect: (tab: SettingsTab) => void;
}) {
  const unlockedPonies = PONIES.filter((p) => ponyUnlocked(p.id, save)).length;
  return (
    <div
      className="settings-tabs"
      role="tablist"
      tabIndex={-1}
      aria-label="Stable settings"
      onKeyDown={(e) => {
        const next = nextTab(e.key, tab);
        if (!next) return;
        e.preventDefault();
        onSelect(next);
        document.getElementById(`${next}-tab`)?.focus();
      }}
    >
      <button
        role="tab"
        aria-selected={tab === 'controls'}
        aria-controls="stable-controls"
        id="controls-tab"
        tabIndex={tab === 'controls' ? 0 : -1}
        onClick={() => onSelect('controls')}
      >
        Controls & sound
      </button>
      <button
        role="tab"
        aria-selected={tab === 'wardrobe'}
        aria-controls="stable-wardrobe"
        id="wardrobe-tab"
        tabIndex={tab === 'wardrobe' ? 0 : -1}
        onClick={() => onSelect('wardrobe')}
      >
        Dressing room <span>{unlockedPonies}/4</span>
      </button>
      <button
        role="tab"
        aria-selected={tab === 'rules'}
        aria-controls="stable-rules"
        id="rules-tab"
        tabIndex={tab === 'rules' ? 0 : -1}
        onClick={() => onSelect('rules')}
      >
        Tour rules
      </button>
    </div>
  );
}

/** The call to action on a rule card: selected, choosable, or still locked. */
function ruleState(
  save: SaveData,
  id: SaveData['challenge'],
  requirement: string,
) {
  if (!challengeUnlocked(id, save.wins)) return requirement;
  return save.challenge === id ? '✓ SELECTED' : 'CHOOSE';
}

/** Tour rule sets, which unlock as tours are won. */
function RulesTab({
  save,
  controller,
}: {
  save: SaveData;
  controller: ControllerRef;
}) {
  return (
    <div role="tabpanel" id="stable-rules" aria-labelledby="rules-tab">
      <p className="rule-intro">
        Win tours. Unlock worse terms. Pick a rule for your next tour. Daily
        Disaster and Quick Play keep their usual rules.
      </p>
      <div className="challenge-choices">
        {CHALLENGE_RULES.map((rule) => (
          <button
            key={rule.id}
            className={save.challenge === rule.id ? 'selected' : ''}
            aria-pressed={save.challenge === rule.id}
            disabled={!challengeUnlocked(rule.id, save.wins)}
            onClick={() =>
              controller.current?.setPreference('challenge', rule.id)
            }
          >
            <span>
              <b>{rule.name}</b>
              <small>{rule.detail}</small>
            </span>
            <em>{ruleState(save, rule.id, rule.requirement)}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

// All three physical bindings stay visible while the player chooses a key.
function ControlsTab({
  save,
  remap,
  onRemap,
  controller,
}: {
  save: SaveData;
  remap: RemapTarget;
  onRemap: (target: RemapTarget) => void;
  controller: ControllerRef;
}) {
  return (
    <div role="tabpanel" id="stable-controls" aria-labelledby="controls-tab">
      <KeyPicker
        save={save}
        remap={remap}
        onRemap={onRemap}
        controller={controller}
      />
      {!remap && (
        <div className="settings-list">
          {TOGGLES.map((item) => (
            <label
              className="setting-row"
              key={item.key}
              htmlFor={`setting-${item.key}`}
            >
              <item.Icon aria-hidden="true" size={22} strokeWidth={2.6} />
              <span>
                <b id={`toggle-${item.key}`}>{item.label}</b>
              </span>
              <Switch
                id={`setting-${item.key}`}
                checked={save[item.key]}
                onCheckedChange={(v) =>
                  controller.current?.setPreference(item.key, v)
                }
                aria-labelledby={`toggle-${item.key}`}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** The settings dialog body: three tabs plus the door to the scrapbook. */
export function SettingsPanel({
  save,
  wardrobe,
  tab,
  onSelectTab,
  remap,
  onRemap,
  portraits,
  portraitError,
  onRetryPortrait,
  onScrapbook,
  controller,
}: {
  save: SaveData;
  wardrobe: ViewState['wardrobe'];
  tab: SettingsTab;
  onSelectTab: (tab: SettingsTab) => void;
  remap: RemapTarget;
  onRemap: (target: RemapTarget) => void;
  portraits: Record<string, string>;
  portraitError: string;
  onRetryPortrait: () => void;
  onScrapbook: () => void;
  controller: ControllerRef;
}) {
  return (
    <>
      <SettingsTabs
        save={save}
        tab={tab}
        onSelect={(next) => {
          onRemap(null);
          onSelectTab(next);
        }}
      />
      {tab === 'rules' && <RulesTab save={save} controller={controller} />}
      {tab === 'controls' && (
        <ControlsTab
          save={save}
          remap={remap}
          onRemap={onRemap}
          controller={controller}
        />
      )}
      {tab === 'wardrobe' && (
        <WardrobeTab
          save={save}
          wardrobe={wardrobe}
          portraits={portraits}
          portraitError={portraitError}
          onRetryPortrait={onRetryPortrait}
          controller={controller}
        />
      )}
      {!remap && (
        <button className="collection-link" onClick={onScrapbook}>
          <BookOpen size={17} /> Scrapbook <ChevronRight size={15} />
        </button>
      )}
    </>
  );
}
