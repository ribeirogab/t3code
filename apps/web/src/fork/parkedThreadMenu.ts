import type { ScopedThreadRef } from "@t3tools/contracts";

import { setThreadParked } from "./parkedThreadActions";

export { readThreadParked } from "./parkedThreadActions";

export async function runParkedThreadMenuAction(
  threadRef: ScopedThreadRef,
  action: string,
): Promise<boolean> {
  if (action !== "park" && action !== "unpark") return false;
  await setThreadParked(threadRef, action === "park");
  return true;
}
