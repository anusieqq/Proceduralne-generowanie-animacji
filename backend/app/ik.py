import math
import numpy as np

def unit(v):
    return v / max(float(np.linalg.norm(v)), 1e-9)

def matrix_to_euler(m):
    y = math.asin(float(np.clip(m[0,2], -1, 1)))
    if abs(math.cos(y)) > 1e-6:
        return np.array([math.atan2(-m[1,2],m[2,2]), y, math.atan2(-m[0,1],m[0,0])])
    return np.array([math.atan2(m[2,1],m[1,1]), y, 0.])

def bone_basis(direction, normal):
    y = -unit(direction)
    z = unit(np.cross(normal, y))
    x = unit(np.cross(y,z))
    return np.column_stack((x,y,z))

def lock_feet(root, yaw, pose, contacts, anchors):
    """Two-bone analytic IK. Anchors are world-space sole points."""
    from .engine import forward_kinematics, rotation
    points = forward_kinematics(root, yaw, pose)
    base = rotation((0,yaw,0))
    for k, side in enumerate(("right","left")):
        foot = points[side+"_foot"]
        if contacts[k]:
            if anchors[k] is None or anchors[k]["release"] > 0:
                anchors[k] = {"point": np.array([foot[0],0.,foot[2]]), "age":0, "release":0, "yaw":yaw}
            anchor = anchors[k]
            anchor["age"] += 1
            weight = min(1., anchor["age"]/3)
        elif anchors[k] is not None:
            anchor = anchors[k]
            anchor["release"] += 1
            if anchor["release"] > 2:
                anchors[k] = None
                continue
            weight = (3-anchor["release"])/3
        else:
            continue
        hip = points[side+"_hip"]
        foot_rotation = rotation((0,anchor["yaw"],0))
        ankle = anchor["point"] - foot_rotation @ np.array([0.,-.08,.10])
        delta = ankle-hip
        distance = float(np.clip(np.linalg.norm(delta), .001, .86))
        direction = unit(delta)
        forward = base @ np.array([0.,0.,1.])
        pole = unit(forward - direction*np.dot(forward,direction))
        normal = unit(np.cross(pole,direction))
        knee = hip + direction*(distance/2) + pole*math.sqrt(max(0., .43**2-(distance/2)**2))
        end = hip+direction*distance
        upper = bone_basis(knee-hip, normal)
        lower = bone_basis(end-knee, normal)
        rotations = (base.T @ upper, upper.T @ lower, lower.T @ foot_rotation)
        for joint, matrix in zip(("hip","knee","ankle"), rotations):
            key = side+"_"+joint
            target = matrix_to_euler(matrix)
            diff = (target-pose[key]+math.pi) % (2*math.pi)-math.pi
            pose[key] = pose[key]+weight*diff

