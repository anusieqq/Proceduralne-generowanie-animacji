import math
import time
import numpy as np
from .schemas import MotionPlan, ARM_TYPES, schedule
from .ik import lock_feet

FPS = 30
JOINTS = ("spine", "head", "right_shoulder", "right_elbow", "left_shoulder", "left_elbow",
          "right_hip", "right_knee", "right_ankle", "left_hip", "left_knee", "left_ankle")
RIG = {
    "spine": (None, (0, 0, 0)), "head": ("spine", (0, .56, 0)),
    "right_shoulder": ("spine", (-.24, .43, 0)), "right_elbow": ("right_shoulder", (0, -.32, 0)),
    "left_shoulder": ("spine", (.24, .43, 0)), "left_elbow": ("left_shoulder", (0, -.32, 0)),
    "right_hip": (None, (-.13, 0, 0)), "right_knee": ("right_hip", (0, -.43, 0)),
    "right_ankle": ("right_knee", (0, -.43, 0)), "left_hip": (None, (.13, 0, 0)),
    "left_knee": ("left_hip", (0, -.43, 0)), "left_ankle": ("left_knee", (0, -.43, 0)),
}

def smooth(x):
    x = max(0., min(1., x))
    return x*x*(3-2*x)

def rotation(v):
    x, y, z = v
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]) @ np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]) @ np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])

def forward_kinematics(root, yaw, joints):
    positions, rotations = {}, {}
    root_rotation = rotation((0, yaw, 0))
    for name in JOINTS:
        parent, offset = RIG[name]
        base_pos = positions[parent] if parent else np.array(root)
        base_rot = rotations[parent] if parent else root_rotation
        positions[name] = base_pos + base_rot @ np.array(offset)
        rotations[name] = base_rot @ rotation(joints[name])
    for side in ("right", "left"):
        ankle = side + "_ankle"
        positions[side + "_foot"] = positions[ankle] + rotations[ankle] @ np.array([0, -.08, .10])
    return positions

def neutral():
    return {j: np.zeros(3) for j in JOINTS}

