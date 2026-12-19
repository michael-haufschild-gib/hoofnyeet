// Replays read recorded poses. A full Rapier world snapshot is never part
// of a save or film. Keep the pipeline constructor and destructor because
// every World allocates and frees it even when no snapshots are taken.
import { readFile, writeFile } from 'node:fs/promises';
import binaryen from 'binaryen';

const [, , input, output] = process.argv;
const engine = binaryen.readBinary(await readFile(input));
try {
  // Match the feature probe. Only memory.copy and memory.fill are needed.
  const { NontrappingFPToInt, BulkMemoryOpt, SignExt } = binaryen.Features;
  engine.setFeatures(NontrappingFPToInt | BulkMemoryOpt | SignExt);
  engine.removeExport('rawserializationpipeline_serializeAll');
  engine.removeExport('rawserializationpipeline_deserializeAll');
  engine.runPasses(['remove-unused-module-elements']);
  if (!engine.validate()) throw new Error('Invalid Rapier game module.');
  await writeFile(output, engine.emitBinary());
} finally {
  engine.dispose();
}
