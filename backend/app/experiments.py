import csv
import io
import json
from collections import Counter
from .ai import interpret
from .demo import demo_plan
from .service import prepare
from .schemas import schedule

def run_experiments(request, key, model):
    if request.source == "gemini" and not key:
        raise ValueError("Skonfiguruj klucz Gemini, aby uruchomić eksperyment AI.")
    rows = []
    for index,prompt in enumerate(request.prompts):
        for repeat in range(1,request.repeats+1):
            row = {"prompt":prompt,"repeat":repeat,"source":request.source}
            try:
                if request.source == "gemini":
                    plan, ai_ms = interpret(prompt,key,model)
                else:
                    plan, ai_ms = demo_plan(prompt), None
                result = prepare(plan)
                m = result["metrics"]
                times = schedule(plan.actions)
                actual = [plan.actions[i].type for i in sorted(range(len(times)),key=lambda i:(times[i][0],i))]
                reference = request.references[index] if request.references is not None else None
                f1 = None
                if reference is not None:
                    common = sum((Counter(actual)&Counter(reference)).values())
                    f1 = 2*common/(len(actual)+len(reference)) if actual or reference else 1.
                row.update({"status":"ok","ai_ms":ai_ms,"engine_ms":result["timing"]["engine_ms"],
                    "duration_s":result["duration"],"mean_speed":m["smoothness"]["mean_speed"],
                    "mean_jerk":m["smoothness"]["mean_jerk"],"foot_slide_m":m["feet"]["mean_slide_per_sample"],
                    "order_ok":m["plan"]["order_ok"],"trajectory_error_m":m["accuracy"]["trajectory_endpoint_error_m"],
                    "turn_error_deg":m["accuracy"]["turn_error_deg"],"semantic_f1":f1,
                    "reference_order_ok":actual==reference if reference is not None else None,
                    "plan":plan.model_dump(),"error":""})
            except Exception as exc:
                row.update({"status":"error","error":str(exc)})
            rows.append(row)
    return rows

def to_csv(rows):
    fields = ["prompt","repeat","source","status","ai_ms","engine_ms","duration_s","mean_speed",
              "mean_jerk","foot_slide_m","order_ok","trajectory_error_m","turn_error_deg",
              "semantic_f1","reference_order_ok","plan_json","error"]
    out = io.StringIO(newline="")
    writer = csv.DictWriter(out,fieldnames=fields)
    writer.writeheader()
    for row in rows:
        record = {k:v for k,v in row.items() if k != "plan"}
        if "plan" in row:
            record["plan_json"] = json.dumps(row["plan"],ensure_ascii=False)
        writer.writerow({k:("'"+v if isinstance(v,str) and v.lstrip().startswith(("=","+","-","@","\t","\r")) else v) for k,v in record.items()})
    return out.getvalue()
