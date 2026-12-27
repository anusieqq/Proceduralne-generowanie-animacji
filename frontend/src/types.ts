export type Vec3 = [number, number, number]
export type Joint = 'spine' | 'head' | 'right_shoulder' | 'right_elbow' | 'left_shoulder' | 'left_elbow' | 'right_hip' | 'right_knee' | 'right_ankle' | 'left_hip' | 'left_knee' | 'left_ankle'
export type Action = { type: string; duration: number; start: number | null; direction: string; speed: number; intensity: number; repetitions: number; arm: string; angle: number }
export type Frame = { time: number; root: Vec3; yaw: number; joints: Record<Joint, Vec3>; contacts: boolean[]; action: number; finger_curl?: {right:number;left:number}; active?: number[] }
export type Segment = { type: string; start: number; end: number; repetitions: number }
export type Result = {
  mode: 'demo' | 'gemini' | 'edited'; foot_lock: boolean; model: string | null; plan: { actions: Action[] }; fps: number
  frames: Frame[]; segments: Segment[]; duration: number
  timing: { ai_ms: number | null; engine_ms: number }
  metrics: {
    smoothness: { mean_speed: number; mean_acceleration: number; mean_jerk: number }
    feet: { mean_slide_per_sample: number; max_slide_per_sample: number; contact_samples: number; contact_method: string }
    plan: { order_ok: boolean; actions_executed: number; actions_expected: number; repetitions_executed: number; repetitions_ok: boolean; repetitions_scheduled: number; repetitions_requested: number }
    stability: { finite: boolean; min_root_height: number; max_root_height: number }
    accuracy: { trajectory_endpoint_error_m: number | null; turn_error_deg: number | null }
    chart: { time: number; speed: number }[]
  }
}
export type Example = { id: string; prompt: string }
export const labels: Record<string, string> = { idle:'Bezruch', walk:'Chodzenie', run:'Bieganie', stop:'Zatrzymanie', turn:'Obrót', raise_arm:'Uniesienie ręki', lower_arm:'Opuszczenie ręki', wave:'Machanie', jump:'Podskok', squat:'Przysiad' }
