import { notFound } from "next/navigation";

/** Any path no screen claims renders the 404 inside the shell (app/(app)/not-found.tsx), so navigation stays. */
export default function Missing(): never {
  notFound();
}