def generate(plan: MotionPlan, foot_lock=True):
    started = time.perf_counter()
    times = [(round(s*FPS), round(e*FPS)) for s,e in schedule(plan.actions)]
    segments = [{"type": a.type, "start": s/FPS, "end": e/FPS, "repetitions": a.repetitions,
                 "performed_repetitions": 0} for a,(s,e) in zip(plan.actions,times)]
    root = np.array([0., .94, 0.])
    yaw = 0.
    previous = neutral()
    body_previous = neutral()
    body_height = .94
    arm_state = {s: np.zeros(2) for s in ("right","left")}
    body_index = None
    body_start = 0
    arm_indices = {"right": None, "left": None}
    arm_initial = {}
    anchors = [None, None]
    previous_sway = np.zeros(2)
    frames = []
    for tick in range(max(e for _,e in times)):
        root[[0,2]] -= previous_sway
        sway = np.zeros(2)
        active = [i for i,(s,e) in enumerate(times) if s <= tick < e]
        for i in active:
            action = plan.actions[i]
            start,end = times[i]
            if action.type in ("wave","jump","squat"):
                segments[i]["performed_repetitions"] = int(math.floor((tick-start+1)*action.repetitions/(end-start)+1e-8))
            else:
                segments[i]["performed_repetitions"] = 1
        body = next((i for i in active if plan.actions[i].type not in ARM_TYPES), None)
        pose = neutral()
        height = .94
        contacts = [True, True]
        if body != body_index:
            body_previous = {j: previous[j].copy() for j in JOINTS}
            body_height = root[1]
            body_index = body
            body_start = tick
        if body is not None:
            action = plan.actions[body]
            start,end = times[body]
            t = (tick-start+1)/FPS
            u = (tick-start+1)/(end-start)
            kind = action.type
            if kind in ("walk", "run"):
                phase = 2*math.pi*(1.65 if kind == "walk" else 2.5)*(.7+.3*action.speed)*t
                amp = (.48 if kind == "walk" else .85)*action.intensity
                for side, sign in (("right",1),("left",-1)):
                    s = math.sin(phase)*sign
                    pose[side+"_hip"][0] = -amp*s
                    pose[side+"_knee"][0] = (.35 if kind == "walk" else .65)*max(0,-s)
                    pose[side+"_ankle"][0] = -pose[side+"_knee"][0]*.5
                    pose[side+"_shoulder"][0] = amp*s*.8
                    pose[side+"_elbow"][0] = -.16 if kind == "walk" else -1.
                pose["spine"][0] = .08 if kind == "walk" else .2
                pose["head"][1] = -.08*math.sin(phase)
                pose["spine"][2] = .045*math.sin(phase)*action.intensity
                sway = .025*action.intensity*math.sin(phase)*np.array([math.cos(yaw),-math.sin(yaw)])
                height += .012*abs(math.sin(phase))
                contacts = [math.cos(phase)<=0, math.cos(phase)>=0]
                envelope = min(1., t/.22, (end-tick)/FPS/.22)
                distance = (1.15 if kind == "walk" else 2.25)*action.speed*envelope/FPS
                direction = {"forward":0,"backward":math.pi,"left":math.pi/2,"right":-math.pi/2}[action.direction]
                root[0] += math.sin(yaw+direction)*distance
                root[2] += math.cos(yaw+direction)*distance
            elif kind == "turn":
                delta = (1 if action.direction == "left" else -1)*math.radians(action.angle)
                yaw += delta*(smooth(u)-smooth((tick-start)/(end-start)))
                pose["spine"][1] = .12*math.sin(math.pi*u)*(1 if delta>0 else -1)
                step = min(3,int(u*4))
                contacts = [step%2==1, step%2==0] if u < .94 else [True,True]
            elif kind in ("jump","squat"):
                cycle = (u*action.repetitions) % 1
                arc = max(0., math.sin(math.pi*cycle))
                bend = (.95*action.intensity*(.5-.5*math.cos(2*math.pi*action.repetitions*u))
                        if kind == "squat" else .4*math.sin(2*math.pi*cycle)**2*(1-arc))
                height -= .86*(1-math.cos(bend))
                if kind == "jump":
                    height += .32*action.intensity*arc**1.5
                    contacts = [arc<.08,arc<.08]
                for side in ("right","left"):
                    pose[side+"_hip"][0] = -bend
                    pose[side+"_knee"][0] = 2*bend
                    pose[side+"_ankle"][0] = -bend
                    pose[side+"_shoulder"][0] = -.6*(bend if kind=="squat" else arc)
                pose["spine"][0] = .25*bend
            blend = smooth(t/.22)
        else:
            blend = smooth((tick-body_start+1)/FPS/.22)
        # Blend body transitions independently from the arm channels.
        for j in JOINTS:
            if "shoulder" not in j and "elbow" not in j:
                pose[j] = body_previous[j]*(1-blend)+pose[j]*blend
        root[1] = body_height*(1-blend)+height*blend
        for side in ("right","left"):
            idx = next((i for i in active if plan.actions[i].type in ARM_TYPES and plan.actions[i].arm in (side,"both")), None)
            sign = -1 if side == "right" else 1
            if idx != arm_indices[side]:
                arm_initial[side] = arm_state[side].copy()
                arm_indices[side] = idx
            if idx is not None:
                a = plan.actions[idx]
                start,end = times[idx]
                u = (tick-start+1)/(end-start)
                blend_arm = smooth((tick-start+1)/FPS/.22) if a.type=="wave" else smooth(u)
                target = 0. if a.type=="lower_arm" else 2.45*a.intensity
                target_pose = np.array([sign*target, sign*(.25+.48*math.sin(2*math.pi*a.repetitions*u)) if a.type=="wave" else sign*.1*target])
                arm_state[side] = arm_initial[side]*(1-blend_arm)+target_pose*blend_arm
            shoulder, elbow = side+"_shoulder", side+"_elbow"
            pose[shoulder][2] = arm_state[side][0]
            pose[elbow][2] = arm_state[side][1]
            if idx is None and abs(arm_state[side][0])<.001:
                pose[shoulder][0] = previous[shoulder][0]*(1-blend)+pose[shoulder][0]*blend
                pose[elbow][0] = previous[elbow][0]*(1-blend)+pose[elbow][0]*blend
            elif idx is not None or abs(arm_state[side][0])>.001:
                pose[shoulder][0] *= 1-min(1,abs(arm_state[side][0])/2.0)
                pose[elbow][0] *= 1-min(1,abs(arm_state[side][0])/2.0)
        root[[0,2]] += sway
        previous_sway = sway
        if foot_lock:
            lock_feet(root, yaw, pose, contacts, anchors)
        previous = {j: pose[j].copy() for j in JOINTS}
        frames.append({"time": (tick+1)/FPS, "root": root.round(6).tolist(), "yaw": round(yaw,6),
                       "joints": {j: pose[j].round(6).tolist() for j in JOINTS}, "contacts": contacts,
                       "action": body if body is not None else -1, "active": active})
    return frames, segments, (time.perf_counter()-started)*1000
