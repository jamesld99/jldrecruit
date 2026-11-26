import { getVacancies, londonDateString } from "../src/lib/vacancies.ts";
import {
  createGoogleIndexingTransport,
  createIndexNowTransport,
  fetchCanonicalLive,
  googleIndexingEnabled,
  indexNowEnabled,
  runDiscoveryCycle,
} from "../src/lib/discovery.ts";

const ledgerPath = process.env.DISCOVERY_LEDGER_PATH;
if (!ledgerPath) {
  console.log("Discovery ledger path is not set. Nothing was sent.");
  process.exit(0);
}

const indexNowKey = process.env.INDEXNOW_KEY;
const googleToken = process.env.GOOGLE_INDEXING_ACCESS_TOKEN;
const allowSend = indexNowEnabled() || googleIndexingEnabled();

const cycle = await runDiscoveryCycle({
  vacancies: getVacancies(),
  today: londonDateString(),
  ledgerPath,
  allowSend,
  fetchLive: fetchCanonicalLive,
  indexNow: indexNowEnabled() && indexNowKey ? createIndexNowTransport() : undefined,
  google: googleIndexingEnabled() && googleToken ? createGoogleIndexingTransport(googleToken) : undefined,
  indexNowKey,
});

console.log(
  JSON.stringify({
    baselined: cycle.baselined,
    planned: cycle.plan.indexNow.urlList.length,
    attempted: cycle.attempted,
    sent: cycle.sent,
  })
);
