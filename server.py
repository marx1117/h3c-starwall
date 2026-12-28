#!/usr/bin/env python3
"""H3C 存储产品线年会 · 蓝金星光签到墙 — Python 标准库单端口服务。"""
import html
import json
import os
import queue
import random
import re
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(ROOT, "static")
DATA_DIR = os.path.join(ROOT, "data")
DATA_FILE = os.path.join(DATA_DIR, "signins.json")

GOAL = 600
TITLE = "聚力存芯 · 羊帆起航"
DEPARTMENTS = [
    "存储测试部",
    "存储软件开发部",
    "存储维护部",
    "存储系统部",
    "存储硬件与OEM产品开发部",
    "存储产品线",
]
DEPT_KEYWORDS = [
    ("产品线", "存储产品线"),
    ("软件开发", "存储软件开发部"),
    ("硬件", "存储硬件与OEM产品开发部"),
    ("OEM", "存储硬件与OEM产品开发部"),
    ("测试", "存储测试部"),
    ("维护", "存储维护部"),
    ("运维", "存储维护部"),
    ("系统", "存储系统部"),
    ("研发", "存储软件开发部"),
]


def match_dept(raw):
    """把导入文本里的部门名归一到真实部门列表；无法识别返回 None。"""
    s = re.sub(r"\s+", "", str(raw or ""))
    if not s:
        return None
    for d in DEPARTMENTS:
        if s == d:
            return d
    up = s.upper()
    for key, d in DEPT_KEYWORDS:
        if key.upper() in up:
            return d
    if len(s) >= 3:
        hits = [d for d in DEPARTMENTS if s in d or d in s]
        if len(hits) == 1:
            return hits[0]
    return None


def normalize_dept(raw, default=None):
    return match_dept(raw) or default or DEPARTMENTS[0]
BLESSINGS = [
    "每一比特都算数，每一份努力都闪光！",
    "存得下星辰大海，载得起万家灯火！",
    "RAID 护体数据稳，容灾双活岁岁安！",
    "快照留住好时光，备份守住全年旺！",
    "烦恼重删掉，快乐装满仓！",
    "时延一路走低，幸福一路飙升！",
    "集群稳如泰山，扩容一键到位！",
    "EC 冗余护周全，团队协作大团圆！",
    "告警零新增，系统不抖动，安稳过大年！",
    "7×24 小时不停摆，365 天好运常在！",
    "全闪加速启新程，好运永远不“掉线”！",
    "羊帆起航正当时，福气满仓新征程！",
]
MILESTONES = {100, 300, 500, 600}
SURNAMES = list("张王李赵刘陈杨黄周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾")
GIVEN = [
    "宇航", "明轩", "浩然", "思远", "欣怡", "晚舟", "一鸣", "予安", "嘉禾", "清越",
    "子涵", "若曦", "景行", "书瑶", "奕辰", "沐阳", "知微", "星河", "云舒", "承泽",
    "亦舟", "锦程", "安然", "思齐", "嘉宁", "泽宇", "语桐", "致远", "清欢", "启明",
]
SUBSCRIBER_MAX = 96

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
}


