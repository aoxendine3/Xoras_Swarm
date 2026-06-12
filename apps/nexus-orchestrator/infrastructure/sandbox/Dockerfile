FROM python:3.12-alpine

# Install basic networking tools
RUN apk add --no-cache bash

# Create a non-privileged user
RUN addgroup -S labyrinthgroup && adduser -S labyrinthuser -G labyrinthgroup

# Install required Python libraries
RUN pip install --no-cache-dir paramiko requests

# Set up the workspace
WORKDIR /workspace
RUN chown labyrinthuser:labyrinthgroup /workspace

# Copy the custom Labyrinth engine
COPY labyrinth.py /app/labyrinth.py

# Switch to the non-privileged user
USER labyrinthuser

# Run the Cognitive Deception Engine
CMD ["python", "/app/labyrinth.py"]
