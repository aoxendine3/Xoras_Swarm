import os
import sys
import requests
from requests.auth import HTTPBasicAuth

# Usage: python3 wp_publisher.py <WP_URL> <USERNAME> <APP_PASSWORD>

def publish_to_wordpress(url, username, password, title, content_file, image_path):
    print(f"Publishing '{title}' to {url}...")
    
    # 1. Upload Media
    media_url = f"{url}/wp-json/wp/v2/media"
    headers = {
        'Content-Disposition': f'attachment; filename="{os.path.basename(image_path)}"'
    }
    with open(image_path, 'rb') as img:
        res_media = requests.post(media_url, auth=HTTPBasicAuth(username, password), headers=headers, data=img)
        if res_media.status_code != 201:
            print("Failed to upload image:", res_media.text)
            return
        featured_media_id = res_media.json()['id']
        print(f"Image uploaded successfully. Media ID: {featured_media_id}")

    # 2. Upload Post
    with open(content_file, 'r') as f:
        content = f.read()

    post_url = f"{url}/wp-json/wp/v2/posts"
    post_data = {
        'title': title,
        'content': content,
        'status': 'draft', # Create as draft for review
        'featured_media': featured_media_id,
        'categories': [1] # Default category
    }

    res_post = requests.post(post_url, auth=HTTPBasicAuth(username, password), json=post_data)
    if res_post.status_code == 201:
        post_link = res_post.json()['link']
        print(f"Success! Post created at: {post_link}")
    else:
        print("Failed to create post:", res_post.text)

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: python3 wp_publisher.py <WP_URL> <USERNAME> <APP_PASSWORD>")
        sys.exit(1)
        
    WP_URL = sys.argv[1]
    WP_USER = sys.argv[2]
    WP_PASS = sys.argv[3]
    
    # Hardcoded paths from the Genesis Swarm execution
    CONTENT_FILE = "/Users/ajoxendine68/.gemini/antigravity/scratch/genesis_script.md"
    IMAGE_FILE = "/Users/ajoxendine68/.gemini/antigravity/brain/f3e347bd-e9ae-4419-ba36-33b4a769f71e/genesis_first_light_1780560473960.png"
    
    if os.path.exists(CONTENT_FILE) and os.path.exists(IMAGE_FILE):
        publish_to_wordpress(WP_URL, WP_USER, WP_PASS, "The Tearing of the Veil: Genesis", CONTENT_FILE, IMAGE_FILE)
    else:
        print("Error: Genesis content files not found.")
