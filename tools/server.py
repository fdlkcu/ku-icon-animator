"""Tiny local web server for Mac (and Linux), started by "Buka-di-Mac.command".

Serves this folder at http://localhost:8000 (or the next free port) and opens the browser.
Close the Terminal window to stop it.
"""

import functools
import http.server
import os
import socketserver
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".json": "application/json",
        ".wasm": "application/wasm",
    }

    def end_headers(self):
        # Always send the newest version, so edits show up after a normal refresh.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # keep the window quiet


def main():
    handler = functools.partial(Handler, directory=ROOT)
    for port in range(8000, 8021):
        try:
            server = socketserver.TCPServer(("127.0.0.1", port), handler)
            break
        except OSError:
            continue
    else:
        print("Tidak bisa membuka port 8000-8020. Restart komputer lalu coba lagi.")
        return
    url = f"http://localhost:{port}/"
    print(f"\n  Ku Icon Animator sudah jalan di {url}")
    print("  JANGAN tutup jendela ini selama app dipakai.")
    print("  Selesai? Tutup jendela ini saja.\n")
    if os.environ.get("KU_NO_BROWSER") != "1":
        webbrowser.open(url)
    with server:
        server.serve_forever()


if __name__ == "__main__":
    main()
