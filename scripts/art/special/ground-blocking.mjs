// Stage marks in Buttercup's coordinates, first contact and return blow.
// Her face can be nearly three times as wide in the pull-back. Play the
// dominant hand off her left cheek or below her chin, leaving the audience
// a clear view of the wince. The lobster fight and boxing bout straddle her.
const marks = {
  3: [-62, 12, -48, 17], // feed end of the mincer
  6: [-48, 6, -31, 26], // cavity grabs the tongue
  9: [-16, 5, -4, 14], // side mallets
  12: [-58, 18, -51, 16], // keep the clerk's teeth out of the shredder
  15: [-27, 16, -10, 19],
  18: [-68, 13, -52, 11],
  21: [0, 19, -12, 32],
  24: [-12, 27, 5, 21],
  27: [10, 0, -2, 7],
  30: [-46, 33, -27, 19],
  33: [12, 17, 13, 16],
  36: [-56, 28, -54, 22],
  39: [-39, 14, -56, 28],
  42: [-12, 14, -23, 10],
  45: [-15, 11, -4, 23],
  48: [-26, 21, -43, 29],
  51: [-14, 20, -24, 20],
  54: [-68, 18, -62, 14],
  58: [-6, 28, -2, 26],
  59: [-9, 15, 10, 19],
  60: [-67, 21, -38, 12],
  63: [-25, 16, -37, 8],
  66: [-51, 25, -63, 33],
  69: [-36, 9, -10, 22],
  72: [-61, 19, -54, 24],
  75: [-74, 11, -87, 13],
  78: [-37, 6, -43, 19],
};

export function groundMarks(cue) {
  const [x, y, xx, yy] = marks[cue.move];
  const at = (ms, x, y) => ({ time: ms / 1000, x, y: -y });
  return {
    translate: [
      at(0, x, y),
      at(cue.hit, x, y),
      at(cue.kick, xx, yy),
      at(cue.kick + 110, xx, yy),
    ],
  };
}
