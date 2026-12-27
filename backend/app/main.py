import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from .ai import interpret, AIError, DEFAULT_MODEL
from .demo import EXAMPLES, demo_plan
from .schemas import GenerateRequest, MotionPlan, ExperimentRequest
from .service import prepare
from .bvh import export_bvh
from .experiments import run_experiments, to_csv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")
app = FastAPI(title="AI Motion Studio", version="0.2.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173","http://127.0.0.1:5173"],
                   allow_methods=["GET","POST"], allow_headers=["Content-Type"])

class PlanRequest(BaseModel):
    plan: MotionPlan
    foot_lock: bool = True

def config():
    return os.getenv("GEMINI_API_KEY","").strip(), os.getenv("GEMINI_MODEL",DEFAULT_MODEL).strip() or DEFAULT_MODEL

@app.get("/api/status")
def status():
    key, model = config()
    return {"mode":"gemini" if key else "demo","model":model,"configured":bool(key)}

@app.get("/api/examples")
def examples():
    return [{"id":x["id"],"prompt":x["prompt"]} for x in EXAMPLES]

@app.post("/api/generate")
def generate_motion(request: GenerateRequest):
    key, model = config()
    prompt = request.prompt.strip()
    if not prompt:
        raise HTTPException(422,"Wpisz opis ruchu.")
    ai_ms = None
    if key:
        try:
            plan, ai_ms = interpret(prompt,key,model,request.previous_plan) if request.previous_plan else interpret(prompt,key,model)
        except AIError as exc:
            raise HTTPException(exc.status,str(exc)) from exc
    else:
        try:
            plan = demo_plan(prompt)
        except ValueError as exc:
            raise HTTPException(422,str(exc)) from exc
    result = prepare(plan)
    result["timing"]["ai_ms"] = ai_ms
    return {**result,"mode":"gemini" if key else "demo","model":model if key else None}

@app.post("/api/plan")
def render_plan(request: PlanRequest):
    return {**prepare(request.plan,request.foot_lock),"mode":"edited","model":None}

@app.post("/api/export/bvh")
def bvh(request: PlanRequest):
    from .engine import generate
    frames,_,_ = generate(request.plan,request.foot_lock)
    return Response(export_bvh(frames),media_type="text/plain",
                    headers={"Content-Disposition":'attachment; filename="motion.bvh"'})

@app.post("/api/experiments")
def experiments(request: ExperimentRequest):
    key, model = config()
    try:
        rows = run_experiments(request,key,model)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from exc
    return {"rows":rows,"csv":to_csv(rows)}
