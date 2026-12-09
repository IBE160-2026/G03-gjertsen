// Hver e2e-kjøring starter fra seed-dataen.
import { rmSync } from "node:fs";

export default function globalSetup() {
  rmSync("data/e2e-runtime", { recursive: true, force: true });
}
