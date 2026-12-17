FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY worker.py lifecycle.py qwen_bridge.py qwen_protocol.py ./
CMD ["python", "worker.py", "start"]
