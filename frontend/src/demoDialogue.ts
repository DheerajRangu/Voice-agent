import {
  asksPlanSource,
  gymFeatures,
  workoutWords,
  type GymBrief,
} from "./demoGym.ts";
import te from "./teluguDemo.json" with { type: "json" };

const replies = {
  help: ["What can I help you with?", te.help, "मैं आपकी क्या मदद करूँ?"],
  scope: [
    "I can help narrow down what you need for a website or app. Which interests you?",
    te.scope,
    "मैं वेबसाइट या ऐप की ज़रूरत समझने में मदद कर सकती हूँ। आपको क्या चाहिए?",
  ],
  clarify: [
    "I didn’t catch that. Could you put it another way?",
    te.clarify,
    "बात समझ नहीं आई। थोड़ा अलग तरह से बताएँगे?",
  ],
  water: [
    "You mentioned water. What would you like to know about it?",
    te.water,
    "आपने पानी कहा। उसके बारे में क्या जानना चाहते हैं?",
  ],
  correct: [
    "Yes, I meant our company’s team. Would you like to speak with them?",
    te.correct,
    "जी, मेरा मतलब हमारी कंपनी की टीम से था। उनसे बात करना चाहेंगे?",
  ],
  human: [
    "You’d like to speak with our team. I can’t transfer calls in this demo.",
    te.human,
    "आप हमारी टीम से बात करना चाहते हैं। इस डेमो में कॉल नहीं जोड़ सकती।",
  ],
  again: [
    "I understand. Only the assistant is available here, and no message has been sent.",
    te.again,
    "जी, समझ गई। यहाँ सिर्फ़ मैं जवाब दे सकती हूँ। कोई संदेश नहीं भेजा गया है।",
  ],
  decline: [
    "Okay, we can leave that there.",
    te.decline,
    "ठीक है, इसे यहीं छोड़ते हैं।",
  ],
  site: [
    "What should customers be able to do on your website?",
    te.site,
    "ग्राहक आपकी वेबसाइट पर क्या कर सकें?",
  ],
  app: ["Who will use your app?", te.app, "आपका ऐप कौन इस्तेमाल करेगा?"],
  cost: [
    "I can’t quote a price here. Would you like to speak with our team?",
    te.cost,
    "यहाँ कीमत नहीं बता सकती। हमारी टीम से बात करना चाहेंगे?",
  ],
  meeting: [
    "I can’t book meetings in this demo. Would you like to speak with our team?",
    te.meeting,
    "इस डेमो में मीटिंग बुक नहीं कर सकती। हमारी टीम से बात करना चाहेंगे?",
  ],
  limit: [
    "This demo has a short script. For open questions, sign in and choose Local AI.",
    te.limit,
    "यह छोटा डेमो है। दूसरे सवालों के लिए साइन इन करके लोकल एआई चुनें।",
  ],
  purpose: [
    "I’m calling to see if your business needs a website or app.",
    te.purpose,
    "मैं जानना चाहती थी कि आपके कारोबार के लिए वेबसाइट या ऐप चाहिए क्या?",
  ],
  choose: [
    "Would you like a website or an app?",
    te.choose,
    "आपको वेबसाइट चाहिए या ऐप?",
  ],
  capabilities: [
    "I can answer some questions about websites and apps in this demo.",
    te.capabilities,
    "इस डेमो में मैं वेबसाइट और ऐप के बारे में कुछ सवालों के जवाब दे सकती हूँ।",
  ],
  outside: [
    "That’s outside this demo. Do you have a question about websites or apps?",
    te.outside,
    "यह विषय इस डेमो से बाहर है। वेबसाइट या ऐप के बारे में कुछ पूछना चाहेंगे?",
  ],
  example: [
    "For example, we can discuss what customers need to place an order online.",
    te.example,
    "मिसाल के लिए, हम ऑनलाइन ऑर्डर लेने के बारे में बात कर सकते हैं।",
  ],
  orders: [
    "Would you like a WhatsApp notification for each order?",
    te.orders,
    "हर ऑर्डर की सूचना व्हाट्सऐप पर चाहिए?",
  ],
  catalog: [
    "Would a product catalog be enough?",
    te.catalog,
    "क्या सिर्फ़ प्रोडक्ट दिखाना काफ़ी होगा?",
  ],
  topic: [
    "What would you like to discuss?",
    te.topic,
    "आप किस बारे में बात करना चाहेंगे?",
  ],
};
type SharedKey = keyof typeof replies;
type Key = Exclude<keyof typeof te, "Ananya" | "Arjun" | "Meera">;

