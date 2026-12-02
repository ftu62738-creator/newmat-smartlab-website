import { useAppInfo } from "@lark-apaas/client-toolkit-lite";

/** Keep platform metadata while the showcase is rendered in index.html. */
export default function ShowcasePage() {
  useAppInfo();
  return null;
}
