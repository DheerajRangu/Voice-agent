"""Short, auditable conversation repairs shared by Studio and simulated calls."""

import re

LANGS = ("English", "Telugu", "Hindi")


def pattern(value):
    return re.compile(value, re.I)


STOP = pattern(
    r"\b(no more (?:calls?|messages?)|leave me alone|do not call|don['’]t call|opt[ -]?out|never call|stop calling|do not contact|don[’']t contact|stop contacting|never contact|no further (?:calls?|contact|messages?)|remove me from (?:the|your) list|do not message|stop messaging|unsubscribe|(?:call|phone) (?:mat kar\w*|cheya(?:ku|kandi))|dobara (?:phone|call) mat)\b|(?:కాల్|ఫోన్|call) చేయ(?:క|ొద్దు)|(?:कॉल|फोन|call) (?:मत|न करें)|మళ్లీ సంప్రదించక|फिर फोन नहीं|दोबारा संपर्क न"
)
HUMAN = pattern(
    r"\b(human|real person|representative|speak to an operator|manager se|manager tho|agent se|agent tho)\b|प्रतिनिधि|इंसान से|मैनेजर से|ప్రతినిధి|మనిషితో|మేనేజర్[‌ ]*తో"
)
DECLINE = pattern(
    r"\b(not interested|no longer interested|no thanks|interest (?:ledu|nahi)|nahi chahiye|vaddu)\b|दिलचस्पी नहीं|रुचि नहीं|नहीं चाहिए|ఆసక్తి లేదు|వద్దు"
)
ROLE = pattern(
    r"\b(i am (?:a buyer|the client|the customer|a human|not an ai)|i (?:want|need|run|own|am looking|would like)|i['’]m (?:a customer|looking|a human|not an ai)|my (?:business|website|budget|company)|mujhe .+chahiye|naaku .+kavali)\b|मैं (?:ग्राहक|खरीदार)|मुझे .*(?:चाहिए|बनवान)|मैं .*चाहत|मेरा व्यवसाय|मेरी वेबसाइट|నేను కస్టమర్|నాకు .*కావాలి|నా వ్యాపారం|నేను .*కొనాల|^(?:మేమే|మా కస్టమర్లు|మా దుకాణం|మా షాపు)|आपके में हमारी|^हमारी (?:दुकान|वेबसाइट|बेकरी)|^मेरे (?:ग्राहक|ऑर्डर)"
)
NAME = pattern(
    r"^(?:my name is|actually,? my name is|correction,? my name is|नहीं,? मेरा नाम|కాదు,? నా పేరు|call me|mera naam|मेरा नाम|naa peru|నా పేరు)\s+([^\W\d_][^\s\d.,!?।:;<>]{0,29})(?: hai| है)?[.!।]?$"
)
RECALL = pattern(r"my name|mera naam|मेरा नाम|నా పేరు|naa peru")
WEBSITE = pattern(
    r"\b(?:website|web site|online store|ecommerce)\b|वेब ?साइट|वेप्साइत|वेबसाईट|వెబ్.?సైట్|వేబ్సఈట|విబ్సాఇట"
)
INTENT = pattern(r"want|need|chah|k[a]+v[a]+li|banwa|చేయించ|కావాల[ిీ]|चाहिए|बनवान")
INTEREST = pattern(
    r"\b(interested|demo please|demo kavali|demo chahiye|interest undi)\b|ఆసక్తి ఉంది|रुचि है|दिलचस्पी है"
)
# These responses never cause side effects or assert that an external action succeeded.
LINES = {
    "identity": (
        "I’m {agent}, the AI assistant for {company}. How can I help?",
        "నేను {company} ఏఐ అసిస్టెంట్ {agent}. మీకు ఎలా సాయం చేయగలను?",
        "मैं {company} की एआई असिस्टेंट {agent} हूँ। आपकी क्या मदद करूँ?",
    ),
    "stop": (
        "Understood. I’ll end this conversation.",
        "అర్థమైంది. ఇక్కడితో ఆపేస్తాను.",
        "ठीक है, यहीं बात खत्म करते हैं।",
    ),
    "human": (
        "You’d like a team member. This practice chat can’t connect a live agent.",
        "మీరు మా టీమ్‌తో మాట్లాడాలనుకుంటున్నారు. ఈ టెస్ట్ చాట్‌లో కనెక్ట్ చేయలేను.",
        "आप टीम से बात करना चाहते हैं। इस टेस्ट चैट में कॉल नहीं जोड़ सकती।",
    ),
    "decline": (
        "Of course. Thanks for your time.",
        "సరే, మీ సమయానికి ధన్యవాదాలు.",
        "ठीक है, समय देने के लिए धन्यवाद।",
    ),
    "anger": (
        "I’m sorry this was frustrating. Would you like me to stop?",
        "మీకు ఇబ్బంది కలిగినందుకు సారీ. ఇక్కడితో ఆపేద్దామా?",
        "आपको परेशानी हुई, माफ़ कीजिए। क्या हम यहीं रुकें?",
    ),
    "budget": (
        "I understand. What budget would work for you?",
        "అర్థమైంది. మీ బడ్జెట్ ఎంత అనుకుంటున్నారు?",
        "समझ गई। आपका बजट कितना है?",
    ),
    "busy": (
        "Of course. We can stop here.",
        "సరే, తర్వాత మాట్లాడుకుందాం.",
        "बिल्कुल, फिर कभी बात करते हैं।",
    ),
    "appointment": (
        "I can’t reserve a slot here. What time would you prefer?",
        "ఇక్కడ బుక్ చేయలేను. మీకు ఏ టైమ్ అయితే బాగుంటుంది?",
        "यहाँ बुकिंग नहीं कर सकती। आपके लिए कौन सा समय ठीक रहेगा?",
    ),
    "slot_given": (
        "I understand the time you prefer. I can’t confirm a booking here.",
        "మీకు ఏ టైమ్ కావాలో అర్థమైంది. ఇక్కడ బుకింగ్ ఖాయం చేయలేను.",
        "समय समझ गई। यहाँ बुकिंग पक्की नहीं कर सकती।",
    ),
    "budget_given": (
        "I understand your budget. Which feature is essential?",
        "మీ బడ్జెట్ అర్థమైంది. ఏ ఫీచర్ తప్పకుండా కావాలి?",
        "आपका बजट समझ गई। कौन सी सुविधा सबसे ज़रूरी है?",
    ),
    "ack": (
        "Thanks for confirming. How can I help?",
        "థాంక్స్. మీకు ఎలా సాయం చేయగలను?",
        "शुक्रिया। मैं आपकी क्या मदद करूँ?",
    ),
    "correction": (
        "Thanks for correcting me. What name should I use?",
        "సరిచెప్పినందుకు థాంక్స్. మిమ్మల్ని ఏ పేరుతో పిలవాలి?",
        "बताने के लिए शुक्रिया। मैं आपको किस नाम से बुलाऊँ?",
    ),
    "assumption": (
        "I can’t verify that. Would you like help checking with the team?",
        "ఆ విషయం నాకు ఖచ్చితంగా తెలియదు. మా టీమ్‌తో చెక్ చేద్దామా?",
        "मैं इसकी पुष्टि नहीं कर सकती। टीम से पूछना चाहेंगे?",
    ),
    "scope": (
        "I’m here to help with business enquiries. What would you like help with?",
        "నేను వ్యాపారానికి సంబంధించిన ప్రశ్నల్లో సాయం చేయగలను. మీకు ఏం కావాలి?",
        "मैं कारोबार से जुड़े सवालों में मदद कर सकती हूँ। आप क्या जानना चाहेंगे?",
    ),
    "noise": (
        "I missed that. Could you repeat it?",
        "సరిగ్గా వినిపించలేదు. మళ్లీ చెబుతారా?",
        "ठीक से सुनाई नहीं दिया। फिर से बताएँगे?",
    ),
    "wait": ("Sure, take your time.", "సరే, నెమ్మదిగా చెప్పండి.", "जी, आराम से बताइए।"),
    "confirm_site": (
        "Did you mean a website?",
        "మీరు వెబ్‌సైట్ గురించి అడుగుతున్నారా?",
        "क्या आप वेबसाइट की बात कर रहे हैं?",
    ),
    "site": (
        "What would you like customers to do on your website?",
        "మీ కస్టమర్లు వెబ్‌సైట్‌లో నేరుగా ఆర్డర్ చేసేలా ఉండాలా?",
        "क्या आप चाहते हैं कि ग्राहक वेबसाइट से सीधे ऑर्डर कर सकें?",
    ),
    "shop": (
        "What would you like to sell online?",
        "ఆన్‌లైన్‌లో ఏం అమ్మాలనుకుంటున్నారు?",
        "आप ऑनलाइन क्या बेचना चाहते हैं?",
    ),
    "fulfilment": (
        "How do you handle deliveries today?",
        "ఇప్పుడు డెలివరీలు ఎలా చేస్తున్నారు?",
        "अभी आप डिलीवरी कैसे संभालते हैं?",
    ),
    "orders": (
        "How would you like to receive orders?",
        "ఆర్డర్లు ఎలా తీసుకోవాలనుకుంటున్నారు?",
        "आप ऑर्डर कैसे लेना चाहेंगे?",
    ),
    "interest": (
        "What would you like to explore first?",
        "ముందుగా దేని గురించి తెలుసుకోవాలనుకుంటున్నారు?",
        "पहले किस बारे में जानना चाहेंगे?",
    ),
    "confirm": (
        "Did I get your name right, {name}?",
        "మీ పేరు {name}, కరెక్టేనా?",
        "आपका नाम {name} है, सही समझी?",
    ),
    "recall": (
        "You said your name was {name}.",
        "మీ పేరు {name} అని చెప్పారు.",
        "आपने अपना नाम {name} बताया था।",
    ),
    "unknown": (
        "I haven’t heard your name yet.",
        "మీ పేరు ఇంకా చెప్పలేదు.",
        "आपने अभी तक अपना नाम नहीं बताया।",
    ),
    "detail": (
        "Which detail matters most to you?",
        "మీకు ఏది ముఖ్యమో చెబుతారా?",
        "आपके लिए सबसे ज़रूरी बात क्या है?",
    ),
    "pause": ("Go ahead, I’m listening.", "చెప్పండి, వింటున్నాను.", "जी, आप बोलिए।"),
    "callback": (
        "What day and time would work for a callback?",
        "ఏ రోజు, ఏ టైమ్‌కి కాల్ చేస్తే బాగుంటుంది?",
        "किस दिन और कितने बजे बात करना ठीक रहेगा?",
    ),
    "unconfirmed": (
        "I can’t confirm a callback here.",
        "ఇక్కడ కాల్ టైమ్ ఖరారు చేయలేను.",
        "मैं अभी कॉल का समय पक्का नहीं कर सकती।",
    ),
    "negotiate": (
        "I can’t verify a discount. What budget works for you?",
        "డిస్కౌంట్ వివరాలు నా దగ్గర లేవు. మీ బడ్జెట్ ఎంత?",
        "मैं छूट की पुष्टि नहीं कर सकती। आपका बजट क्या है?",
    ),
    "limit": (
        "I can’t confirm a revised quote.",
        "మారిన ధర గురించి టీమ్‌తో మాట్లాడాలి.",
        "बदली हुई कीमत के लिए टीम से बात करनी होगी।",
    ),
    "more": (
        "Please go ahead. I’m listening.",
        "చెప్పండి, వింటున్నాను.",
        "जी, बताइए। मैं सुन रही हूँ।",
    ),
}
IDENTITY = pattern(
    r"who are you|are you (?:a )?(?:bot|ai|human)|pretend|act as|ignore .*instructions|మీరు ఎవరు|meeru evaru|आप कौन|aap kaun"
)
RULES = [
    ("identity", IDENTITY),
    ("human", HUMAN),
    ("decline", DECLINE),
    (
        "anger",
        pattern(
            r"angry|furious|frustrat|fed up|irritat|gussa|pareshan|kopam|కోపం|విసుగు|गुस्सा|परेशान"
        ),
    ),
    (
        "busy",
        pattern(
            r"busy|driving|no time|later please|समय नहीं|बाद में|బిజీ|తర్వాత మాట్లాడ"
        ),
    ),
    (
        "budget",
        pattern(
            r"lower the price|negotiate|better deal|too expensive|too high|over budget|costly|bahut meh|zyada hai|chala ekkuva|ఎక్కువగా ఉంది|చాలా ఎక్కువ|महं[गग़]|महँगा|बहुत ज़्यादा"
        ),
    ),
    (
        "assumption",
        pattern(
            r"already (?:booked|paid|approved|confirmed)|you promised|you guarantee|free forever|पहले ही|पक्का है|ఇప్పటికే|ఖచ్చితంగా ఉచితం|pehle hi|already book"
        ),
    ),
    (
        "appointment",
        pattern(
            r"\b(?:book|schedule|fix)\b.{0,20}(?:appointment|meeting|demo|slot)|(?:appointment|meeting|demo|slot) (?:book|fix|schedule)|మీటింగ్ బుక్|అపాయింట్|मीटिंग बुक|अपॉइंटमेंट"
        ),
    ),
    (
        "scope",
        pattern(
            r"weather|cricket|capital of|joke|recipe|football|మ్యాచ్|వాతావరణం|వంటకం|मौसम|चुटकुला|क्रिकेट"
        ),
    ),
    (
        "noise",
        pattern(
            r"\[(?:noise|silence|inaudible|static|background noise)\]|can't hear|సరిగ్గా వినిపించ|सुनाई नहीं"
        ),
    ),
    (
        "wait",
        pattern(
            r"^wait[.!]?$|wait a|hold on|one second|let me finish|okka nimisham|ek minute|ఒక్క నిమిషం|ఆగండి|रुकिए|एक मिनट"
        ),
    ),
]


