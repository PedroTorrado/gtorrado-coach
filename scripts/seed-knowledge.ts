import { seedFromDisk } from "../lib/knowledge";

seedFromDisk()
  .then((l) => { console.log(l.length ? `Loaded: ${l.join(", ")}` : "Nothing changed."); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
