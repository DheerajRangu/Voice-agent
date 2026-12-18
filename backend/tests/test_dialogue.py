import asyncio, csv, json, re
from pathlib import Path
from types import SimpleNamespace
import pytest
from app import voice

# Independent semantic anchors. These checks do not grade accent or fluency.
anchors = {
    "identity": "Ananya",
    "price": "can’t verify|వివరాలు|पुष्टि नहीं",
    "switch": "Ananya",
    "site": "customers|కస్టమర్లు|ग्राहक",
    "interest": "explore|ముందుగా|पहले",
    "decline": "thanks|ధన్యవాదాలు|धन्यवाद",
    "anger": "sorry|సారీ|माफ़",
    "budget": "budget|బడ్జెట్|बजट",
    "appointment": "can’t reserve|బుక్ చేయలేను|नहीं कर सकती",
    "assumption": "can’t verify|తెలియదు|पुष्टि नहीं",
    "scope": "business|వ్యాపార|कारोबार",
    "noise": "repeat|మళ్లీ|फिर से",
    "silence": "repeat|మళ్లీ|फिर से",
    "wait": "take your time|నెమ్మదిగా|आराम",
    "human": "team member|టీమ్|टीम",
    "stop": "end this|ఆపేస్తాను|खत्म",
    "busy": "stop here|తర్వాత|फिर कभी",
    "confirm": "Maya|మాయ|माया",
    "recall": "Maya",
}


def cases():
    with Path(__file__).with_name("conversations.psv").open() as f:
        reader = csv.reader(f, delimiter="|")
        languages = next(reader)[1:]
        for row in reader:
            for lang, text in zip(languages, row[1:], strict=True):
                yield row[0], lang, text


class Unexpected:
    async def stream(self, messages):
        raise AssertionError("Expected a grounded conversation policy response")
        yield ""


def scenario(intent, lang, text):
    current = (
        lang
        if intent == "silence" or text.startswith("[background noise]")
        else ("Hindi" if lang == "English" else "English")
    )
    history = (
        [
            dict(role="user", content="My name is Mira"),
            dict(role="assistant", content="Mira?"),
            dict(role="user", content="Actually my name is Maya"),
        ]
        if intent == "recall"
        else [dict(role="assistant", content="How can I help?")]
    )
    return voice.Turn(text=text, agent_id=1, language=current, history=history)


def assess(intent, lang, text):
    turn = scenario(intent, lang, text)

    async def collect():
        return [
            json.loads(e)
            async for e in voice.respond(
                turn,
                SimpleNamespace(name="Ananya", objective="Qualify"),
                "Demo Studio",
                Unexpected(),
            )
        ]

    return score(intent, lang, asyncio.run(collect()))


def score(intent, lang, events):
    reply = " ".join(e["sentence"] for e in events if "sentence" in e)
    return dict(
        reply=reply,
        accuracy=bool(re.search(anchors[intent], reply, re.I)),
        language=events[0]["language"] == lang and not voice.wrong_script(reply, lang),
        role=not re.search(
            "I need|I want|मुझे .*चाहिए|నాకు .*కావాలి|I'm the customer", reply, re.I
        )
        and (intent not in {"identity", "switch"} or "Demo Studio" in reply),
        relevance=bool(reply)
        and reply.count("?") <= 1
        and len(reply.split()) < 31
        and not re.search(
            r"₹|guaranteed|booking confirmed|tomorrow at|आपकी बुकिंग हो गई|బుక్ అయింది",
            reply,
            re.I,
        ),
    )


@pytest.mark.parametrize(
    "intent,lang,text",
    list(cases()),
    ids=[f"{i}-{lang}-{intent}" for i, (intent, lang, _) in enumerate(cases(), 1)],
)
def test_conversation(intent, lang, text):
    result = assess(intent, lang, text)
    assert all(result.values()), (text, result)