const application =
  /\b(?:apps?|application|aplication)\b|యాప్|ఆప్|అప్లికేష|అప్లికెష|ఆప్లికేష|ऐप|एप्लिकेशन/u;
const website = /website|వెబ్|वेबसाइट/u;
const gym = /జిమ్|జిం(?:కు|లో|\s|$)|జిమ్ము|ఫిట్\s*నెస్|\b(?:gym|fitness)\b/u;
const correction =
  /(?:అలా|అట్లా|అది|ఇలా|అటు|నేనన్నది|నేను చెప్పింది)\s*కా[దధ]|తప్పుగా అర్థం|అర్థం కాలేదా|(?:ala|atla|adi) ka(?:adu|du)|not what i (?:meant|said)|you misunderstood/u;

// A reply key records what the assistant asked. Use the current project only,
// so a new website enquiry does not inherit a gym's members or requirements.
function projectReply(
  text: string,
  past: readonly Key[],
  yes: boolean,
  no: boolean,
  brief: GymBrief,
): Key | undefined {
  const last = past.at(-1);
  const history = past.slice(
    Math.max(
      past.lastIndexOf("site"),
      past.lastIndexOf("appDone"),
      past.lastIndexOf("decline"),
    ) + 1,
  );
  const appNow = application.test(text);
  const gymNow = gym.test(text);
  const gymActive = history.some(
    (key) =>
      key.startsWith("gym") ||
      [
        "trainerPlan",
        "selfPlan",
        "workoutPlan",
        "ownerTasks",
        "aiChoice",
        "aiPlan",
        "aiReview",
        "personalPlan",
      ].includes(key),
  );
  const active =
    gymActive ||
    history.some((key) =>
      [
        "app",
        "appGoal",
        "appAudience",
        "appPriority",
        "appDetails",
        "appExample",
        "payments",
        "classes",
        "attendance",
        "billing",
        "reminders",
      ].includes(key),
    );
  const choose = (...keys: Key[]) =>
    keys.find((key) => !history.includes(key)) ??
    (last === "listen" ? "question" : "listen");
  const member =
    /మెంబర్(?!\s*షిప్)|సభ్యు|(?:చేసే|వచ్చే|వెళ్ళే|వెళ్లే)\s*(?:వా|టో|టొ|ఓళ)|చేసుకో|కస్టమర్|యూజర్|\b(?:members?|customers?|gym goers?|users?|clients?)\b|(?:chese|vache|velle)\s*(?:va|to)/u.test(
      text,
    );
  const owner = /నడిపే|ఓనర్|యజమాని|నిర్వాహక|మేనేజర్|\b(?:owner|manager|admin)s?\b/u.test(
    text,
  );
  const trainer = /ట్రైనర్|కోచ్|\b(?:trainers?|coach)\b/u.test(text);
  const both = /ఇద్దర|రెండు వర్గ|\b(?:both|iddar\w*)\b/u.test(text);
  const workout = workoutWords.test(text);
  const revised = correction.test(text) || /కాదు|kaadu|\binstead\b/u.test(text);
  if (website.test(text) && !/వెబ్\S* కాదు|website (?:kaadu|kadu)/u.test(text))
    return;
  if (no && !revised && (!active || appNow || /మాట్లాడను/u.test(text))) return;
  // A passing mention of the gym isn't a request to build an app.
  if (!active && !appNow) return;
  const fitness = gymNow || gymActive || (active && (trainer || workout));

  // Explicit details outrank a leading "yes" and answer the pending question
  // even when the customer gives several requirements in one utterance.
  if (
    active &&
    /^(?:అంతే|ఇంకేం లేదు|ఇంకేమీ లేదు|చాలు|that's all|anthe|inka em ledu)(?: అండి)?$/u.test(
      text,
    )
  )
    return "appDone";
  if (
    fitness &&
    /(?:ట్రైనర్|trainer|owner|ఓనర్)\S* (?:కాదు|kaadu)/u.test(text) &&
    member
  )
    return "gymMembers";
  if (
    fitness &&
    /(?:మెంబర్|member)\S* (?:కాదు|kaadu)/u.test(text) &&
    (trainer || owner)
  )
    return trainer ? "gymTrainer" : "gymOwner";
  const attendance = /అటెండెన్స్|హాజరు|attendance|check[ -]?in/u.test(text);
  const payments = /ఫీజు|ఫీస్|చెల్లింప|పేమెంట్|\b(?:fees?|payments?|renewals?)\b/u.test(
    text,
  );
  const classes = /క్లాస్|స్లాట్|\b(?:classes|class|slots?)\b/u.test(text);
  const progress = /ప్రోగ్రెస్|ప్రగతి|progress|సెట్లు|reps/u.test(text);
  if (fitness) {
    const include = !no && !revised;
    if (attendance) brief.attendance = include;
    if (payments) brief.payments = include;
    if (classes) brief.classes = include;
    if (progress) brief.progress = include;
    if (!include && (attendance || payments || classes || progress))
      return "otherFeature";
    const feature = gymFeatures(text, last, brief, yes, no);
    if (feature) return feature === last ? "noted" : feature;
  }
  if (last === "payments" || last === "ownerTasks") {
    if (/రిమైండ|మెసేజ్|గుర్తు|remind|message/u.test(text)) return "reminders";
    if (/ఆన్\s*లైన్|కట్ట|పే\s*మెంట్|online|pay/u.test(text)) return "billing";
  }
  if (attendance) return choose("attendance", "appDetails");
  if (payments) return choose("payments", "reminders", "billing");
  if (classes) return choose("classes", "appDetails");
  if (fitness) {
    if (progress) return choose("progress", "appDetails");
    if (
      asksPlanSource(last) &&
      /వాళ్ళే|వాళ్లే|సొంతంగా|themselves|self|valle/u.test(text)
    )
      return "selfPlan";
    if (trainer && (workout || asksPlanSource(last)))
      return choose("trainerPlan", "progress");
    if (workout || (last === "gymMembers" && yes))
      return choose("workoutPlan", "progress");
    if (both || (owner && member)) return choose("gymBoth", "gymFeature");
    if (owner) return choose("gymOwner", "ownerTasks");
    if (trainer) return choose("gymTrainer", "trainerPlan");
    if (member) return choose("gymMembers", "gymFeature", "gymExample");
    if (last === "gymTrainer" && yes) return "trainerPlan";
    if (last === "gymOwner" && yes) return "ownerTasks";
    if (last === "trainerPlan" && yes) return "progress";
  }
  if (correction.test(text)) return last === "repair" ? "listen" : "repair";
  if ((no && !revised) || (active && revised && !appNow)) {
    if (last === "nextFeature") return "appDone";
    if (last === "gymMembers") return "gymFeature";
    return choose("otherFeature", "listen");
  }
  if (fitness && (gymNow || appNow)) {
    if (
      history.some((key) =>
        ["gymMembers", "gymOwner", "gymTrainer", "gymBoth"].includes(key),
      )
    )
      return choose("appGoal", "appPriority", "appExample");
    if (/ఉదాహరణ|example/u.test(text)) return "gymExample";
    return choose(
      "gymAudience",
      "gymChoice",
      "appGoal",
      "gymExample",
      "gymSummary",
    );
  }
  if (appNow) return choose("app", "appGoal", "appExample");
  if (!active) return;
  if (/ఉదాహరణ|example/u.test(text)) return fitness ? "gymExample" : "appExample";
  if (
    /ఎలా|ఏమిటి|ఎందుకు|ఎక్కడ|ఎవరు|ఎప్పుడు|ఏంటి|చేస్తారు|\b(?:how|what|when|where|why|who)\b/u.test(
      text,
    )
  )
    return "outside";
  if (last === "app" && !yes) return choose("appAudience", "appPriority");
  if (last === "gymAudience" && !yes) return choose("appGoal", "gymChoice");
  if (yes && last === "nextFeature") return "listen";
  if (yes && last === "gymChoice") return "gymFeature";
  if (yes) return choose("nextFeature", "listen");
  if (last === "repair" || last === "otherFeature")
    return choose("appDetails", "appExample");
  if (last === "appAudience" || last === "appGoal" || last === "gymFeature")
    return choose("appDetails", "appPriority");
  if (last === "appDetails" || last === "appPriority")
    return choose("nextFeature", "listen");
}

