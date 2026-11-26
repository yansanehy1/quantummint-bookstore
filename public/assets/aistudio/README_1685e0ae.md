# QuantumMint

Audiobook platform where educators publish books with narration synchronized to formulas,
diagrams and step-by-step solutions. See `docs/architecture.md` for design and known gaps.

## Run with Docker

```bash
cd infra
docker compose up --build
```

Open http://localhost (via nginx) or http://localhost:5173 (frontend directly).


## Run locally (no Docker)

Start each service in its own terminal:

```bash
cd services/tts-service && npm install && npm run dev        # :7001
cd services/voice-clone-service && npm install && npm run dev # :7002
cd services/content-service && npm install && npm run dev     # :7003
cd services/media-sync-service && npm install && npm run dev  # :7004
cd frontend && npm install && npm run dev                     # :5173
```

The frontend proxies `/api/<service>/` to the matching port. Opening
`http://localhost:5173` shows a demo chapter. To load a saved chapter, use
`http://localhost:5173/?book=<bookId>&chapter=<chapterId>`.

## Quick API check

```bash
curl -s -X POST localhost:7001/tts/synthesize -H 'Content-Type: application/json' \
  -d '{"text":"Kinematics: $$v = u + at$$. Solve it."}'
```
