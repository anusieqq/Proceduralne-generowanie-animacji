from .engine import generate, FPS
from .metrics import analyze

def prepare(plan, foot_lock=True):
    frames, segments, engine_ms = generate(plan, foot_lock=foot_lock)
    metrics = analyze(frames, segments, plan)
    return {"plan":plan.model_dump(),"fps":FPS,"frames":frames,"segments":segments,
            "duration":max(s["end"] for s in segments),"metrics":metrics,
            "timing":{"ai_ms":None,"engine_ms":engine_ms},"foot_lock":foot_lock}
