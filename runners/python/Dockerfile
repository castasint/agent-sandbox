FROM python:3.12-slim
RUN groupadd -r runner && useradd -r -g runner runner
RUN pip install --no-cache-dir numpy pandas matplotlib requests
WORKDIR /tmp
USER runner
CMD ["python3", "--version"]
