"""Provider boundary. Only the in-process simulator is registered."""

from typing import Protocol, Literal
from dataclasses import dataclass
from datetime import datetime
from sqlalchemy import case

Phase = Literal[
    "Queued",
    "Dialling",
    "Ringing",
    "Connected",
    "Completed",
    "Cancelled",
    "No Answer",
    "Busy",
    "Failed",
    "Rejected",
    "Transferred",
]
Direction = Literal["Inbound", "Outbound"]
PRE_CONNECT = ("Queued", "Dialling", "Ringing")
OUTCOMES = {
    "busy": "Busy",
    "reject": "Rejected",
    "fail": "Failed",
    "timeout": "No Answer",
}
NEXT = {
    "Queued": {"Dialling", "Cancelled", "Failed"},
    "Dialling": {
        "Ringing",
        "Connected",
        "Busy",
        "Rejected",
        "Cancelled",
        "Failed",
        "No Answer",
    },
    "Ringing": {"Connected", "Busy", "Rejected", "Cancelled", "Failed", "No Answer"},
    "Connected": {"Completed", "Transferred", "Failed"},
}


@dataclass(frozen=True)
class Event:
    external_id: str
    event_id: str
    direction: Direction
    phase: Phase
    occurred: datetime


class Carrier(Protocol):
    async def dial(
        self, *, authorized_request_id: str, idempotency_key: str
    ) -> str: ...
    def verify_and_decode(self, raw: bytes, headers: dict[str, str]) -> Event: ...
    async def answer(self, external_id: str, media_session_id: str) -> None: ...
    async def hangup(self, external_id: str) -> None: ...
    async def clear_audio(self, external_id: str) -> None: ...


def advance(current: Phase, incoming: Phase) -> Phase:
    if current == incoming:
        return current
    if incoming not in NEXT.get(current, ()):
        raise ValueError("Out-of-order call event")
    return incoming


def finished(status, operator):
    if status in PRE_CONNECT:
        return "Cancelled"
    return "Transferred" if operator is not None else "Completed"


def finish_expression(table):
    return case(
        (table.c.status.in_(PRE_CONNECT), "Cancelled"),
        (table.c.operator.is_not(None), "Transferred"),
        else_="Completed",
    )


def outcome(row):
    # Interpret pre-milestone rows without rewriting historical transcripts.
    if row.status == "Ended":
        return finished("Connected" if row.transcript else "Ringing", row.operator)
    if row.reason == "No answer":
        return "No Answer"
    if row.status in ("Thinking", "With operator", "Handover requested"):
        return "Connected"
    return row.status


class MediaCodec(Protocol):
    """Translate carrier-specific packets to/from signed mono PCM."""

    rate: int

    def read(self, event: dict) -> bytes: ...
    def frames(self, pcm: bytes): ...
    def clear(self) -> dict: ...


@dataclass(frozen=True)
class CallBinding:
    """Pure event reducer. Persist this state and deduplication IDs atomically in a future adapter."""

    external_id: str
    direction: Direction
    phase: Phase
    last_event: str
    occurred: datetime

    @classmethod
    def begin(cls, event: Event):
        allowed = (
            ("Ringing",) if event.direction == "Inbound" else ("Queued", "Dialling")
        )
        if (
            not event.external_id
            or not event.event_id
            or event.occurred.tzinfo is None
            or event.phase not in allowed
        ):
            raise ValueError("Invalid start")
        return cls(
            event.external_id,
            event.direction,
            event.phase,
            event.event_id,
            event.occurred,
        )

    def apply(self, event: Event):
        if (
            self.external_id != event.external_id
            or self.direction != event.direction
            or not event.event_id
            or event.occurred.tzinfo is None
        ):
            raise ValueError("Mismatched call event")
        if self.last_event == event.event_id or event.occurred < self.occurred:
            return self
        return CallBinding(
            self.external_id,
            self.direction,
            advance(self.phase, event.phase),
            event.event_id,
            event.occurred,
        )
