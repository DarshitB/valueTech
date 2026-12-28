const FILLER_WORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "is",
  "are",
  "and",
  "or",
  "in",
  "on",
  "at",
  "to",
  "for",
  "by",
  "from",
  "with",
]);

function splitWords(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function usefulPlaceWords(place) {
  const seen = new Set();
  const words = [];
  for (const word of splitWords(place)) {
    if (FILLER_WORDS.has(word) || seen.has(word)) continue;
    seen.add(word);
    words.push(word);
  }
  return words;
}

function locationMatchText(location) {
  if (!location || location.inactive) return "";
  if (location.area_id) {
    return `${location.city_name || ""} ${location.area_name || ""}`;
  }
  return location.city_name || "";
}

function scoreLocation(placeWords, location) {
  if (!placeWords.length) return 0;
  const locationWords = new Set(splitWords(locationMatchText(location)));
  if (!locationWords.size) return 0;
  let score = 0;
  for (const word of placeWords) {
    if (locationWords.has(word)) score += 1;
  }
  return score;
}

function locationLabel(location) {
  if (!location) return "";
  if (location.label) return location.label;
  if (location.area_id) {
    return `${location.city_name || ""}, ${location.area_name || ""}`;
  }
  return location.city_name || "";
}

// Areas whose full name is in the place. If the place also names the city of
// one of them, same-named areas in other cities are dropped.
function areasNamedInPlace(placeWords, areas) {
  const inPlace = new Set(placeWords);
  const isNamed = (text) => {
    const words = usefulPlaceWords(text);
    return words.length > 0 && words.every((word) => inPlace.has(word));
  };
  const named = (areas || []).filter((area) => isNamed(area.area_name));
  const inNamedCity = named.filter((area) => isNamed(area.city_name));
  return inNamedCity.length ? inNamedCity : named;
}

// A whole-city location covers every area of that city, so it scores like the
// best named area. Example: RAJKOT matches a place that only says KOTHRIA.
function scoreThroughArea(placeWords, location, namedAreas) {
  if (location.area_id || location.inactive) return 0;
  let score = 0;
  for (const area of namedAreas) {
    if (Number(area.city_id) !== Number(location.city_id)) continue;
    score = Math.max(score, scoreLocation(placeWords, area));
  }
  return score;
}

function bestLocationMatch(placeWords, locations, namedAreas) {
  let best = { score: 0, label: "", throughArea: false };
  for (const location of locations || []) {
    const direct = scoreLocation(placeWords, location);
    const viaArea = scoreThroughArea(placeWords, location, namedAreas);
    const score = Math.max(direct, viaArea);
    const throughArea = viaArea > direct;
    if (
      score > best.score ||
      (score > 0 && score === best.score && best.throughArea && !throughArea)
    ) {
      best = { score, label: locationLabel(location), throughArea };
    }
  }
  return best;
}

// areas: known active areas, [{ area_id, area_name, city_id, city_name }]
function rankVerifierSuggestions(place, verifiers, areas = []) {
  const placeText = String(place || "").trim();
  if (!placeText) {
    return {
      message: "No place of inspection set to this order",
      verifiers: [],
    };
  }

  const placeWords = usefulPlaceWords(placeText);
  if (!placeWords.length) {
    return { message: "No matching verifier", verifiers: [] };
  }

  const namedAreas = areasNamedInPlace(placeWords, areas);
  const ranked = [];
  for (const verifier of verifiers || []) {
    const best = bestLocationMatch(placeWords, verifier.locations, namedAreas);
    if (best.score < 1) continue;
    ranked.push({
      id: verifier.id,
      name: verifier.name,
      match_score: best.score,
      matched_location: best.label,
      throughArea: best.throughArea,
    });
  }

  ranked.sort((a, b) => {
    if (b.match_score !== a.match_score) return b.match_score - a.match_score;
    // Same score: a direct match comes before a whole city found by area name.
    if (a.throughArea !== b.throughArea) return a.throughArea ? 1 : -1;
    const nameCompare = String(a.name || "").localeCompare(String(b.name || ""), undefined, {
      sensitivity: "base",
    });
    if (nameCompare !== 0) return nameCompare;
    return Number(a.id) - Number(b.id);
  });

  if (!ranked.length) {
    return { message: "No matching verifier", verifiers: [] };
  }
  return {
    message: null,
    verifiers: ranked.map(({ throughArea, ...verifier }) => verifier),
  };
}

module.exports = {
  usefulPlaceWords,
  rankVerifierSuggestions,
};