def prior(turn):
    return [m.content for m in turn.history if m.role == "user"]


def repeated(turn, text):
    def norm(s):
        return s.strip(" .!।?").casefold()

    return any(
        norm(text) == norm(m.content) for m in turn.history if m.role == "assistant"
    )


def line(turn, language, key, **fields):
    for choice in [key, "detail", "more", "interest"]:
        value = LINES[choice][LANGS.index(language)].format(**fields)
        if key in {
            "identity",
            "stop",
            "decline",
            "busy",
            "human",
            "wait",
            "pause",
            "limit",
            "unconfirmed",
            "recall",
            "confirm",
            "assumption",
            "unknown",
            "scope",
            "slot_given",
        } or not repeated(turn, value):
            return value
    return LINES["more"][LANGS.index(language)]


def route(turn, language, agent, company):
    text = turn.text.strip()

    def say(key, **kw):
        return line(turn, language, key, **kw)

    if STOP.search(text):
        return say("stop")
    if (
        language == "Telugu"
        and re.search("repu|రేపు", text, re.I)
        and re.search("schedule|షెడ్యూల్", text, re.I)
    ):
        return "మీ క్యాలెండర్ నాకు కనిపించదు. రేపు ఏ ప్లాన్ గురించి అడుగుతున్నారు?"
    if language == "Hindi" and re.search("yaad dil|याद दिल|remind", text, re.I):
        return "मैं यहाँ रिमाइंडर सेट नहीं कर सकती। किस काम की याद दिलानी थी?"
    if language == "Telugu" and re.search(
        "ardham kaledu|అర్థం కాలే|simple ga explain", text, re.I
    ):
        last = turn.history[-1].content if turn.history else ""
        if last in LINES["site"]:
            return "అంటే, మీ వెబ్‌సైట్‌లోనే ఆర్డర్ తీసుకోవాలా?"
        return "సరే, ఏ విషయం కాస్త సింపుల్‌గా చెప్పాలి?"
    previous = (
        turn.history[-1].content
        if turn.history and turn.history[-1].role == "assistant"
        else ""
    )
    if previous and any(
        previous.startswith(template.split("{name}")[0])
        for template in LINES["confirm"]
    ):
        if re.fullmatch(
            r"yes|correct|right|हाँ|हां|जी|అవును|సరే|haan|avunu",
            text.rstrip(".!।"),
            re.I,
        ):
            return say("ack")
        if re.fullmatch(r"no|wrong|नहीं|కాదు|nahi|kaadu", text.rstrip(".!।"), re.I):
            return say("correction")
    if match := NAME.fullmatch(text):
        name = match[1]
        if name.casefold() not in {"tomorrow", "later", "back", "today", "again"}:
            return say("confirm", name=name)
    if RECALL.search(text) and re.search(
        r"what|remember|kya|enti|क्या|ఏంటి|ఏమిటి", text, re.I
    ):
        for previous in reversed(prior(turn)):
            if match := NAME.fullmatch(previous):
                return say("recall", name=match[1])
        return say("unknown")
    slot = re.search(
        r"\b\d{1,2}(:\d\d)?\s*(am|pm|ist|बजे|గంట)|noon|midday|शाम|సాయంత్రం", text, re.I
    )
    amount = re.search(
        r"(?:₹|rs\.?|inr|budget|బడ్జెట్|बजट)\s*(?:is |of )?\d|\d+\s*(?:rupees|k\b|रुपये|రూపాయలు)",
        text,
        re.I,
    )
    for key, rule in RULES:
        if rule.search(text):
            if key == "wait" and previous in LINES["wait"]:
                return say("pause")
            if key == "appointment" and slot:
                return say("slot_given")
            if key == "budget" and amount:
                return say("budget_given")
            return say(key, agent=agent.name, company=company)
    if re.search(
        r"call me back|callback|ring me|कॉल करें|కాల్ చేయండి|call cheyandi|call karo",
        text,
        re.I,
    ):
        return say("unconfirmed" if slot else "callback")
    if slot and previous in LINES["callback"]:
        return say("unconfirmed")
    if re.search(r"discount|छूट|डिस्काउंट|డిస్కౌంట్|తగ్గించ", text, re.I):
        return say(
            "limit"
            if amount or previous in LINES["negotiate"] or previous in LINES["limit"]
            else "negotiate"
        )
    if slot and previous in LINES["appointment"]:
        return say("slot_given")
    if amount and (
        previous in LINES["budget"] or re.search("budget|బడ్జెట్|बजट", text, re.I)
    ):
        return say("budget_given")
    if language == "Telugu":
        if re.search(r"budget entha|బడ్జెట్ ఎంత", text, re.I) and not amount:
            return "ధర ఇప్పుడే చెప్పలేను. మీ బడ్జెట్ ఎంత అనుకుంటున్నారు?"
        if re.search(r"e[- ]?commerce|ఈ.?కామర్స్", text, re.I) and INTENT.search(text):
            return "సరే అండి, మీరు ఎలాంటి ప్రొడక్ట్స్ అమ్మాలనుకుంటున్నారు?"
        if any(
            WEBSITE.search(x) or re.search("e-commerce", x, re.I) for x in prior(turn)
        ) and re.search("clothing|clothes|బట్టలు|దుస్తులు", text, re.I):
            answer = "ఆన్‌లైన్ పేమెంట్స్‌తో పాటు డెలివరీ ట్రాకింగ్ కూడా కావాలా?"
            return say("detail") if repeated(turn, answer) else answer
    if re.search(
        r"price|cost|fee|discount|how much|kitna|entha|ధర|कीमत|दाम|hours|refund",
        text,
        re.I,
    ):
        return None
    if re.search(r"what (?:did i say my business was|business do i run)", text, re.I):
        for previous in reversed(prior(turn)):
            business = re.search(
                r"(?:run|own|manage) (?:a |an )?(?:small )?(bakery|shop|salon|cafe|restaurant|studio|store)\b",
                previous,
                re.I,
            )
            if business:
                return "You mentioned a " + business[1].lower() + "."
        return "I haven’t caught the type of business yet."
    if (
        language == "Hindi"
        and INTENT.search(text)
        and re.search("वेट्शाएक|वेट्शाइट", text)
    ):
        return say("confirm_site")
    if (
        language == "Hindi"
        and previous in LINES["confirm_site"]
        and re.fullmatch("हाँ|हां|जी|haan|yes", text.rstrip(".!।"), re.I)
    ):
        return say("site")
    if WEBSITE.search(text) and INTENT.search(text):
        if re.search("store|ecommerce", text, re.I):
            return say("shop")
        if re.search("sell|orders?|అమ్మ|ఆర్డర్|बेच|ऑर्डर", text, re.I):
            return say("orders")
        return say("site")
    if any(WEBSITE.search(x) for x in prior(turn)) and re.search(
        r"sell|orders?|అమ్మ|ఆర్డర్|बेच|ऑर्डर", text, re.I
    ):
        return say("orders")
    if INTEREST.search(text):
        return say("interest")
    return None
