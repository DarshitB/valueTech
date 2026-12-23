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

function bestLocationMatch(placeWords, locations) {
  let best = { score: 0, label: "" };
  for (const location of locations || []) {
    const score = scoreLocation(placeWords, location);
    if (score > best.score) {
      best = { score, label: locationLabel(location) };
    }
  }
  return best;
}

function rankVerifierSuggestions(place, verifiers) {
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

  const ranked = [];
  for (const verifier of verifiers || []) {
    const best = bestLocationMatch(placeWords, verifier.locations);
    if (best.score < 1) continue;
    ranked.push({
      id: verifier.id,
      name: verifier.name,
      match_score: best.score,
      matched_location: best.label,
    });
  }

  ranked.sort((a, b) => {
    if (b.match_score !== a.match_score) return b.match_score - a.match_score;
    const nameCompare = String(a.name || "").localeCompare(String(b.name || ""), undefined, {
      sensitivity: "base",
    });
    if (nameCompare !== 0) return nameCompare;
    return Number(a.id) - Number(b.id);
  });

  if (!ranked.length) {
    return { message: "No matching verifier", verifiers: [] };
  }
  return { message: null, verifiers: ranked };
}

module.exports = {
  usefulPlaceWords,
  rankVerifierSuggestions,
};
