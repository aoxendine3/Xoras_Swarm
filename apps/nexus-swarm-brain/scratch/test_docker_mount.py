import docker
import os

try:
    client = docker.DockerClient(base_url='unix://Users/ajoxendine68/.docker/run/docker.sock')
    print("Docker client connected.")
    
    # Let's create a test file in the allowed base path
    base_path = "/Users/ajoxendine68/Documents/GitHub/Active"
    test_file_path = os.path.join(base_path, "docker_mount_test_file.txt")
    with open(test_file_path, "w") as f:
        f.write("Mount success! Hello from host file.")
        
    print(f"Wrote test file to {test_file_path}")
    
    # Mount the active folder
    # We mount the host directory to the same path inside the container
    container = client.containers.run(
        image="python:3.11-slim",
        command=["cat", test_file_path],
        volumes={
            base_path: {
                "bind": base_path,
                "mode": "rw"
            }
        },
        detach=False,
        remove=True
    )
    print("Container output:")
    print(container.decode('utf-8'))
    
    # Clean up
    if os.path.exists(test_file_path):
        os.remove(test_file_path)
        print("Cleaned up test file.")
except Exception as e:
    print(f"Error: {e}")
