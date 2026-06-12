import docker
import os

try:
    # Use the socket we verified
    client = docker.DockerClient(base_url='unix://Users/ajoxendine68/.docker/run/docker.sock')
    print("Docker client connected successfully.")
    
    # Let's run a simple python command inside python:3.11-slim
    container = client.containers.run(
        image="python:3.11-slim",
        command=["python", "-c", "print('Hello from sandboxed Docker container!')"],
        detach=False,
        remove=True
    )
    print("Container output:")
    print(container.decode('utf-8'))
except Exception as e:
    print(f"Error: {e}")
