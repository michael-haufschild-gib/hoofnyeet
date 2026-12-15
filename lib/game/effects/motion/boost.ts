import {
  boostPower,
  boostSpan,
  type Boost,
} from '../../catalogue/encores/banking';
import { smoothStep } from '../../weather/clock';

/** Project a paid receipt into logical display pixels. The same quote drives
 * the motor and sound. Only the drawn distance changes under GPU pressure. */
export function jetPose(
  boost: Boost,
  age: number,
  room: number,
  density: number,
  still: boolean,
) {
  const left = boostSpan(boost.points) - age;
  if (age < 0 || left <= 0 || room < 16) return;
  const power = boostPower(boost.points);
  const rise = still ? 1 : 0.44 + 0.56 * smoothStep(0, 0.097, age);
  const fall = still ? 1 : 1 - smoothStep(-0.16, 0, -left);
  const size = still ? 0.63 : 0.62 + 0.38 * density;
  const height = (109 + 92 * power) * size;
  const reach = Math.min(room + 32, height * (2.03 + 1.19 * power));
  const length = reach * rise * (0.65 + 0.35 * fall);
  return {
    clock: still ? 0 : age,
    alpha: still ? 0.73 : fall,
    power,
    height: Math.min(height, length / 1.66),
    length,
  };
}
