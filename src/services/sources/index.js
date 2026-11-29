
import sampleNigeriaSource from "./sampleNigeria.source.js";
import { getJoobleSource } from "./jooble.source.js";
import { getHimalayasSource } from "./himalayas.source.js";

// Return the opportunity source adapters enabled for this environment.
export const getOpportunitySources = () => {
  const nodeEnvironment = process.env.NODE_ENV;

  // Treat an unset NODE_ENV as local development.
  const isDevelopment =
    !nodeEnvironment ||
    nodeEnvironment === "development";

  const sampleSourceEnabled =
    process.env.OPPORTUNITY_SAMPLE_SOURCE === "true";

  const sources = [];

  // Demonstration data must never be enabled in production.
  if (isDevelopment && sampleSourceEnabled) {
    sources.push(sampleNigeriaSource);
  }

  // Jooble is enabled only when JOOBLE_API_KEY_NG is set.
  const joobleSource = getJoobleSource();

  if (joobleSource) {
    sources.push(joobleSource);
  }

  // Himalayas is enabled only when HIMALAYAS_ENABLED=true.
  const himalayasSource = getHimalayasSource();

  if (himalayasSource) {
    sources.push(himalayasSource);
  }

  // Register other real external provider adapters here when
  // implemented.
  //
  // Example:
  // sources.push(adzunaSource);
  // sources.push(remotiveSource);

  return sources;
};
