import type { signature } from '@/lib/game/equipment/second';
import type { PadState } from '../pad';
import {
  bankCue,
  canBank,
  lastBoost,
  type Bank,
  RINGS,
} from '@/lib/game/catalogue/encores/banking';

function leftDetail(bank: Bank, time: number) {
  if (bank.state !== 'live')
    return bank.state === 'banked' ? 'Final boost' : 'Here comes the shoe';
  if (bankCue(bank, time)?.ready)
    return bank.turn + 1 + ' / ' + RINGS.count + ' · Perfect!';
  return 'Recharging';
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

/** The safe-area controls match the field through every hit and settle. */
export function bankPads(
  bank: Bank,
  time: number,
  move?: ReturnType<typeof signature>,
) {
  const cue = bankCue(bank, time);
  const primary: PadState = {
    label: cue ? 'BOUNCE' : bank.state === 'banked' ? 'FULL TILT' : 'DONE',
    detail: leftDetail(bank, time),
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
