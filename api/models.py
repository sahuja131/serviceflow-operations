from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Status = Literal["new", "assigned", "in_progress", "completed"]
NEXT: dict[Status, Status] = {"assigned": "in_progress", "in_progress": "completed"}


class Member(BaseModel):
    id: str
    name: str
    role: Literal["owner", "employee"]


class Demo(BaseModel):
    business: str
    actors: list[Member]


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class Intake(Payload):
    customer: str = Field(min_length=1, max_length=80)
    service: str = Field(min_length=1, max_length=100)
    notes: str = Field(default="", max_length=500)

    @field_validator("customer", "service", "notes")
    @classmethod
    def valid_text(cls, value, info):
        allowed = "\n\r\t" if info.field_name == "notes" else ""
        if any(not c.isprintable() and c not in allowed for c in value):
            raise ValueError("Use plain text without control characters.")
        return value


class Edit(Payload):
    version: int = Field(ge=1, le=2147483647)


class Assignment(Edit):
    assignee_id: str | None = Field(pattern=r"^[a-z0-9_-]{1,48}$")


class Transition(Edit):
    status: Status


class ServiceRequest(Intake):
    id: int
    status: Status
    assignee_id: str | None
    version: int


class Board(BaseModel):
    actor: Member
    counts: dict[Status, int]
    requests: list[ServiceRequest]
