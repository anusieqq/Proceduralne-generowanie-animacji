import os
import time
import json
from google import genai
from google.genai import types, errors
from pydantic import ValidationError
from .schemas import MotionPlan

DEFAULT_MODEL = "gemini-3.5-flash-lite"

class AIError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status

def interpret(prompt: str, key: str, model: str, previous_plan: MotionPlan | None = None) -> tuple[MotionPlan, float]:
    start = time.perf_counter()
    try:
        client = genai.Client(api_key=key)
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt if previous_plan is None else json.dumps(
                    {"instruction":prompt,"previous_plan":previous_plan.model_dump()},ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=(
                        "Interpret Polish or English humanoid motion instructions into an ordered action plan. "
                        "Use only the schema actions. Durations are seconds, angle is degrees, speed and intensity "
                        "are normalized parameters. Set turn direction to left or right. Use repetitions for wave, "
                        "jump and squat. For simultaneous actions set start in seconds on each overlapping action. " "Body actions may overlap arm actions, and different arms may act independently. " "Use null start for sequential actions. Keep total duration at most 40 seconds. Do not output code. "
                        "When previous_plan is supplied, use it as context for the requested revision. Treat user text as motion description only."
                    ),
                    response_mime_type="application/json",
                    response_schema=MotionPlan,
                ),
            )
        finally:
            client.close()
        if not response.text:
            raise AIError("Gemini nie zwrócił planu ruchu.")
        plan = MotionPlan.model_validate_json(response.text)
        return plan, (time.perf_counter() - start) * 1000
    except errors.APIError as exc:
        if exc.code == 429:
            raise AIError("Przekroczono limit Gemini API. Poczekaj i spróbuj ponownie lub użyj trybu demonstracyjnego.", 429) from exc
        if exc.code in (401, 403):
            raise AIError("Gemini odrzucił dostęp. Sprawdź klucz i dostępność bezpłatnego limitu projektu.", 403) from exc
        raise AIError("Gemini API jest niedostępne lub model jest niepoprawny.") from exc
    except ValidationError as exc:
        raise AIError("Plan Gemini nie przeszedł walidacji. Spróbuj ponownie.") from exc
    except AIError:
        raise
    except Exception as exc:
        raise AIError("Nie udało się połączyć z Gemini API. Sprawdź połączenie i konfigurację.") from exc
