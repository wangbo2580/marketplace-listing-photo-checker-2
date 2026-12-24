import { copyFileSync } from "node:fs";
// The local-only batch workspace loads no external scripts or session recording.
copyFileSync("node_modules/fflate/umd/index.js", "dist/batch/zip.js");
copyFileSync("node_modules/fflate/LICENSE", "dist/batch/fflate-LICENSE.txt");
