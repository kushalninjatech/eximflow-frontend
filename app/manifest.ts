import type { MetadataRoute } from "next";

/** PWA manifest (plan §8): installable, opens on Operations, with shortcuts to the phone-first screens. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "EximFlow",
    short_name: "EximFlow",
    description: "Run your trade back office with AI, with a person approving anything that leaves the company.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f4f4f1",
    theme_color: "#f4f4f1",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Approvals", short_name: "Approvals", url: "/approvals", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Shipments", short_name: "Shipments", url: "/shipments", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Inbox", short_name: "Inbox", url: "/inbox", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My tasks", short_name: "Tasks", url: "/tasks", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
