#!/usr/bin/env python3
"""Package and publish YouTube AI Subtitles to the Chrome Web Store via OAuth 2.0."""

import argparse
import http.server
import json
import os
import sys
import urllib.parse
import urllib.request
import zipfile

CONFIG_PATH = os.path.expanduser('~/.config/cws-publish/youtube-ai-subtitles.json')
REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCOPE = 'https://www.googleapis.com/auth/chromewebstore'
TOKEN_URL = 'https://oauth2.googleapis.com/token'


def load_config():
    if not os.path.exists(CONFIG_PATH):
        raise SystemExit(f'Config not found: {CONFIG_PATH}')
    with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
        return json.load(f)


def save_config(cfg):
    os.makedirs(os.path.dirname(CONFIG_PATH), exist_ok=True)
    with open(CONFIG_PATH, 'w', encoding='utf-8') as f:
        json.dump(cfg, f, indent=2)
    os.chmod(CONFIG_PATH, 0o600)


def http_json(url, data=None, headers=None, method=None):
    body = None
    req_headers = dict(headers or {})
    if data is not None:
        if isinstance(data, dict):
            body = urllib.parse.urlencode(data).encode('utf-8')
            req_headers.setdefault('Content-Type', 'application/x-www-form-urlencoded')
        else:
            body = data
    req = urllib.request.Request(url, data=body, headers=req_headers, method=method or ('POST' if body else 'GET'))
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode('utf-8', errors='replace')
        raise SystemExit(f'HTTP {e.code} from {url}: {err_body}')


def cmd_auth(args):
    cfg = load_config() if os.path.exists(CONFIG_PATH) else {}
    client_id = args.client_id or cfg.get('client_id')
    client_secret = args.client_secret or cfg.get('client_secret')
    extension_id = args.extension_id or cfg.get('extension_id', '')
    if not client_id or not client_secret:
        raise SystemExit('client_id and client_secret are required')

    port = args.port
    redirect_uri = f'http://localhost:{port}'
    auth_params = urllib.parse.urlencode({
        'client_id': client_id,
        'redirect_uri': redirect_uri,
        'response_type': 'code',
        'scope': SCOPE,
        'access_type': 'offline',
        'prompt': 'consent'
    })
    auth_url = f'https://accounts.google.com/o/oauth2/v2/auth?{auth_params}'

    captured = {'code': None, 'error': None}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if 'code' in qs:
                captured['code'] = qs['code'][0]
                msg = b'Authorization succeeded! You can close this tab.'
            else:
                captured['error'] = qs.get('error', ['unknown'])[0]
                msg = f'Authorization failed: {captured["error"]}'.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.end_headers()
            self.wfile.write(msg)

        def log_message(self, *_):
            pass

    print('Open this URL in Chrome/Edge (logged in as obaycoder@gmail.com):')
    print(auth_url)
    sys.stdout.flush()

    server = http.server.HTTPServer(('127.0.0.1', port), Handler)
    server.handle_request()
    server.server_close()

    if not captured['code']:
        raise SystemExit(f'OAuth failed: {captured["error"]}')

    token_res = http_json(TOKEN_URL, data={
        'client_id': client_id,
        'client_secret': client_secret,
        'code': captured['code'],
        'grant_type': 'authorization_code',
        'redirect_uri': redirect_uri
    })

    refresh_token = token_res.get('refresh_token')
    if not refresh_token:
        raise SystemExit(f'No refresh_token returned: {token_res}')

    cfg.update({
        'client_id': client_id,
        'client_secret': client_secret,
        'refresh_token': refresh_token,
        'extension_id': extension_id
    })
    save_config(cfg)
    print(f'Saved refresh_token to {CONFIG_PATH}')


