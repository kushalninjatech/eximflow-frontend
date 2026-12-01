import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

configure({ asyncUtilTimeout: 5_000 });

// No `globals: true`, so Testing Library can't register its own cleanup.
afterEach(cleanup);

// jsdom has no layout APIs.
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
