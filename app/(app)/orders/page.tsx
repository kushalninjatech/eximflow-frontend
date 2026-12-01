import { permanentRedirect } from "next/navigation";

/** The old Orders board is the Sell pipeline now (SAL-01); links and bookmarks to /orders land there. */
export default function Page(): never {
  permanentRedirect("/sales");
}