def build_cws_zip():
    with open(os.path.join(REPO_DIR, 'manifest.json'), 'r', encoding='utf-8') as f:
        version = json.load(f)['version']
    out_zip = os.path.join(os.path.dirname(REPO_DIR), f'youtube-ai-subtitles-v{version}-cws.zip')
    include_dirs = ('background', 'content', 'popup', 'icons', '_locales')
    exclude_files = {'store-icon-128.png', '.DS_Store'}

    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
        zf.write(os.path.join(REPO_DIR, 'manifest.json'), 'manifest.json')
        for d in include_dirs:
            dp = os.path.join(REPO_DIR, d)
            for root, _, files in os.walk(dp):
                for fn in sorted(files):
                    if fn in exclude_files or fn.endswith('.DS_Store'):
                        continue
                    fp = os.path.join(root, fn)
                    zf.write(fp, os.path.relpath(fp, REPO_DIR))
    return out_zip, version


def get_access_token(cfg):
    token_res = http_json(TOKEN_URL, data={
        'client_id': cfg['client_id'],
        'client_secret': cfg['client_secret'],
        'refresh_token': cfg['refresh_token'],
        'grant_type': 'refresh_token'
    })
    return token_res['access_token']


def cmd_status(args):
    cfg = load_config()
    pub_id = args.publisher_id or cfg.get('publisher_id')
    ext_id = args.extension_id or cfg.get('extension_id')
    if not pub_id or not ext_id:
        raise SystemExit('publisher_id and extension_id are required in config')
    access_token = get_access_token(cfg)
    url = f'https://chromewebstore.googleapis.com/v2/publishers/{pub_id}/items/{ext_id}:fetchStatus'
    res = http_json(url, headers={'Authorization': f'Bearer {access_token}'}, method='GET')
    print(json.dumps({
        'published': res.get('publishedItemRevisionStatus'),
        'submitted': res.get('submittedItemRevisionStatus')
    }, ensure_ascii=False, indent=2))


def cmd_publish(args):
    cfg = load_config()
    pub_id = args.publisher_id or cfg.get('publisher_id')
    ext_id = args.extension_id or cfg.get('extension_id')
    if not pub_id:
        raise SystemExit('publisher_id is missing in config (pass --publisher-id)')
    if not ext_id:
        raise SystemExit('extension_id is missing in config')

    access_token = get_access_token(cfg)

    zip_path, version = build_cws_zip()
    print(f'Packaged v{version}: {zip_path}')

    with open(zip_path, 'rb') as f:
        zip_bytes = f.read()

    upload_url = f'https://chromewebstore.googleapis.com/upload/v2/publishers/{pub_id}/items/{ext_id}:upload'
    upload_res = http_json(
        upload_url,
        data=zip_bytes,
        headers={
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/zip'
        },
        method='POST'
    )
    print('Upload result:', json.dumps(upload_res, ensure_ascii=False))
    if upload_res.get('uploadState') == 'FAILED':
        raise SystemExit(1)

    if not args.upload_only:
        publish_url = f'https://chromewebstore.googleapis.com/v2/publishers/{pub_id}/items/{ext_id}:publish'
        publish_res = http_json(
            publish_url,
            data=b'{}',
            headers={
                'Authorization': f'Bearer {access_token}',
                'Content-Type': 'application/json'
            },
            method='POST'
        )
        print('Publish result:', json.dumps(publish_res, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest='cmd', required=True)

    p_auth = sub.add_parser('auth')
    p_auth.add_argument('--client-id')
    p_auth.add_argument('--client-secret')
    p_auth.add_argument('--extension-id', default='')
    p_auth.add_argument('--port', type=int, default=8765)
    p_auth.set_defaults(func=cmd_auth)

    p_pub = sub.add_parser('publish')
    p_pub.add_argument('--publisher-id')
    p_pub.add_argument('--extension-id')
    p_pub.add_argument('--upload-only', action='store_true')
    p_pub.set_defaults(func=cmd_publish)

    p_st = sub.add_parser('status')
    p_st.add_argument('--publisher-id')
    p_st.add_argument('--extension-id')
    p_st.set_defaults(func=cmd_status)

    args = parser.parse_args()
    args.func(args)


if __name__ == '__main__':
    main()
