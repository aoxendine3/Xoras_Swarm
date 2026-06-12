import docker
import time
import requests

try:
    client = docker.DockerClient(base_url='unix://Users/ajoxendine68/.docker/run/docker.sock')
    print("Docker client connected.")
    
    # Start a container that runs a sleep command
    print("Starting container with 5s sleep...")
    container = client.containers.run(
        image="python:3.11-slim",
        command=["python", "-c", "import time; print('Start'); time.sleep(5); print('End')"],
        detach=True
    )
    
    # Wait with a shorter timeout (2s)
    try:
        print("Waiting for container with 2s timeout...")
        result = container.wait(timeout=2)
        print("Container finished normally:", result)
    except Exception as e:
        print(f"Caught expected timeout exception: {type(e).__name__} - {e}")
        print("Killing and removing container...")
        container.kill()
        
    # Get logs
    logs = container.logs().decode('utf-8')
    print("Logs:")
    print(logs)
    
    # Clean up
    container.remove(force=True)
    print("Container removed.")
    
except Exception as e:
    print(f"Error: {e}")
