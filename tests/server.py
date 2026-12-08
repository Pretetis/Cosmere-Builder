"""Servidor estático para os testes (Playwright).

Igual ao `python -m http.server`, mas com fila de conexões maior: no Windows a
fila padrão (5) recusa conexões quando o site pede dezenas de SVGs de uma vez.
"""
import functools
import http.server
import sys
from pathlib import Path


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
    root = Path(__file__).resolve().parent.parent
    handler = functools.partial(QuietHandler, directory=str(root))
    with Server(('127.0.0.1', port), handler) as httpd:
        httpd.serve_forever()
