# AI Motion Studio

MVP proceduralnego generowania ruchu humanoida z opisów po polsku lub angielsku. Gemini interpretuje tekst do walidowanego planu JSON. Własny silnik wylicza pozycję miednicy i rotacje stawów, a Three.js odtwarza próbki na hierarchicznym modelu geometrycznym.

## Architektura

- `backend/app/ai.py` komunikuje się z Gemini przez oficjalny Google Gen AI SDK i żąda odpowiedzi zgodnej ze schematem Pydantic.
- `schemas.py` waliduje typy, zakresy i ograniczenia planu.
- `demo.py` zawiera jawne, deterministyczne przykłady.
- `engine.py` oblicza ruch w 30 Hz, sinusoidy kończyn, przejścia i transformacje szkieletu. `ik.py` rozwiązuje kontakt stóp metodą analityczną.
- `metrics.py` oblicza pozycje stawów przez kinematykę prostą i różnice skończone. `bvh.py` i `experiments.py` obsługują eksport oraz eksperymenty.
- `frontend/src` zawiera interfejs React, scenę Three.js, odtwarzacz i wykres Recharts.
- `backend/tests` zawiera testy oraz przykładowe prompty.

## Wymagania

Python 3.11 lub nowszy, Node.js 20.19+ lub 22.12+, npm oraz przeglądarka z WebGL. Klucz Gemini jest opcjonalny.

## Instalacja w PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm --prefix frontend ci
Copy-Item .env.example .env
```

## Gemini API

W Google AI Studio otwórz https://aistudio.google.com/apikey i utwórz klucz API w projekcie z dostępnym bezpłatnym limitem. Nie włączaj rozliczeń ani nie podpinaj karty, jeśli chcesz pozostać przy bezpłatnym poziomie. Dostępność zależy od regionu i projektu.

W pliku `.env` ustaw lokalnie

```dotenv
GEMINI_API_KEY=twoj_klucz
GEMINI_MODEL=gemini-3.5-flash-lite
```

Według [cennika Google](https://ai.google.dev/gemini-api/docs/pricing) sprawdzonego 27 grudnia 2026 r. model `gemini-3.5-flash-lite` ma bezpłatne wejście i wyjście w Free Tier. [Limity](https://ai.google.dev/gemini-api/docs/rate-limits) mogą się zmieniać. Aplikacja nie włącza rozliczeń i nie gwarantuje uprawnień projektu. W projekcie rozliczanym wywołania mogą podlegać opłatom. Klucz pozostaje wyłącznie w backendzie, a `.env` jest ignorowany przez Git. Opis ruchu jest wysyłany do Google w trybie Gemini. Szczegóły przetwarzania danych opisują [warunki Google](https://ai.google.dev/gemini-api/terms).

## Uruchomienie

Z katalogu głównego

```powershell
.\.venv\Scripts\python.exe scripts/dev.py
```

Otwórz http://127.0.0.1:5173 . Ctrl+C kończy oba serwery. Można je również uruchomić osobno w dwóch terminalach.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
npm --prefix frontend run dev
```

Vite przekazuje żądania `/api` do portu 8000. Dokumentacja API jest dostępna pod http://127.0.0.1:8000/docs .

## Tryb demonstracyjny

Bez klucza aplikacja korzysta z przygotowanych planów. Wybierz przykład i naciśnij „Generuj animację”. Dowolny tekst wymaga klucza Gemini. Obsługiwane są też wybrane angielskie odpowiedniki przykładów. Wyniki są oznaczone jako demonstracyjne. Błędy Gemini, w tym HTTP 429, są wyświetlane w interfejsie.

Przykładowe polecenia

- Postać idzie powoli do przodu.
- Postać obraca się w lewo i podnosi prawą rękę.
- Postać wykonuje dwa podskoki.
- Postać robi trzy przysiady, a potem biegnie do przodu.
- Postać idzie do przodu, zatrzymuje się, obraca w lewo, podnosi prawą rękę i macha nią trzy razy.