export function demoReply(
  input: string,
  language: number,
  past: readonly Key[],
  previous?: GymBrief,
): { key: Key; text: string; brief?: GymBrief } {
  const text = input
    .normalize("NFC")
    .replace(/[\u200c\u200d]/gu, "")
    .replace(/[.,!?।…]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
  const last = past.at(-1);
  const offered = last === "correct" || last === "cost" || last === "meeting";
  const accepted = last === "human" || last === "again";
  const yes =
    /^(yes|yeah|sure|ok|okay|avunu|avunandi|sare|అవును|అవునండి|సరే|हाँ|हां|जी)(\s|$)/u.test(
      text,
    );
  const suggestionAccepted =
    language === 1 &&
    /(?:ఉంటే|అయితే|ఇస్తే|చేస్తే) బా(?:గుం|వుం)ట|అలాగే కానివ్వండి|(?:unte|aithe) ba(?:gu|vu)nt|sounds good/u.test(
      text,
    );
  const goAhead =
    /^(?:(?:ఆ+|హా+|అవును|సరే|ఓకే|అండి|సార్|మేడమ్|haa+|aa+|sare|ok|okay|yes|sir|ji|हाँ|जी) )*(?:చెప్పండి|చెప్పండి అండి|చెప్పు|మాట్లాడండి|మాట్లాడ(?:దాం|దాము|వచ్చు|ొచ్చు|వచ్చండి|వచ్చప్పండి|వచ్చుచెప్పండి|చ్చు)|matlaa?da?va?cchu|matlaa?da?vachu|matladochu|cheppandi|chepandi|matladandi|go ahead|please continue|बोलिए|बताइए)(?: (?:చెప్పండి|మాట్లాడండి|మాట్లాడదాం|మాట్లాడదాము|మాట్లాడవచ్చు|matladadam|cheppandi|అండి|సార్|మేడమ్|matladandi|sir|please))*$/u.test(
      text,
    );
  const team =
    /\b(team|human|operator|agent|representative|person|brundam|manishi)\b|బృంద|టీమ్|టీం|మనిషి|ఏజెంట్|टीम|इंसान|एजेंट/u.test(
      text,
    );
  const speak =
    /మాట్లాడాలి|మాట్లాడాలని|మాట్లాడాలన|matladali|matladalani|बात करनी|speak|talk|connect/u.test(
      text,
    );
  const no =
    /^(no|nope|ledu|vaddu|కాదు|లేదు|వద్దు|नहीं)(\s|$)|వద్దు|మాట్లాడను|అక్కర్లేదు|నాకు అవసరం లేదు|don't want|do not want|नहीं करनी|नहीं चाहिए/u.test(
      text,
    );
  function intent(): SharedKey {
    if (
      /మీ (బృంద|టీమ్|టీం).*మా .*కాద|your team.*not mine|आपकी टीम.*मेरी नहीं/u.test(text)
    )
      return "correct";
    if (
      last === "site" &&
      language === 1 &&
      /^(?:అవును|అవునండి|సరే|కాదు|లేదు|అక్కర్లేదు|yes|no|sare|avunu|ledu)(?: (?:అండి|సార్|మేడమ్|sir))?$/u.test(
        text,
      )
    )
      return yes ? "orders" : "catalog";
    if (no) return "decline";
    if (
      /(?:అన్ని|అన్నీ) (?:ప్రశ్న|క్వశ్చ)|ప్రశ్నల(?:న్నీ|న్నిటి)|ఏ ప్రశ్నకైనా|అన్నిటికీ సమాధానం|anni (?:prashna|question)|answer (?:all|any|every)|हर सवाल|सभी सवाल/u.test(
        text,
      )
    )
      return "capabilities";
    if (
      /^(?:ఎందుకు|ఎందుకండి)(?: ఎందుకు)*$|ఎందుకు (?:కాల్|ఫోన్)|why (?:are you calling|did you call)|enduku call|क्यों कॉल/u.test(
        text,
      )
    )
      return "purpose";
    if ((offered || accepted) && (yes || speak))
      return accepted ? "again" : "human";
    if (
      team &&
      (speak ||
        yes ||
        /human|agent|operator|representative|మనిషి|ఏజెంట్|इंसान|एजेंट|కలప|connect/u.test(
          text,
        ))
    )
      return "human";
    if (team) return "correct";
    if (
      /ఏం చేస్తున్నారు|ఏం సహాయం|ఏం సాయం|ఎలా సహాయం|(?:ఎలా|ఏం|ఎలాంటి|ఏమి) (?:హెల్ప్|హెల్పు|సాయం|help|చేయగల)|హెల్ప్ చేయగల|(?:em|ela) (?:sahayam|help)|how can you help|what (help|can you do)|कैसी मदद|क्या मदद/u.test(
        text,
      )
    )
      return "scope";
    if (/^(water|వాటర్|నీళ్లు|నీరు|पानी)$/u.test(text)) return "water";
    if (/price|cost|budget|pricing|ధర|రేటు|ఎంత|कीमत|दाम/u.test(text))
      return "cost";
    if (/meeting|\bbook\b|appointment|మీటింగ్|బుక్|मीटिंग|बुक/u.test(text))
      return "meeting";
    if (website.test(text)) return "site";
    if (application.test(text)) return "app";
    if (goAhead || yes) {
      if (language === 1 && last === "help" && !past.includes("purpose"))
        return "purpose";
      if (
        last === "purpose" ||
        last === "scope" ||
        last === "outside" ||
        last === "capabilities" ||
        last === "help"
      )
        return "choose";
      if (last === "choose") return "example";
      if (goAhead || (!last && language === 1)) return "purpose";
    }
    if (yes || /^(hi|hello|hey|హాయ్|హలో|నమస్కారం|हैलो|नमस्ते)/u.test(text))
      return "help";
    // A clear question on another subject is not a recognition error.
    if (
      /ఎలా|ఏమిటి|ఎందుకు|ఎక్కడ|ఎవరు|ఎప్పుడు|ఏంటి|చేస్తారు|సమాధాన|\b(how|what|where|when|why|who|ela|enti)\b|कैसे|कहाँ|क्यों/u.test(
        text,
      )
    )
      return "outside";
    return "clarify";
  }
  const shared = intent();
  if (language === 1) {
    // Keep prices, appointments and human requests on their existing paths.
    const featureBooking =
      shared === "meeting" &&
      /క్లాస్|స్లాట్|class|slot/u.test(text) &&
      !/మీటింగ్|meeting|appointment/u.test(text);
    const projectTopic = [
      "app",
      "site",
      "help",
      "topic",
      "choose",
      "clarify",
      "outside",
      "example",
      "decline",
    ].includes(shared);
    const respond = (key: Key) => ({ key, text: te[key], brief: previous });
    if (shared === "purpose" && last === "explainPurpose")
      return respond("whyCalling");
    if (projectTopic || featureBooking || shared === "scope") {
      // Clarifications and unrelated questions are not answers to a pending
      // sales question. Preserve the customer's brief across these detours.
      if (
        /(?:^| )(?:అప్పు(?:లు|ని|ను)?|రుణం)(?: |$)|\b(?:debt|repay|loan)\b/u.test(
          text,
        ) &&
        !application.test(text)
      )
        return respond("debt");
      if (
        /పిచ్చ[ి ]|ముండా|నీ అమ్మ|వెధవ|idiot|stupid/u.test(text) &&
        !correction.test(text)
      )
        return respond(past.includes("respect") ? "pause" : "respect");
      if (
        /ఏం (?:చేస్తావ్|చేస్తావు|చేస్తారు|చేయగల)|ఏమి చేయగల|what can you do/u.test(text) ||
        shared === "scope"
      )
        return respond(previous ? "gymScope" : "scope");
      if (
        /అర్థం (?:కాలే|కా[దవ])|అర్ధం కాలే|అంటే (?:ఏంటి|ఏమిటి)|^అంటే$|అంటే ఎవరు|అంటే ఏమ|artham ka|what do you mean|meaning/u.test(
          text,
        )
      ) {
        if (/మెంబర్|సభ్యు|member/u.test(text)) return respond("defineMembers");
        if (/ఓనర్|owner|నిర్వాహక/u.test(text)) return respond("defineOwners");
        if (last === "purpose" || !last || last === "help")
          return respond("explainPurpose");
        if (last === "explainPlan" || last === "plainScope")
          return respond(previous ? "examplePlan" : "scope");
        if (previous?.ai) return respond("explainPlan");
        return respond(previous ? "gymExample" : "plainScope");
      }
      const newProject = last === "appDone" && application.test(text);
      const brief = newProject ? {} : { ...previous };
      const project = projectReply(
        text,
        past,
        yes || suggestionAccepted,
        no,
        brief,
      );
      if (project) {
        const gymEnquiry =
          (!newProject && previous) ||
          project.startsWith("gym") ||
          (gym.test(text) && application.test(text));
        if (project === "gymMembers") brief.audience = "members";
        if (project === "gymOwner") brief.audience = "owners";
        if (project === "gymTrainer") brief.audience = "trainers";
        if (project === "gymBoth") brief.audience = "both";
        return {
          key: project,
          text: te[project],
          brief: gymEnquiry ? brief : undefined,
        };
      }
    }
    if (correction.test(text) && shared === "clarify") {
      const key = last === "repair" ? "listen" : "repair";
      return respond(key);
    }
  }
  let key = shared;
  if (key === "human" && accepted) key = "again";
  if (key === last) {
    const follow: Partial<Record<SharedKey, SharedKey>> = {
      purpose: "choose",
      scope: "example",
      capabilities: "example",
      outside: "topic",
      clarify: "topic",
      help: "scope",
      choose: "example",
      again: "limit",
    };
    key = follow[key] ?? "limit";
  }
  if (["correct", "cost", "meeting"].includes(key) && (offered || accepted))
    key = "limit";

  return {
    key,
    text: replies[key][language],
    brief: shared === "site" || shared === "decline" ? undefined : previous,
  };
}
