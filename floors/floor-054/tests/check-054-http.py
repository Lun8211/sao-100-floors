# MIT · ai_assisted: true · human_reviewed: true
"""Prove both connection reuse and old-save root switching without a browser."""
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import runpy

def check():
    test = Path(__file__).with_name("check-054-integrated.py")
    game = runpy.run_path(str(test))
    with TemporaryDirectory() as tmp, game["Server"](("127.0.0.1", 0), game["Handler"]) as srv:
        thread = Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        conn = HTTPConnection(*srv.server_address, timeout=5)
        try:
            conn.connect()
            first = conn.sock
            for version in ["base", "candidate", "base"]:
                type(srv).docs = Path(tmp) / version
                srv.docs.mkdir(exist_ok=True)
                (srv.docs / "version.js").write_text(version, encoding="ascii")
                conn.request("GET", "/version.js?run=1")
                response = conn.getresponse()
                assert response.status == 200
                assert response.getheader("Cache-Control") == "no-store"
                assert response.read().decode() == version
                assert conn.sock is first, "the browser must be able to reuse the TCP connection"
        finally:
            conn.close()
            srv.shutdown()
            thread.join()
    print("PASS one persistent connection, no-store, base -> candidate -> base")

if __name__ == "__main__":
    check()