W widoku 3D przeciągaj myszą, aby obracać kamerę, i używaj kółka do zoomu. Oś czasu pozwala przewijać ruch. Przycisk Rig przełącza znaczniki szkieletu.

## Edycja i eksport

Po wygenerowaniu wybierz „Edytuj plan / eksportuj”. W edytorze można zmieniać parametry, dodawać i usuwać czynności, zmieniać kolejność oraz przeciągać segmenty i ich prawe krawędzie na osi czasu. Pusty początek oznacza wykonanie po dotychczas zaplanowanych czynnościach. Czynności ciała mogą nakładać się na gesty lewej i prawej ręki. Dwa ruchy tego samego obszaru nie mogą się nakładać.

„Zastosuj plan” przelicza animację lokalnie w backendzie, bez wywołania Gemini. Edytor umożliwia import i eksport JSON oraz eksport BVH. BVH zawiera szkielet główny z rotacjami XYZ i pozycją w centymetrach. Szczegóły palców są wizualizowane w scenie i nie są obecnie eksportowane do BVH.

Przełączniki sceny pokazują tor miednicy, sam szkielet lub model. Blokowanie stóp IK można wyłączyć w edytorze, aby porównać wyniki. Opcja uwzględnienia poprzedniego planu przekazuje go Gemini przy kolejnym poleceniu.

## Eksperymenty

W sekcji „Eksperymenty” wpisz do ośmiu poleceń, ustaw liczbę powtórzeń i wybierz demo lub Gemini. Wybranie Gemini wysyła każde polecenie i każde powtórzenie do API. Wyniki zawierają wykresy, plany do porównania i wczytania oraz eksport CSV z planami JSON.

Opcjonalne wzorce zawierają po jednym wierszu typów czynności dla każdego polecenia, na przykład `walk, stop, turn`. F1 porównuje liczności typów czynności z ręcznym wzorcem. Zgodność kolejności jest liczona osobno. Bez wzorca wynik semantyczny pozostaje pusty.

## Metryki i ograniczenia

Prędkość, przyspieszenie i jerk są średnimi normami różnic skończonych pozycji stawów w jednostkach SI. Poślizg to poziome przesunięcie stopy między próbkami oznaczonymi jako podparcie. Podparcie jest szacowane na podstawie fazy ruchu. Analityczne IK dwóch kości blokuje szacowany punkt podparcia w przestrzeni świata. Cel jest ograniczany do zasięgu nogi, a przejścia kontaktu są wygładzane. Brak fizycznej symulacji kontaktu, więc wynik należy interpretować orientacyjnie. Zgodność kolejności i powtórzeń dotyczy wykonanych segmentów oraz faz silnika. Stabilność sprawdza skończoność danych i zakres wysokości miednicy. Błąd toru porównuje koniec ruchu z nominalną drogą przy stałej prędkości, więc obejmuje również efekt rozpędzania i hamowania. Błąd obrotu porównuje orientację końcową z kątem planu. Czas silnika obejmuje przygotowanie próbek, a czas AI obejmuje żądanie i walidację.

Postać ma prosty szkielet geometryczny. Brakuje symulacji fizycznej i kolizji. IK obejmuje nogi i korzysta z szacowanych faz kontaktu. Ruch jest interpolowany między próbkami, a przejścia są przybliżone. Dalszy rozwój może wykorzystać funkcję kinematyki prostej do dodania IK.

## Testy

```powershell
.\.venv\Scripts\python.exe -m pytest -q
npm --prefix frontend run build
```

Testy API używają lokalnych danych i symulują przekroczenie limitu. Rzeczywiste wywołanie Gemini wymaga własnego klucza.

Test komunikacji bez klucza Gemini na automatycznie wybranych portach

```powershell
.\.venv\Scripts\python.exe scripts/smoke.py
```
