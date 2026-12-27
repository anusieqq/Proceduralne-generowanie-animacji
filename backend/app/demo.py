from .schemas import Action, MotionPlan

EXAMPLES = [
    {"id": "parallel", "prompt": "Postać idzie do przodu i jednocześnie macha prawą ręką trzy razy.", "actions": [
        {"type":"walk","duration":4,"speed":.7},
        {"type":"wave","start":0,"arm":"right","repetitions":3,"duration":4}]},
    {"id": "walk", "prompt": "Postać idzie powoli do przodu.", "actions": [
        {"type": "walk", "duration": 3, "speed": 0.6}, {"type": "stop", "duration": 0.6}]},
    {"id": "turn", "prompt": "Postać obraca się w lewo i podnosi prawą rękę.", "actions": [
        {"type": "turn", "direction": "left", "angle": 90, "duration": 1.2},
        {"type": "raise_arm", "arm": "right", "duration": 1}]},
    {"id": "jump", "prompt": "Postać wykonuje dwa podskoki.", "actions": [
        {"type": "jump", "repetitions": 2, "duration": 2.4}]},
    {"id": "sequence", "prompt": "Postać idzie do przodu, zatrzymuje się, obraca w lewo, podnosi prawą rękę i macha nią trzy razy.", "actions": [
        {"type": "walk", "duration": 3, "speed": 0.7}, {"type": "stop", "duration": 0.6},
        {"type": "turn", "direction": "left", "angle": 90, "duration": 1.2},
        {"type": "raise_arm", "arm": "right", "duration": 1},
        {"type": "wave", "arm": "right", "repetitions": 3, "duration": 2.1},
        {"type": "lower_arm", "arm": "right", "duration": 0.9}]},
    {"id": "squat", "prompt": "Postać robi trzy przysiady, a potem biegnie do przodu.", "actions": [
        {"type": "squat", "repetitions": 3, "duration": 3.6},
        {"type": "run", "duration": 2, "speed": 1.2}, {"type": "stop", "duration": 0.7}]}
]

def demo_plan(prompt: str) -> MotionPlan:
    # Demo uses explicit presets and a small set of exact English equivalents.
    aliases = {
        "the character walks slowly forward.": "walk",
        "the character turns left and raises the right arm.": "turn",
        "the character jumps twice.": "jump",
    }
    normalized = prompt.strip().casefold()
    key = aliases.get(normalized)
    for example in EXAMPLES:
        if example["prompt"].casefold() == normalized or example["id"] == key:
            return MotionPlan(actions=[Action(**a) for a in example["actions"]])
    raise ValueError("Tryb demonstracyjny obsługuje gotowe przykłady. Wybierz przykład lub skonfiguruj klucz Gemini.")
