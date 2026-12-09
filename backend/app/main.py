from fastapi import FastAPI

app = FastAPI(title="Последняя электричка")


@app.get("/health")
def health() -> dict[str, str]:
    """Проверка живости приложения."""
    return {"status": "ok"}
