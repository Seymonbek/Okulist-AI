FROM python:3.11-slim

WORKDIR /app
COPY bot/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY api/app ./api_app
COPY bot/app ./app

CMD ["python", "-m", "app.main"]

