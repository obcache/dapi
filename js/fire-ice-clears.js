// fire-ice-clears.js
// Node 18+
// Usage:
//   BUNGIE_API_KEY=xxx BUNGIE_NAME="YourName" BUNGIE_CODE=1234 node fire-ice-clears.js
//
// Optional:
//   SINCE=2025-12-01 MAX_PAGES=50 node fire-ice-clears.js

const API_KEY = <api key>;
  const DISPLAY_NAME = <display name>;
    const DISPLAY_CODE = <bungie 4 digit code>;
    const SINCE = new Date(process.env.SINCE || "2025-12-01T00:00:00Z");
    const MAX_PAGES = Number(process.env.MAX_PAGES || 50);

    const BASE = "https://www.bungie.net/Platform";
    const ALL_MEMBERSHIPS = -1;

    if (!API_KEY || !DISPLAY_NAME || !DISPLAY_CODE) {
      console.error("Missing BUNGIE_API_KEY, BUNGIE_NAME, or BUNGIE_CODE");
    process.exit(1);
}

    async function api(path, options = { }) {
  const res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
      "X-API-Key": API_KEY,
    "Content-Type": "application/json",
    ...(options.headers || { }),
    },
  });

    if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${await res.text()}`);

    const json = await res.json();
    if (json.ErrorCode && json.ErrorCode !== 1) {
    throw new Error(`${json.ErrorStatus}: ${json.Message}`);
  }
    return json.Response;
}

    function normalizeName(s = "") {
  return s.toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

    function isFireIceName(name) {
  const n = normalizeName(name);
    return n === "fire and ice" || n.includes("fire and ice");
}

    const definitionCache = new Map();

    async function getActivityName(hash) {
  if (!hash) return "";
    if (definitionCache.has(hash)) return definitionCache.get(hash);

    try {
    const def = await api(`/Destiny2/Manifest/DestinyActivityDefinition/${hash}/`);
    const name = def?.displayProperties?.name || "";
    definitionCache.set(hash, name);
    return name;
  } catch {
      definitionCache.set(hash, "");
    return "";
  }
}

    async function main() {
  const memberships = await api(
    `/Destiny2/SearchDestinyPlayerByBungieName/${ALL_MEMBERSHIPS}/`,
    {
      method: "POST",
    body: JSON.stringify({
      displayName: DISPLAY_NAME,
    displayNameCode: DISPLAY_CODE,
      }),
    }
    );

    if (!memberships?.length) throw new Error("No Destiny membership found.");

    const member = memberships[0];
    const membershipType = member.membershipType;
    const membershipId = member.membershipId;

    const profile = await api(
    `/Destiny2/${membershipType}/Profile/${membershipId}/?components=200`
    );

    const characterIds = Object.keys(profile?.characters?.data || { });
    console.log(`Found ${characterIds.length} character(s). Scanning activity history...`);

    const matches = [];
    const seenInstances = new Set();

    for (const characterId of characterIds) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const history = await api(
    `/Destiny2/${membershipType}/Account/${membershipId}/Character/${characterId}/Stats/Activities/?count=250&page=${page}`
    );

    const activities = history?.activities || [];
    if (!activities.length) break;

    let pageIsOlderThanSince = false;

    for (const a of activities) {
        const period = new Date(a.period);
    if (period < SINCE) {
      pageIsOlderThanSince = true;
    continue;
        }

    const details = a.activityDetails || { };
    const hash = details.referenceId || details.directorActivityHash;
    const name = await getActivityName(hash);

    if (!isFireIceName(name)) continue;

    const instanceId = details.instanceId;
    if (instanceId && seenInstances.has(instanceId)) continue;
    if (instanceId) seenInstances.add(instanceId);

    const completed = Number(a.values?.completed?.basic?.value || 0) === 1;

    matches.push({
      period: a.period,
    characterId,
    instanceId,
    hash,
    name,
    completed,
        });
      }

    if (pageIsOlderThanSince) break;
    }
  }

  const clears = matches.filter(m => m.completed).length;

    console.log("\nFire & Ice results");
    console.log("==================");
    console.log(`Clears:   ${clears}`);
    console.log(`Attempts: ${matches.length}`);
    console.log(`Hashes:   ${[...new Set(matches.map(m => m.hash))].join(", ") || "none found"}`);

    console.log("\nMatched runs:");
  for (const m of matches.sort((a, b) => new Date(b.period) - new Date(a.period))) {
      console.log(`${m.completed ? "CLEAR" : "NO CLEAR"} | ${m.period} | ${m.name} | hash=${m.hash} | pgcr=${m.instanceId}`);
  }
}

main().catch(err => {
      console.error(err);
    process.exit(1);
});