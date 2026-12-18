// Only customer statements and answers to pending questions belong in the
// brief. Asking about a workout or trainer must not add it as a requirement.
export type GymBrief = {
  audience?: "members" | "owners" | "both" | "trainers";
  workout?: boolean;
  expiry?: boolean;
  updates?: boolean;
  events?: boolean;
  ai?: boolean;
  personal?: boolean;
  review?: boolean;
  classes?: boolean;
  payments?: boolean;
  attendance?: boolean;
  progress?: boolean;
};

export function gymSummary(brief: GymBrief) {
  const labels = {
    members: "జిమ్‌కి వచ్చేవాళ్లు",
    owners: "జిమ్ నిర్వాహకులు",
    both: "జిమ్‌కి వచ్చేవాళ్లు, నిర్వాహకులు",
    trainers: "ట్రైనర్లు",
  };
  return [
    "జిమ్ యాప్",
    brief.audience && labels[brief.audience],
    brief.ai ? "ఏఐ వర్కౌట్ ప్లాన్లు" : brief.workout && "వర్కౌట్లు",
    brief.personal && "వ్యక్తిగత లక్ష్యాల ప్రకారం ప్లాన్లు",
    brief.review && "ట్రైనర్ సమీక్ష",
    brief.expiry && "మెంబర్‌షిప్ గడువు",
    brief.updates && "అప్‌డేట్స్",
    brief.events && "ఈవెంట్స్",
    brief.classes && "క్లాస్‌లు",
    brief.payments && "ఫీజులు",
    brief.attendance && "అటెండెన్స్",
    brief.progress && "వర్కౌట్ ప్రోగ్రెస్",
  ]
    .filter(Boolean)
    .join(" · ");
}

export const workoutWords = /వర్క్?\s*అవుట్|వర్కౌట్|ఎక్సర్|వ్యాయామ|work\s*out|exercise/u;
const expiryWords =
  /గడువు|ఎక్స్?\s*ప(?:ై|ె)?ర|ఎక్స్?\s*పయ|రెన్యూ|expir|renew|మెంబర్\s*షిప్.*(?:ఎప్పుడు|ఎంత కాలం)|membership.*(?:end|date)/u;
const newsWords = /అప్\s*డేట్|అప్డేట్|\bupdates?\b/u;
const eventWords = /ఈవెంట్|ఇవెంట్|\bevents?\b/u;
const aiWords = /ఏ\s*ఐ|ఎ\s*ఐ|ఏయి\s*ఐ|\ba\s*i\b|artificial intelligence/u;
const negative = /వద్దు|కాదు|అక్కర్లేదు|అవసరం లేదు|\b(?:vaddu|kaadu|not|no)\b/u;

export function asksPlanSource(last?: string) {
  return (
    last === "workoutPlan" ||
    last === "gymOverview" ||
    last === "gymWorkoutExpiry" ||
    last === "gymWorkoutNews"
  );
}

export function gymFeatures(
  text: string,
  last: string | undefined,
  brief: GymBrief,
  yes: boolean,
  no: boolean,
) {
  const workout = workoutWords.test(text);
  const expiry = expiryWords.test(text);
  const updates = newsWords.test(text) || eventWords.test(text);
  const ai = aiWords.test(text);
  const rejected = no || negative.test(text);
  const pendingPlan = asksPlanSource(last) || last === "gymMembers";
  if (
    rejected &&
    (last === "aiReview" || last === "personalPlan") &&
    !ai &&
    !workout
  ) {
    brief.review = false;
    return "reviewDeclined";
  }
  if (rejected && (ai || workout || expiry || updates)) {
    if (ai || workout) {
      brief.ai = brief.personal = brief.review = false;
      if (workout) brief.workout = false;
    }
    if (expiry) brief.expiry = false;
    if (newsWords.test(text)) brief.updates = false;
    if (eventWords.test(text)) brief.events = false;
    return "gymFeature";
  }
  if (workout || (yes && last === "gymMembers")) brief.workout = true;
  if (expiry) brief.expiry = true;
  if (newsWords.test(text)) brief.updates = true;
  if (eventWords.test(text)) brief.events = true;
  if (ai || (last === "aiChoice" && workout)) {
    if (!brief.workout && !pendingPlan && last !== "aiPlan") return "aiChoice";
    brief.ai = brief.workout = true;
    if (last === "aiReview") return "noted";
    return last === "aiPlan" ? "aiReview" : "aiPlan";
  }
  if (last === "aiPlan" && rejected) {
    brief.personal = false;
    return "aiReview";
  }
  if (workout && expiry && updates) return "gymOverview";
  if (workout && expiry) return "gymWorkoutExpiry";
  if (workout && updates) return "gymWorkoutNews";
  if (expiry && updates) return "gymExpiryNews";
  if (expiry) return "gymExpiry";
  if (updates) return "gymNews";
  if (!yes || rejected || workout) return;
  if (last === "aiPlan") {
    brief.personal = true;
    return "personalPlan";
  }
  if (last === "aiReview" || last === "personalPlan") {
    brief.review = true;
    return "reviewAccepted";
  }
  if (last === "reviewAccepted" || last === "reviewDeclined") return "noted";
}
