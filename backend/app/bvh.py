import math
from .engine import JOINTS, FPS

# BVH uses centimetres and intrinsic XYZ rotations, matching the rig's Euler order.
def export_bvh(frames):
    children = {
        "Hips":[("Spine",(0,0,0),"spine"),("RightHip",(-.13,0,0),"right_hip"),("LeftHip",(.13,0,0),"left_hip")],
        "Spine":[("Head",(0,.56,0),"head"),("RightShoulder",(-.24,.43,0),"right_shoulder"),("LeftShoulder",(.24,.43,0),"left_shoulder")],
        "RightShoulder":[("RightElbow",(0,-.32,0),"right_elbow")],
        "LeftShoulder":[("LeftElbow",(0,-.32,0),"left_elbow")],
        "RightHip":[("RightKnee",(0,-.43,0),"right_knee")],
        "LeftHip":[("LeftKnee",(0,-.43,0),"left_knee")],
        "RightKnee":[("RightAnkle",(0,-.43,0),"right_ankle")],
        "LeftKnee":[("LeftAnkle",(0,-.43,0),"left_ankle")],
    }
    ends = {"Head":(0,.25,0),"RightElbow":(0,-.30,0),"LeftElbow":(0,-.30,0),
            "RightAnkle":(0,-.08,.1),"LeftAnkle":(0,-.08,.1)}
    lines, order = ["HIERARCHY"], []
    def visit(name, offset, joint, depth):
        pad = "  "*depth
        lines.append(pad+("ROOT " if depth==0 else "JOINT ")+name)
        lines.append(pad+"{")
        lines.append(pad+"  OFFSET "+" ".join(f"{v*100:.5f}" for v in offset))
        lines.append(pad+("  CHANNELS 6 Xposition Yposition Zposition Xrotation Yrotation Zrotation" if depth==0 else "  CHANNELS 3 Xrotation Yrotation Zrotation"))
        order.append(joint)
        for child,off,key in children.get(name,[]):
            visit(child,off,key,depth+1)
        if name in ends:
            lines.extend([pad+"  End Site",pad+"  {",pad+"    OFFSET "+" ".join(f"{v*100:.5f}" for v in ends[name]),pad+"  }"])
        lines.append(pad+"}")
    visit("Hips",(0,0,0),None,0)
    lines.extend(["MOTION",f"Frames: {len(frames)}",f"Frame Time: {1/FPS:.8f}"])
    for frame in frames:
        values = [v*100 for v in frame["root"]] + [0.,math.degrees(frame["yaw"]),0.]
        for joint in order[1:]:
            values.extend(math.degrees(v) for v in frame["joints"][joint])
        lines.append(" ".join(f"{v:.5f}" for v in values))
    return "\n".join(lines)+"\n"
