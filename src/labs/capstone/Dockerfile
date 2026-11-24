FROM python:3.12-slim
WORKDIR /srv
RUN useradd --system --no-create-home bot
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ app/
USER bot
ENV TOP_K=3
HEALTHCHECK CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health')"
CMD ["python", "-m", "uvicorn", "service:app", "--app-dir", "app", "--host", "0.0.0.0", "--port", "8000"]