class AppState:
    def __init__(self):
        self.lock = threading.RLock()
        self.records = []
        self.seq = 0
        self.total_calls = 0
        self.clients = {}
        self.contacts = {}
        self.contact_phones = {}
        self.subscribers = []
        self.last_starcall = {}
        self.pending_calls = 0
        self.last_firework = {}
        self.last_fw_event = 0.0
        self.fw_names = []
        self.fw_power = 0
        self.last_quake_client = {}
        self.last_quake_global = 0.0
        self.last_danmaku = {}
        self.interaction_enabled = True
        self._load()
        self._start_aggregator()

    def _load(self):
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            records = data.get("records", [])
            if isinstance(records, list):
                self.records = [r for r in records if isinstance(r, dict) and r.get("name")]
                self.seq = max([int(r.get("seq", 0)) for r in self.records] + [0])
            for r in self.records:
                if r.get("client_id"):
                    self.clients[r["client_id"]] = r
                if r.get("name"):
                    self.contacts[r["name"]] = normalize_dept(r.get("dept"))
            for c in data.get("contacts", []):
                if isinstance(c, dict) and c.get("name"):
                    self.contacts[c["name"]] = normalize_dept(c.get("dept"))
                    if c.get("phone4"):
                        self.contact_phones[c["name"]] = str(c["phone4"])[:4]
            self.total_calls = int(data.get("total_calls", 0))
        except (OSError, ValueError, TypeError):
            pass

    def save(self):
        try:
            os.makedirs(DATA_DIR, exist_ok=True)
            payload = {
                "records": self.records,
                "contacts": [{"name": k, "dept": v, "phone4": self.contact_phones.get(k, "")}
                             for k, v in self.contacts.items()],
                "total_calls": self.total_calls,
            }
            tmp = DATA_FILE + ".tmp.%d" % os.getpid()
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, DATA_FILE)
        except OSError as exc:
            print("save failed:", exc, flush=True)

    def _start_aggregator(self):
        def loop():
            while True:
                time.sleep(0.6)
                with self.lock:
                    delta = self.pending_calls
                    self.pending_calls = 0
                    total = self.total_calls
                if delta > 0:
                    self.broadcast("starcall", {"delta": delta, "total_calls": total})

        t = threading.Thread(target=loop, daemon=True)
        t.start()

    def add_subscriber(self):
        q = queue.Queue(maxsize=SUBSCRIBER_MAX)
        with self.lock:
            self.subscribers.append(q)
        return q

    def remove_subscriber(self, q):
        with self.lock:
            try:
                self.subscribers.remove(q)
            except ValueError:
                pass

    def broadcast(self, event, payload):
        frame = "event: %s\ndata: %s\n\n" % (event, json.dumps(payload, ensure_ascii=False))
        with self.lock:
            subs = list(self.subscribers)
        dead = []
        for q in subs:
            try:
                q.put_nowait(frame)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(frame)
                except (queue.Full, queue.Empty):
                    dead.append(q)
            except Exception:
                dead.append(q)
        if dead:
            with self.lock:
                for q in dead:
                    try:
                        self.subscribers.remove(q)
                    except ValueError:
                        pass

    @staticmethod
    def public_record(r):
        return {
            "seq": int(r.get("seq", 0)),
            "name": r.get("name", ""),
            "dept": r.get("dept", ""),
            "msg": r.get("msg", ""),
            "ts": r.get("ts", 0),
            "source": r.get("source", "real"),
        }

    def dept_counts(self):
        d = {k: 0 for k in DEPARTMENTS}
        for r in self.records:
            dept = normalize_dept(r.get("dept"))
            d[dept] = d.get(dept, 0) + 1
        return d

    def snapshot(self):
        with self.lock:
            return self._snapshot_locked()

    def _snapshot_locked(self):
        return {
            "ok": True,
            "count": len(self.records),
            "goal": GOAL,
            "total_calls": self.total_calls,
            "interaction_enabled": self.interaction_enabled,
            "dept_counts": self.dept_counts(),
            "recent": [self.public_record(r) for r in self.records[-20:][::-1]],
            "info": {
                "title": TITLE,
                "goal": GOAL,
                "departments": list(DEPARTMENTS),
            },
        }

    def suggest(self, q):
        q = (q or "").strip().lower()
        with self.lock:
            items = [{"name": n, "dept": d} for n, d in self.contacts.items()]
        if q:
            prefix = [x for x in items if x["name"].lower().startswith(q)]
            contains = [x for x in items if q in x["name"].lower() and not x["name"].lower().startswith(q)]
            prefix.sort(key=lambda x: x["name"])
            contains.sort(key=lambda x: x["name"])
            return prefix + contains
        return items

    def checkin(self, body):
        name = str(body.get("name") or "").strip()
        dept = normalize_dept(body.get("dept"))
        msg = str(body.get("msg") or "").strip()
        phone4 = str(body.get("phone4") or "").strip()[:4]
        client_id = str(body.get("client_id") or "").strip()[:80]
        if not name or len(name) > 20:
            return 400, {"ok": False, "code": "BAD_NAME", "message": "姓名需为 1~20 个字"}
        with self.lock:
            if name in self.contacts and not body.get("dept"):
                dept = self.contacts[name]
        if not msg:
            msg = random.choice(BLESSINGS)
        if len(msg) > 100:
            msg = msg[:100]
        if not client_id:
            client_id = "anon-" + str(abs(hash((name, dept, phone4))))

        with self.lock:
            if client_id in self.clients:
                return 200, {
                    "ok": True,
                    "duplicate": True,
                    "record": self.public_record(self.clients[client_id]),
                    "count": len(self.records),
                    "dept_counts": self.dept_counts(),
                }
            if phone4:
                for r in self.records:
                    if (r.get("name") == name and r.get("dept") == dept
                            and r.get("phone4") == phone4):
                        return 200, {
                            "ok": True,
                            "duplicate": True,
                            "record": self.public_record(r),
                            "count": len(self.records),
                            "dept_counts": self.dept_counts(),
                        }
            self.seq += 1
            rec = {
                "seq": self.seq,
                "name": name,
                "dept": dept,
                "msg": msg,
                "ts": int(time.time() * 1000),
                "source": "real",
                "phone4": phone4,
                "client_id": client_id,
            }
            self.records.append(rec)
            self.clients[client_id] = rec
            self.contacts[name] = dept
            self.save()
            count = len(self.records)
            dc = self.dept_counts()
            self.broadcast("checkin", {
                "record": {
                    "seq": rec["seq"],
                    "name": rec["name"],
                    "dept": rec["dept"],
                    "msg": rec["msg"],
                    "ts": rec["ts"],
                    "source": rec["source"],
                },
                "count": count,
                "dept_counts": dc,
            })
            if count in MILESTONES:
                self.broadcast("firework", {"power": 4, "names": [name], "milestone": count})
            return 200, {
                "ok": True,
                "duplicate": False,
                "record": self.public_record(rec),
                "count": count,
                "dept_counts": dc,
            }

    def action(self, body):
        atype = str(body.get("type") or "").strip()
        client_id = str(body.get("client_id") or "").strip()[:80] or "anon-client"
        name = str(body.get("name") or "星友").strip()[:20] or "星友"
        now = time.monotonic()
        is_admin = client_id == "admin-console"

        with self.lock:
            if not self.interaction_enabled and not is_admin:
                return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": 3000,
                             "message": "互动已由主持人暂停"}
            if atype == "starcall":
                last = self.last_starcall.get(client_id, 0.0)
                remain = 0.12 - (now - last)
                if remain > 0 and not is_admin:
                    return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": int(remain * 1000) + 1}
                self.last_starcall[client_id] = now
                try:
                    delta = int(body.get("delta", 1))
                except (TypeError, ValueError):
                    delta = 1
                delta = max(1, min(20, delta))
                self.total_calls += delta
                self.pending_calls += delta
                return 200, {"ok": True, "delta": delta, "total_calls": self.total_calls}

            if atype == "firework":
                last = self.last_firework.get(client_id, 0.0)
                remain = 15.0 - (now - last)
                if remain > 0 and not is_admin:
                    return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": int(remain * 1000) + 1}
                self.last_firework[client_id] = now
                try:
                    power = int(body.get("power", 1))
                except (TypeError, ValueError):
                    power = 1
                power = max(1, min(5, power))
                if now - self.last_fw_event <= 2.0 and self.fw_names:
                    self.fw_names.append(name)
                    self.fw_power = min(12, self.fw_power + power)
                    merged = True
                else:
                    self.fw_names = [name]
                    self.fw_power = power
                    merged = False
                self.last_fw_event = now
                out = {"power": self.fw_power, "names": list(self.fw_names)}
                if merged:
                    out["merged"] = True
                self.broadcast("firework", out)
                return 200, {"ok": True, "power": self.fw_power, "merged": merged}

            if atype == "quake":
                last_c = self.last_quake_client.get(client_id, 0.0)
                remain_c = 45.0 - (now - last_c)
                if remain_c > 0 and not is_admin:
                    return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": int(remain_c * 1000) + 1}
                remain_g = 12.0 - (now - self.last_quake_global)
                if remain_g > 0 and not is_admin:
                    return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": int(remain_g * 1000) + 1}
                self.last_quake_client[client_id] = now
                self.last_quake_global = now
                self.broadcast("quake", {"by": name})
                return 200, {"ok": True, "by": name}

            if atype == "danmaku":
                last = self.last_danmaku.get(client_id, 0.0)
                remain = 8.0 - (now - last)
                if remain > 0 and not is_admin:
                    return 429, {"ok": False, "code": "COOLDOWN", "remain_ms": int(remain * 1000) + 1}
                text = str(body.get("text") or "").strip()
                if not text:
                    return 400, {"ok": False, "code": "BAD_TEXT", "message": "弹幕不能为空"}
                if len(text) > 36:
                    return 400, {"ok": False, "code": "BAD_TEXT", "message": "弹幕最多 36 字"}
                self.last_danmaku[client_id] = now
                safe = html.escape(text, quote=True)
                self.broadcast("danmaku", {"text": safe, "name": name})
                return 200, {"ok": True, "text": safe}

            return 400, {"ok": False, "code": "BAD_TYPE", "message": "未知互动类型"}

    def import_text(self, body):
        """导入真实通讯录总表：每行须带真实部门（Excel/CSV 粘贴），无需选择默认部门。"""
        text = str(body.get("text") or "")
        replace = bool(body.get("replace"))
        parsed = []
        skipped = 0
        for idx, raw_line in enumerate(text.splitlines()):
            line = raw_line.strip().lstrip("\ufeff")
            if not line:
                continue
            parts = [p.strip() for p in re.split(r"\t|[,，;；、]|\s+", line) if p.strip()]
            if not parts:
                continue
            if idx == 0 and "姓名" in parts[0] and any("部门" in p or "手机" in p for p in parts[1:]):
                continue
            dept_idx = None
            dept = None
            for i in range(1, min(4, len(parts))):
                m = match_dept(parts[i])
                if m:
                    dept_idx, dept = i, m
                    break
            name = parts[0]
            if dept_idx is None or not (1 <= len(name) <= 20):
                skipped += 1
                continue
            phone4 = ""
            for p in parts[dept_idx + 1:]:
                digits = re.sub(r"\D", "", p)
                if len(digits) >= 4:
                    phone4 = digits[-4:]
                    break
            parsed.append((name, dept, phone4))
        with self.lock:
            before = len(self.contacts)
            if replace:
                self.contacts = {}
                self.contact_phones = {}
            added = 0
            updated = 0
            for name, dept, phone4 in parsed:
                if name not in self.contacts:
                    added += 1
                elif self.contacts[name] != dept:
                    updated += 1
                self.contacts[name] = dept
                if phone4:
                    self.contact_phones[name] = phone4
            total = len(self.contacts)
            self.save()
        return 200, {
            "ok": True, "added": added, "updated": updated, "total": total,
            "before": before, "rows": len(parsed), "skipped": skipped,
            "replace": replace,
        }

    def contact_update(self, body):
        name = str(body.get("name") or "").strip()
        dept = normalize_dept(body.get("dept"))
        with self.lock:
            if name not in self.contacts:
                return 404, {"ok": False, "message": "联系人不存在"}
            self.contacts[name] = dept
            self.save()
        return 200, {"ok": True, "name": name, "dept": dept}

    def contact_delete(self, body):
        name = str(body.get("name") or "").strip()
        with self.lock:
            existed = name in self.contacts
            self.contacts.pop(name, None)
            self.contact_phones.pop(name, None)
            if existed:
                self.save()
            total = len(self.contacts)
        return 200, {"ok": True, "removed": 1 if existed else 0, "total": total}

    def contacts_list(self):
        with self.lock:
            items = [{"name": n, "dept": d, "phone4": self.contact_phones.get(n, "")}
                     for n, d in sorted(self.contacts.items(), key=lambda x: x[1])]
        return 200, {"ok": True, "total": len(items), "items": items}

    def clear_contacts(self):
        with self.lock:
            n = len(self.contacts)
            self.contacts = {}
            self.contact_phones = {}
            self.save()
        return 200, {"ok": True, "removed": n, "total": 0}

    def simulate(self, body):
        try:
            n = int(body.get("n", 5))
        except (TypeError, ValueError):
            n = 5
        n = max(1, min(200, n))
        effect = str(body.get("effect") or "")
        names = []
        created = []
        with self.lock:
            existing = {r["name"] for r in self.records}
            for _ in range(n):
                for _attempt in range(30):
                    name = random.choice(SURNAMES) + random.choice(GIVEN)
                    if name not in existing and name not in names:
                        break
                dept = random.choice(DEPARTMENTS)
                self.seq += 1
                rec = {
                    "seq": self.seq,
                    "name": name,
                    "dept": dept,
                    "msg": random.choice(BLESSINGS),
                    "ts": int(time.time() * 1000),
                    "source": "demo",
                    "phone4": "",
                    "client_id": "",
                }
                self.records.append(rec)
                created.append(rec)
                names.append(name)
            self.save()
            count = len(self.records)
            dc = self.dept_counts()
        for r in created:
            self.broadcast("checkin", {
                "record": {
                    "seq": r["seq"],
                    "name": r["name"],
                    "dept": r["dept"],
                    "msg": r["msg"],
                    "ts": r["ts"],
                    "source": "demo",
                },
                "count": count,
                "dept_counts": dc,
            })
        if effect == "firework":
            self.broadcast("firework", {"power": min(8, 2 + n // 3), "names": names[:8]})
        elif effect == "quake":
            self.broadcast("quake", {"by": names[-1]})
        return 200, {"ok": True, "added": n, "count": count, "dept_counts": dc, "names": names[:10]}

    def clear_demo(self):
        with self.lock:
            before = len(self.records)
            self.records = [r for r in self.records if r.get("source") != "demo"]
            removed = before - len(self.records)
            self.clients = {r["client_id"]: r for r in self.records if r.get("client_id")}
            self.save()
            snap = self._snapshot_locked()
        self.broadcast("sync", snap)
        return 200, {"ok": True, "removed": removed, **snap}

    def interaction_toggle(self, body):
        enabled = bool(body.get("enabled", True))
        with self.lock:
            self.interaction_enabled = enabled
        return 200, {"ok": True, "enabled": enabled}

    def reset(self, body):
        if str(body.get("confirm") or "") != "RESET":
            return 400, {"ok": False, "code": "NEED_CONFIRM", "message": "请传入 confirm: 'RESET'"}
        with self.lock:
            self.records = []
            self.seq = 0
            self.total_calls = 0
            self.pending_calls = 0
            self.clients = {}
            self.last_starcall = {}
            self.last_firework = {}
            self.last_fw_event = 0.0
            self.fw_names = []
            self.fw_power = 0
            self.last_quake_client = {}
            self.last_quake_global = 0.0
            self.last_danmaku = {}
            self.save()
            snap = self._snapshot_locked()
        self.broadcast("reset", snap)
        return 200, {"ok": True, **snap}


STATE = AppState()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "H3CStarWall/1.0"

    def log_message(self, fmt, *args):
        print("[%s] %s" % (self.log_date_time_string(), fmt % args), flush=True)

    def _send_json(self, code, obj):
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def _send_file(self, rel):
        rel = rel.lstrip("/")
        path = os.path.abspath(os.path.join(STATIC_DIR, rel))
        if not path.startswith(STATIC_DIR + os.sep) or not os.path.isfile(path):
            self._send_json(404, {"ok": False, "message": "Not Found"})
            return
        ext = os.path.splitext(path)[1].lower()
        with open(path, "rb") as f:
            raw = f.read()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(ext, "application/octet-stream"))
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            length = 0
        if length <= 0:
            return {}
        if length > 1024 * 1024:
            return None
        try:
            body = self.rfile.read(length).decode("utf-8")
            obj = json.loads(body)
            return obj if isinstance(obj, dict) else {}
        except (OSError, ValueError, UnicodeDecodeError):
            return None

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        if path == "/api/state":
            self._send_json(200, STATE.snapshot())
            return
        if path == "/api/health":
            self._send_json(200, {"ok": True, "service": "h3c-starwall"})
            return
        if path == "/api/contacts/suggest":
            q = (qs.get("q") or [""])[0]
            self._send_json(200, {"ok": True, "items": STATE.suggest(q)[:8]})
            return
        if path == "/api/contacts":
            code, result = STATE.contacts_list()
            self._send_json(code, result)
            return
        if path == "/api/events":
            self._sse()
            return
        pages = {
            "/": "index.html",
            "/index.html": "index.html",
            "/screen": "screen.html",
            "/admin": "admin.html",
        }
        if path in pages:
            self._send_file(pages[path])
            return
        if path.startswith("/static/"):
            self._send_file(path[len("/static/"):])
            return
        self._send_json(404, {"ok": False, "message": "Not Found"})

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        body = self._read_json()
        if body is None:
            self._send_json(400, {"ok": False, "code": "BAD_JSON", "message": "请求格式错误"})
            return
        routes = {
            "/api/checkin": STATE.checkin,
            "/api/action": STATE.action,
            "/api/admin/import_text": STATE.import_text,
            "/api/admin/clear_contacts": lambda _b: STATE.clear_contacts(),
            "/api/admin/contact_update": STATE.contact_update,
            "/api/admin/contact_delete": STATE.contact_delete,
            "/api/admin/simulate": STATE.simulate,
            "/api/admin/clear_demo": lambda _b: STATE.clear_demo(),
            "/api/admin/reset": STATE.reset,
            "/api/admin/interaction_toggle": STATE.interaction_toggle,
        }
        fn = routes.get(path)
        if fn is None:
            self._send_json(404, {"ok": False, "message": "Not Found"})
            return
        code, result = fn(body)
        self._send_json(code, result)

    def _sse(self):
        q = STATE.add_subscriber()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        try:
            snap = STATE.snapshot()
            frame = "event: sync\ndata: %s\n\n" % json.dumps(snap, ensure_ascii=False)
            self.wfile.write(frame.encode("utf-8"))
            self.wfile.flush()
            while True:
                try:
                    item = q.get(timeout=15)
                    self.wfile.write(item.encode("utf-8"))
                except queue.Empty:
                    self.wfile.write(b": heartbeat\n\n")
                self.wfile.flush()
        except (OSError, ConnectionResetError, BrokenPipeError):
            pass
        finally:
            STATE.remove_subscriber(q)


def main():
    port = int(os.environ.get("PORT") or "8080")
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    server.daemon_threads = True
    server.allow_reuse_address = True
    print("H3C StarWall listening on 0.0.0.0:%d" % port, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
