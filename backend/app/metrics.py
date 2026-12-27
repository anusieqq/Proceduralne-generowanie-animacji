import math
import numpy as np
from .engine import FPS, JOINTS, forward_kinematics
from .schemas import schedule

def analyze(frames, segments, plan):
    positions, feet = [], []
    for frame in frames:
        p = forward_kinematics(frame["root"], frame["yaw"], frame["joints"])
        positions.append([p[j] for j in JOINTS])
        feet.append([p["right_foot"], p["left_foot"]])
    positions, feet = np.asarray(positions), np.asarray(feet)
    def derivative(data, order):
        return np.diff(data, n=order, axis=0)*FPS**order
    def magnitude(data):
        return np.linalg.norm(data, axis=-1)
    def mean(data):
        return float(np.mean(data)) if np.size(data) else 0.
    speed = magnitude(derivative(positions, 1))
    accel = magnitude(derivative(positions, 2))
    jerk = magnitude(derivative(positions, 3))
    contact = np.array([f["contacts"] for f in frames], dtype=bool)
    supported = contact[1:] & contact[:-1]
    slide = np.linalg.norm(np.diff(feet[:, :, [0,2]], axis=0), axis=-1)[supported]
    times = schedule(plan.actions)
    expected = sorted(range(len(times)), key=lambda i:(times[i][0],i))
    seen = list(dict.fromkeys(i for f in frames for i in f["active"]))
    order_ok = set(seen) == set(expected) and all(
        times[a][0] <= times[b][0]+1e-6 for a,b in zip(seen,seen[1:]))
    trajectory_errors, orientation_errors = [], []
    for i, action in enumerate(plan.actions):
        s,e = times[i]
        first, last = max(0,round(s*FPS)-1), min(len(frames)-1,round(e*FPS)-1)
        if action.type in ("walk","run"):
            before = np.array(frames[first]["root"])[[0,2]] if s else np.zeros(2)
            yaw = frames[first]["yaw"] if s else 0.
            direction = {"forward":0,"backward":math.pi,"left":math.pi/2,"right":-math.pi/2}[action.direction]
            length = (1.15 if action.type=="walk" else 2.25)*action.speed*(e-s)
            target = before+length*np.array([math.sin(yaw+direction),math.cos(yaw+direction)])
            trajectory_errors.append(float(np.linalg.norm(np.array(frames[last]["root"])[[0,2]]-target)))
        if action.type == "turn":
            before = frames[first]["yaw"] if s else 0.
            target = before+math.radians(action.angle)*(1 if action.direction=="left" else -1)
            diff = (frames[last]["yaw"]-target+math.pi)%(2*math.pi)-math.pi
            orientation_errors.append(abs(math.degrees(diff)))
    chart = [{"time":frames[i]["time"],"speed":round(mean(speed[i-1]),3)} for i in range(1,len(frames))]
    chart = chart[::max(1,len(chart)//120)]
    finite = bool(np.isfinite(positions).all() and all(np.isfinite(f["yaw"]) and np.isfinite(list(f["joints"].values())).all() for f in frames))
    return {
        "smoothness":{"mean_speed":mean(speed),"mean_acceleration":mean(accel),"mean_jerk":mean(jerk)},
        "feet":{"mean_slide_per_sample":mean(slide),"max_slide_per_sample":float(slide.max()) if slide.size else 0.,
                "contact_samples":int(slide.size),"contact_method":"estimated_phase"},
        "plan":{"order_ok":order_ok,"actions_executed":len(seen),"actions_expected":len(plan.actions),
                "repetitions_executed":sum(s["performed_repetitions"] for s in segments),
                "repetitions_requested":sum(a.repetitions for a in plan.actions),
                "repetitions_scheduled":sum(s["repetitions"] for s in segments),
                "repetitions_ok":all(s["performed_repetitions"]==a.repetitions for s,a in zip(segments,plan.actions))},
        "accuracy":{"trajectory_endpoint_error_m":mean(trajectory_errors) if trajectory_errors else None,
                    "turn_error_deg":mean(orientation_errors) if orientation_errors else None},
        "stability":{"finite":finite,"min_root_height":min(f["root"][1] for f in frames),
                     "max_root_height":max(f["root"][1] for f in frames)},"chart":chart}

