import pytest
import numpy as np
from pydantic import ValidationError
from fastapi.testclient import TestClient
from backend.app.schemas import MotionPlan
from backend.app.demo import EXAMPLES, demo_plan
from backend.app.engine import generate, forward_kinematics, neutral
from backend.app.metrics import analyze
from backend.app.main import app
from backend.app.ai import AIError
import backend.app.main as main

@pytest.fixture(autouse=True)
def demo_environment(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

def test_schema_and_unknown_actions():
    with pytest.raises(ValidationError):
        MotionPlan.model_validate({"actions": [{"type": "fly", "duration": 1}]})
    with pytest.raises(ValidationError):
        MotionPlan.model_validate({"actions": [{"type": "turn", "duration": 1}]})
    with pytest.raises(ValidationError):
        MotionPlan.model_validate({"actions": [{"type": "walk", "duration": 12}]*4})
    with pytest.raises(ValidationError):
        MotionPlan.model_validate({"actions": [{"type": "idle", "duration": 1, "code": "x"}]})

@pytest.mark.parametrize("example", EXAMPLES)
def test_presets_engine_and_metrics(example):
    plan = demo_plan(example["prompt"])
    frames, segments, elapsed = generate(plan)
    assert elapsed >= 0
    assert len(frames) > 0
    assert [s["type"] for s in segments] == [a.type for a in plan.actions]
    assert all(f["time"] < g["time"] for f, g in zip(frames, frames[1:]))
    result = analyze(frames, segments, plan)
    assert result["plan"]["order_ok"]
    assert result["plan"]["repetitions_ok"]
    assert result["stability"]["finite"]
    assert result["smoothness"]["mean_jerk"] >= 0

def test_forward_kinematics_and_idle_metrics():
    p = forward_kinematics([0,.94,0], 0, neutral())
    assert np.allclose(p["right_foot"], [-.13,0,.1])
    plan = MotionPlan.model_validate({"actions":[{"type":"idle","duration":1}]})
    frames, segments, _ = generate(plan)
    metrics = analyze(frames, segments, plan)
    assert metrics["smoothness"]["mean_speed"] == 0
    assert metrics["feet"]["mean_slide_per_sample"] == 0

def test_turn_and_walk():
    plan = MotionPlan.model_validate({"actions":[
        {"type":"walk","duration":1}, {"type":"turn","direction":"left","angle":90,"duration":1}]})
    frames, segments, _ = generate(plan)
    assert frames[-1]["root"][2] > 0
    assert frames[-1]["yaw"] == pytest.approx(np.pi/2, abs=1e-5)
    assert segments[0]["end"] == segments[1]["start"]

def test_api_demo_and_invalid_prompt():
    client = TestClient(app)
    assert client.get("/api/status").json()["mode"] == "demo"
    response = client.post("/api/generate", json={"prompt":EXAMPLES[0]["prompt"]})
    assert response.status_code == 200
    assert response.json()["mode"] == "demo"
    assert client.post("/api/generate", json={"prompt":"Nieznane polecenie"}).status_code == 422

def test_api_limit_error(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    def limited(*args):
        raise AIError("Przekroczono limit Gemini API.", 429)
    monkeypatch.setattr(main, "interpret", limited)
    response = TestClient(app).post("/api/generate", json={"prompt":"Idź"})
    assert response.status_code == 429
    assert "limit" in response.json()["detail"]

def test_gemini_structured_response(monkeypatch):
    from types import SimpleNamespace
    import backend.app.ai as ai
    seen = {}
    class Models:
        def generate_content(self, **kwargs):
            seen.update(kwargs)
            return SimpleNamespace(text='{"actions":[{"type":"walk","duration":2}]}')
    class Client:
        models = Models()
        def __init__(self, **kwargs):
            pass
        def close(self):
            seen["closed"] = True
    monkeypatch.setattr(ai.genai, "Client", Client)
    plan, elapsed = ai.interpret("Idź", "test", "test-model")
    assert plan.actions[0].type == "walk"
    assert seen["config"].response_mime_type == "application/json"
    assert seen["closed"] and elapsed >= 0

def test_gemini_sdk_rate_limit(monkeypatch):
    import backend.app.ai as ai
    class Models:
        def generate_content(self, **kwargs):
            raise ai.errors.ClientError(429, {"error": {"message": "quota"}})
    class Client:
        models = Models()
        def __init__(self, **kwargs):
            pass
        def close(self):
            pass
    monkeypatch.setattr(ai.genai, "Client", Client)
    with pytest.raises(ai.AIError) as error:
        ai.interpret("Idź", "test", "test-model")
    assert error.value.status == 429

def test_parallel_channels_and_conflicts():
    plan = MotionPlan.model_validate({"actions":[
        {"type":"walk","duration":2},
        {"type":"wave","start":0,"duration":2,"arm":"right","repetitions":2}]})
    frames, segments, _ = generate(plan)
    assert frames[10]["active"] == [0,1]
    assert segments[0]["start"] == segments[1]["start"]
    assert analyze(frames,segments,plan)["plan"]["order_ok"]
    with pytest.raises(ValidationError):
        MotionPlan.model_validate({"actions":[{"type":"walk","duration":2},
            {"type":"run","start":1,"duration":2}]})

def test_ik_reduces_measured_sliding():
    plan = demo_plan("Postać idzie powoli do przodu.")
    def slide(lock):
        frames,segments,_ = generate(plan,foot_lock=lock)
        return analyze(frames,segments,plan)["feet"]["mean_slide_per_sample"]
    assert slide(True) < slide(False)*.5

def test_bvh_and_edited_endpoint():
    from backend.app.bvh import export_bvh
    plan = demo_plan("Postać wykonuje dwa podskoki.")
    frames,_,_ = generate(plan)
    bvh = export_bvh(frames)
    assert "HIERARCHY" in bvh and "ROOT Hips" in bvh
    assert f"Frames: {len(frames)}" in bvh
    client = TestClient(app)
    assert client.post("/api/plan",json={"plan":plan.model_dump(),"foot_lock":False}).json()["mode"] == "edited"
    assert client.post("/api/export/bvh",json={"plan":plan.model_dump()}).status_code == 200

def test_experiment_reference_and_csv():
    from backend.app.schemas import ExperimentRequest
    from backend.app.experiments import run_experiments, to_csv
    req = ExperimentRequest(prompts=["Postać wykonuje dwa podskoki."],references=[["jump"]])
    rows = run_experiments(req,"","")
    assert rows[0]["semantic_f1"] == 1
    assert rows[0]["reference_order_ok"]
    assert "plan_json" in to_csv(rows)
