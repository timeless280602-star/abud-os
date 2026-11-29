from __future__ import annotations

import argparse
import logging


def main() -> None:
    from .config import Settings

    p = argparse.ArgumentParser(prog="abud-server", description="ABUD Server (opsional)")
    p.add_argument("--host", help="alamat bind (default 127.0.0.1)")
    p.add_argument("--port", type=int)
    p.add_argument("--print-token", action="store_true", help="tampilkan token untuk ditempel di ABUD lalu keluar")
    args = p.parse_args()
    s = Settings.from_env()
    if args.print_token:
        print(s.token)
        return
    if args.host:
        s.host = args.host
    if args.port:
        s.port = args.port
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    import uvicorn

    from .app import create_app

    uvicorn.run(create_app(s), host=s.host, port=s.port, proxy_headers=False, server_header=False)


if __name__ == "__main__":
    main()
