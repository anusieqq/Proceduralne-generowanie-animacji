from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

ActionType = Literal["idle", "walk", "run", "stop", "turn", "raise_arm", "lower_arm", "wave", "jump", "squat"]
ARM_TYPES = {"raise_arm", "lower_arm", "wave"}

class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: ActionType
    duration: float = Field(ge=.4, le=12)
    start: float | None = Field(default=None, ge=0, le=40, description="Start in seconds, or null to follow previous actions.")
    direction: Literal["forward", "backward", "left", "right"] = "forward"
    speed: float = Field(default=1, ge=.1, le=2)
    intensity: float = Field(default=.8, ge=.1, le=1)
    repetitions: int = Field(default=1, ge=1, le=8)
    arm: Literal["left", "right", "both"] = "right"
    angle: float = Field(default=90, ge=15, le=180)

def schedule(actions):
    cursor = 0.
    result = []
    for action in actions:
        start = cursor if action.start is None else action.start
        end = start + action.duration
        result.append((start, end))
        cursor = max(cursor, end)
    return result

def channels(action):
    if action.type in ARM_TYPES:
        return {"left", "right"} if action.arm == "both" else {action.arm}
    return {"body"}

class MotionPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actions: list[Action] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def validate_timeline(self):
        times = schedule(self.actions)
        if max(end for _, end in times) > 40.00001:
            raise ValueError("Sekwencja może trwać maksymalnie 40 s.")
        for i, a in enumerate(self.actions):
            if a.type not in ("wave", "jump", "squat") and a.repetitions != 1:
                raise ValueError("Powtórzenia dotyczą machania, podskoków i przysiadów.")
            if a.type == "turn" and a.direction not in ("left", "right"):
                raise ValueError("Obrót wymaga kierunku left lub right.")
            for j in range(i):
                if min(times[i][1], times[j][1]) - max(times[i][0], times[j][0]) > 1e-6 and channels(a) & channels(self.actions[j]):
                    raise ValueError("Czynności nakładają się na tym samym obszarze ciała.")
        return self

class GenerateRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)
    previous_plan: MotionPlan | None = None

class ExperimentRequest(BaseModel):
    prompts: list[str] = Field(min_length=1, max_length=8)
    repeats: int = Field(default=1, ge=1, le=3)
    source: Literal["demo", "gemini"] = "demo"
    references: list[list[ActionType]] | None = None

    @model_validator(mode="after")
    def check_references(self):
        if self.references is not None and len(self.references) != len(self.prompts):
            raise ValueError("Podaj jeden wzorzec na każde polecenie.")
        if any(not p.strip() or len(p)>2000 for p in self.prompts):
            raise ValueError("Polecenia muszą mieć od 1 do 2000 znaków.")
        return self
