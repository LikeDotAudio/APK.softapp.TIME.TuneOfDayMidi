#!/usr/bin/env python3
# Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
# MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
import http.server
import socketserver
import os
import sys
import webbrowser

PORT = 8000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class CustomHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        # Serve from the script directory
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        # '/' is resolved to index.htm natively; alias the .html spellings too
        if self.path in ('/index.html', '/Index.html', '/Index.htm'):
            self.path = '/index.htm'
        return super().do_GET()

def run_server():
    port = PORT
    handler = CustomHTTPRequestHandler
    
    # Check for port conflicts and find the next available port
    while port < PORT + 100:
        try:
            # Allow reusing address to prevent "Address already in use" errors on restarts
            socketserver.TCPServer.allow_reuse_address = True
            with socketserver.TCPServer(("", port), handler) as httpd:
                url = f"http://localhost:{port}"
                print("======================================================")
                print("          🎵 Tune Of Day - Web Server 🎵              ")
                print("======================================================")
                print(f"  Server started successfully: {url}")
                print(f"  Serving files from: {DIRECTORY}")
                print("  Press Ctrl+C to terminate.")
                print("======================================================")
                
                # Attempt to open browser automatically
                try:
                    webbrowser.open(url)
                except Exception:
                    pass
                
                httpd.serve_forever()
                break
        except OSError:
            port += 1

if __name__ == "__main__":
    try:
        run_server()
    except KeyboardInterrupt:
        print("\nWeb server stopped. Goodbye!")
        sys.exit(0)
