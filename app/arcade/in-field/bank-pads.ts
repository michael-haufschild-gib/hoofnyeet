import type { signature } from '@/lib/game/equipment/second';
import { pad, type PadState } from '../pad';
import {
  bankCue,
  bounceFires,
  canBank,
  lastBoost,
  type Bank,
  RINGS,
} from '@/lib/game/catalogue/encores/banking';

function leftDetail(bank: Bank, ready: boolean) {
  if (bank.state !== 'live')
    return bank.state === 'banked' ? 'Final boost' : 'Here comes the shoe';
  if (!ready) return 'Recharging';
  if (!bank.untimed) return 'Ring ' + (bank.turn + 1) + ' / ' + RINGS.count;
  const cue = bounceFires(bank) ? '+ BOOST!' : bank.pot ? 'Stack it!' : 'Go!';
  return bank.turn + ' / ' + RINGS.count + ' · ' + cue;
}

function rightDetail(bank: Bank, time: number) {
  if (bank.state !== 'live')
    return bank.paid
      ? '+' + bank.paid.toLocaleString('en-US') + ' saved'
      : 'No boost';
  if (bank.pot) return '+' + bank.pot.toLocaleString('en-US') + ' & speed';
  const spent = lastBoost(bank);
  if (spent && time - spent.at < 0.7)
    return '+' + spent.points.toLocaleString('en-US') + ' saved';
  return bank.turn ? 'Bounce to fill' : 'Bounce first';
}

// Keep the two names and pictures in order while only the live move
// owns the control. The pile at the end has no more charges to offer.
function floorPad(
  live: boolean,
  charged: boolean,
  power: PadState,
  free: PadState,
): PadState {
  if (!live) return free;
  return { ...(charged ? power : free), alternatives: [power, free] };
}

function floorPads(
  bank: Bank,
  time: number,
  move: ReturnType<typeof signature>,
  gentle: boolean,
) {
  const live = bank.state === 'live';
  const ready = !!bankCue(bank, time)?.ready;
  const primary = floorPad(
    live,
    ready,
    pad('bounce', 'BOUNCE', leftDetail(bank, ready), true),
    pad('punch', 'PUNCH', live ? 'Uppercut!' : 'Punch the pile!'),
  );
  const secondary = floorPad(
    live,
    canBank(bank, time),
    pad(
      move ? 'special' : 'boost',
      move?.ground ?? 'BOOST',
      rightDetail(bank, time),
      true,
    ),
    gentle
      ? pad('angel', 'FART', 'Summon an angel')
      : pad('fart', 'FART', live ? 'Summon a demon' : 'From hell!'),
  );
  return { primary, secondary };
}

/** The safe-area controls match the field through every hit and settle. */
export function bankPads(
  bank: Bank,
  time: number,
  move?: ReturnType<typeof signature>,
  free = false,
  gentle = false,
) {
  if (free) return floorPads(bank, time, move, gentle);
  const cue = bankCue(bank, time);
  const primary: PadState = {
    label: cue ? 'BOUNCE' : bank.state === 'banked' ? 'FULL TILT' : 'DONE',
    detail: leftDetail(bank, !!cue?.ready),
    icon: 'pulse',
    disabled: !cue?.ready,
    hot: !!cue?.open,
  };
  const secondary: PadState = {
    label: move?.ground ?? 'BOOST',
    detail: move && canBank(bank, time) ? move.crash : rightDetail(bank, time),
    icon: move ? 'special' : 'boost',
    disabled: !canBank(bank, time),
    hot: canBank(bank, time),
  };
  return { primary, secondary };
}
