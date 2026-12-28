import { walk } from "./walk.ts";

// Longer than Pi waits for what a prompt needs (10 s), as a real orb takes.
process.env.ORBS_SLOW = "12";
walk("desktop");
