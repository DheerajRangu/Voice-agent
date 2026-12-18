FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY migrations migrations
COPY alembic.ini bootstrap.py ./
USER 10001:10001
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8017","--no-access-log","--no-proxy-headers","--ws-max-size","1048576"]
