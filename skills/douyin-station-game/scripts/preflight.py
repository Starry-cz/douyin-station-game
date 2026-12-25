#!/usr/bin/env python3
"""抖音小站预检。只读本地输入，不解包到磁盘、不执行作品、不访问平台。"""
import argparse
import json
import math
import re
import stat
import struct
import sys
import zipfile
import zlib
from pathlib import Path, PurePosixPath

# 2026-12-24 核对官方 1.3.0 references/checklist.md，单位为字节。
MIB = 1024 * 1024
LIMITS = dict(zipExclusive=50*MIB, expanded=256*MIB, entries=10000,
              pathBytes=1024, codeFile=16*MIB, codeTotal=64*MIB)
ROOT_FILES = ("game.js", "game.json", "project.config.json")
CODE = {".js", ".mjs", ".cjs", ".json"}
TEXT = CODE | {".html", ".htm", ".css", ".svg"}
# 音频增量单独标版本。静态线索不等同于官方转换后的 common.runtime-audio 判定。
AUDIO_RULES = "douyin-interact-bridge-skill 1.3.1 / references/resources.md"
MP3_PREFIX = 64 * 1024
OTHER_AUDIO = {".wav", ".ogg", ".aac", ".m4a", ".flac", ".opus", ".weba", ".aif", ".aiff"}
AUDIO_NODES = (r"(?:Oscillator|BiquadFilter|IIRFilter|StereoPanner|Panner|Convolver|Delay|"
               r"DynamicsCompressor|WaveShaper|ConstantSource)")
AUDIO_CALL = re.compile(
    rf"(?:\.\s*(create(?:{AUDIO_NODES}|PeriodicWave))\s*(?:\?\.\s*)?|"
    rf"\bnew\s+({AUDIO_NODES}Node|PeriodicWave)\s*)\(")
JS_SKIP = re.compile(r"""//[^\r\n]*|/\*.*?(?:\*/|\Z)|'[^'\r\n]*'|"[^"\r\n]*"|`[^`]*`""", re.S)
# 静态命中只能提示复核。避免把 XML 命名空间和普通注释当真实请求。
REMOTE = re.compile(
    r"""(?:\b(?:src|href|poster)\s*[:=]|\b(?:fetch|import|WebSocket|url|EventSource)\s*\(|"""
    r"""@import\s+|\b(?:from|import)\s+|(?:\burl\b|["']url["'])\s*:|"""
    r"""\.open\s*\(\s*["'](?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)["']\s*,)"""
    r"""\s*["'\x60]?(?:https?:|wss?:)?//[^\s"'<>]+""", re.I)
DY_CALL = re.compile(r"\bdy\s*(?:\?\.|\.)\s*(enterDetail|setBtnVisibility|loadArchive|saveArchive)\s*(?:\?\.\s*)?\(")
MANUAL = [
    "Feed 静音单击可玩，双击、快连、拖动、长按无专属动作或奖励，详情可正常操作。",
    "按 SDK 快照核对布局与命中区，验证原生控件、左侧返回、详情右侧 44pt 及底部手势。",
    "同实例进出保留真实进度，测独立详情冷启动、暂停恢复、断网缺图、读档失败与慢读合并。",
    "若有 BGM，宿主开声滑入 Feed 不点按即听到，原生统一开关有效。另查循环、台词、离屏与恢复。帧头不能代替实听和官方校验。",
    "对同一最终产物完成官方校验、双 DPR 全量自检、截图复核和投稿状态确认。已投稿不得覆盖更新。"
]


def parse_json(raw):
    def invalid(value):
        raise ValueError("非法 JSON 数值 " + value)
    return json.loads(raw.decode("utf-8-sig"), parse_constant=invalid)


def valid_path(name):
    return (name and len(name.encode("utf-8")) <= LIMITS["pathBytes"]
            and not re.match(r"^[A-Za-z]:", name) and "\\" not in name and "\0" not in name
            and not any(p in ("", ".", "..") for p in name.removesuffix("/").split("/")))


def mp3_rate(prefix):
    """仅检查开头两帧的 Layer III 帧头和长度，不扫描标签内伪同步字，不解码。"""
    pos = 0
    if prefix.startswith(b"ID3"):
        if len(prefix) < 10 or prefix[3] not in (2, 3, 4) or max(prefix[6:10]) > 127:
            return None
        # ID3v2 标签长度每字节只有低 7 位有效，不含头和可选的 v2.4 尾。
        pos = 10 + sum(byte << shift for byte, shift in zip(prefix[6:10], (21, 14, 7, 0)))
        if prefix[3] == 4 and prefix[5] & 0x10:
            if prefix[pos:pos+10] != b"3DI" + prefix[3:10]:
                return None
            pos += 10
    rate = None
    for _ in range(2):
        if pos + 4 > len(prefix):
            return None
        sync, flags, fmt, mode = prefix[pos:pos+4]
        version, bitrate, sample = (flags >> 3) & 3, fmt >> 4, (fmt >> 2) & 3
        # 检查 11 位帧同步、Layer III 和保留值。无法推算帧长的自由码率也交人工核查。
        if (sync != 255 or (flags & 0xe6) != 0xe2 or version == 1 or sample == 3
                or bitrate in (0, 15) or (mode & 3) == 2):
            return None
        # MPEG-1 / 2 / 2.5。逐帧读取码率和填充位，允许 VBR。
        hz = (44100, 48000, 32000)[sample] // {3: 1, 2: 2, 0: 4}[version]
        if rate is not None and hz != rate:
            return None
        rate = hz
        if version == 3:
            kbps = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)[bitrate]
            pos += 144000 * kbps // hz
        else:
            kbps = (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)[bitrate]
            pos += 72000 * kbps // hz
        pos += (fmt >> 1) & 1
    return rate if pos <= len(prefix) else None


def image_header(file):
    """读取实际图像头和宽高。图像内容、裁切与完整解码另由预览页复核。"""
    with file.open("rb") as f:
        h = f.read(24)
        if h[:8] == b"\x89PNG\r\n\x1a\n" and h[8:16] == b"\0\0\0\rIHDR":
            return "png", *struct.unpack(">II", h[16:24])
        if h[:2] == b"\xff\xd8":
            f.seek(2)
            while f.read(1) == b"\xff":
                marker = f.read(1)
                while marker == b"\xff":
                    marker = f.read(1)
                if not marker or marker[0] in (0xDA, 0xD9):
                    break
                length = int.from_bytes(f.read(2), "big")
                if length < 2:
                    break
                if marker[0] in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
                    _, height, width = struct.unpack(">BHH", f.read(5))
                    return "jpg", width, height
                f.seek(length-2, 1)
    raise ValueError("未读到 PNG/JPG 图像头")


class Audit:
    def __init__(self, path):
        self.data = dict(target=path.name, rules="douyin-interact-bridge-skill 1.3.0 / 2026-12-24",
                         audioRules=AUDIO_RULES, limits=LIMITS, metrics={}, errors=[], pending=[], warnings=[],
                         manual=MANUAL, officialCheck="未运行", onlineStatus="未查询")
        self.metrics = self.data["metrics"]
        self.metrics.update(layoutSamples=0, declaredSubmitted=None, saveBytes=None,
                            mp3RatesHz={}, mp3Unverified=0)
        self.errors = self.data["errors"]
        self.pending = self.data["pending"]
        self.warnings = self.data["warnings"]
        self.calls = set()
        self.entry_calls = set()

    def audio_file(self, name, stream):
        rate = mp3_rate(stream.read(MP3_PREFIX))
        if rate is None:
            self.metrics["mp3Unverified"] += 1
            self.audio_hints.append(name + " 前 64 KiB 无法确认连续两帧 MP3，核对标签、完整解码与采样率")
            return
        counts = self.metrics["mp3RatesHz"]
        counts[str(rate)] = counts.get(str(rate), 0) + 1
        if rate != 44100:
            self.audio_hints.append(f"{name} MP3 帧头为 {rate} Hz，正式音频需转为 44.1 kHz MP3 后复听")

    def scan(self, name, raw):
        text = raw.decode("utf-8-sig", errors="replace")
        if name == "game.js" and not text.strip():
            self.errors.append("game.js 入口脚本为空或只含空白")
        remote = REMOTE.search(text)
        if remote:
            # 不回显 URL、查询参数或存档内容。
            self.pending.append(f"{name}:{text.count(chr(10), 0, remote.start())+1} 疑似外部资源或请求，需查断网表现")
        for key in ("watchSafeArea", "onSafeAreaChange", "loadArchive", "saveArchive",
                    "enterDetail", "setBtnVisibility", "onLifecycleChange", "showModal", "showToast"):
            if key in text:
                self.calls.add(key)
        for match in DY_CALL.finditer(text):
            self.entry_calls.add((name, match.group(1)))
        if re.search(r"\.woff2\b", text, re.I):
            self.pending.append(name + " 疑似引用 WOFF2，检查并替换为合规字体")
        if re.search(r"data:image/webp[;,]", text, re.I):
            self.warnings.append(name + " 内嵌 WebP，转正式工程时核对编译支持并准备 PNG/JPG")
        embedded = re.search(r"data:audio/(?:x-)?(wav|ogg|aac|mp4|flac|opus|webm|aiff)[;,]", text, re.I)
        if embedded:
            self.warnings.append(f"{name} 内嵌 {embedded[1].upper()}，正式交付改为 44.1 kHz MP3 并复听")
        if PurePosixPath(name).suffix.lower() in (".js", ".mjs", ".cjs", ".htm", ".html") and AUDIO_CALL.search(text):
            # 跳过常见注释、字符串和转义，保留行号。动态调用、模板插值等仍需人工核对。
            code = JS_SKIP.sub(lambda m: " " + "\n" * m[0].count("\n"), re.sub(r"\\[^\r\n]", "  ", text))
            found = AUDIO_CALL.search(code)
            if found:
                self.audio_hints.append(f"{name}:{code.count(chr(10), 0, found.start())+1} "
                                        f"疑似运行时音频处理 {found[1] or found[2]}，核对实际调用、构建前预制与 "
                                        "common.runtime-audio 官方转换结果")
        if re.search(r"\b(?:dblclick|ondblclick)\b", text, re.I):
            self.pending.append(name + " 存在双击处理，核对 Feed 是否绑定该行为")

    def inspect_files(self, files, package):
        # files 为路径到字节数的映射。ZIP 的条目统计另含显式目录。
        self.audio_hints = self.pending if package else self.warnings
        if package:
            for name in ROOT_FILES:
                if not files.get(name):
                    self.errors.append(name + " 根文件缺失或为空，不能用源码或技能分发包投稿")
        total = 0
        for name, size in files.items():
            ext = PurePosixPath(name).suffix.lower()
            if ext in CODE:
                total += size
                if size > LIMITS["codeFile"]:
                    (self.errors if package else self.warnings).append(name + " 超过 16 MiB 代码文件上限")
            if ext in OTHER_AUDIO:
                self.warnings.append(name + " 正式交付移出母带，播放素材转为 44.1 kHz MP3 并复听")
            if ext in (".webp", ".woff2"):
                msg = {".webp": "平台编译可能剔除，改 PNG/JPG", ".woff2": "正式包不能保留 WOFF2"}[ext]
                (self.errors if package and ext == ".woff2" else self.warnings).append(name + " " + msg)
        self.metrics["codeBytes"] = total
        if total > LIMITS["codeTotal"]:
            (self.errors if package else self.warnings).append("JS/JSON 合计超过 64 MiB")

    def configs(self, files, read):
        for name in ROOT_FILES[1:]:
            if not files.get(name):
                continue
            try:
                doc = parse_json(read(name))
                if not isinstance(doc, dict):
                    raise ValueError("根值须为对象")
            except (ValueError, RecursionError) as exc:
                self.errors.append(f"{name} 格式错误 {exc}")
                continue
            if name != "game.json":
                continue
            for field in ("deviceOrientation", "feedOrientation"):
                if doc.get(field, "portrait") not in ("portrait", "landscape"):
                    self.errors.append("game.json 方向无效 " + field)
            orientation = doc.get("feedOrientation", doc.get("deviceOrientation", "portrait"))
            self.metrics["feedOrientation"] = orientation
            custom = doc.get("customDetailEntryButton")
            self.metrics["customDetailEntryButton"] = custom if type(custom) is bool else None
            if "customDetailEntryButton" in doc and type(custom) is not bool:
                self.errors.append("customDetailEntryButton 须为布尔值")
            if orientation == "landscape" and custom is not False:
                self.errors.append("横屏 Feed 必须常驻平台主按钮，customDetailEntryButton 须为 false")
            subs = doc.get("subPackages", doc.get("subpackages", []))
            if not isinstance(subs, list):
                self.errors.append("game.json 分包列表格式错误")
                continue
            roots = set()
            for sub in subs:
                root = sub.get("root") if isinstance(sub, dict) else None
                if not isinstance(root, str) or not valid_path(root):
                    self.errors.append("分包根路径无效")
                    continue
                root = root.removesuffix("/")
                if root in roots or not files.get(root + "/game.js"):
                    self.errors.append("分包路径重复或缺少 game.js " + root)
                roots.add(root)

    def archive(self, path):
        self.data["kind"] = "zip"
        self.metrics["zipBytes"] = size = path.stat().st_size
        if size >= LIMITS["zipExclusive"]:
            self.errors.append("ZIP 必须严格小于 50 MiB，已停止读取")
            return
        with zipfile.ZipFile(path) as z:
            entries = z.infolist()
            expanded = sum(e.file_size for e in entries)
            self.metrics.update(entries=len(entries), expandedBytes=expanded)
            if expanded > LIMITS["expanded"]:
                self.errors.append("解压总量超过 256 MiB")
            if len(entries) > LIMITS["entries"]:
                self.errors.append("ZIP 条目超过 10,000，含目录")
            if self.errors:
                return
            files, seen = {}, set()
            for item in entries:
                name = item.orig_filename
                if not valid_path(name) or name.removesuffix("/") in seen:
                    self.errors.append("路径不规范、重复或超过 1024 字节 " + name[:120])
                    continue
                seen.add(name.removesuffix("/"))
                if stat.S_ISLNK(item.external_attr >> 16) or item.flag_bits & 1:
                    self.errors.append("无法核验链接或加密条目 " + name)
                if not item.is_dir():
                    files[name] = item.file_size
            self.inspect_files(files, True)
            if self.errors:
                return
            self.configs(files, z.read)
            # 不提取也不运行包内文件。逐块读到结尾触发 zipfile 的完整性检查。
            for name, size in files.items():
                if PurePosixPath(name).suffix.lower() in TEXT and size <= LIMITS["codeFile"]:
                    self.scan(name, z.read(name))
                else:
                    if PurePosixPath(name).suffix.lower() in TEXT:
                        self.pending.append("超大文本未静态扫描 " + name)
                    with z.open(name) as f:
                        if PurePosixPath(name).suffix.lower() == ".mp3":
                            self.audio_file(name, f)
                        while f.read(1024*1024):
                            pass
            self.metrics["zipRead"] = "完成"

    def local(self, path):
        self.data["kind"] = "directory" if path.is_dir() else "html"
        self.pending.append("仅本地预查，未取得正式 ZIP，包体和最终内容仍待核")
        if not path.is_dir() and path.suffix.lower() not in (".html", ".htm"):
            raise ValueError("仅接受本地 HTML、目录或 ZIP")
        base = path if path.is_dir() else path.parent
        files = {}
        for f in path.rglob("*") if path.is_dir() else [path]:
            if f.is_symlink():
                self.warnings.append("跳过链接 " + f.name)
            elif f.is_file():
                files[f.relative_to(base).as_posix()] = f.stat().st_size
        self.metrics.update(files=len(files), sourceBytes=sum(files.values()))
        package = "game.json" in files and "index.html" not in files
        self.inspect_files(files, package)
        if package and not self.errors:
            self.configs(files, lambda name: (base/name).read_bytes())
        for name, size in files.items():
            if PurePosixPath(name).suffix.lower() == ".mp3":
                with (base/name).open("rb") as f:
                    self.audio_file(name, f)
            if PurePosixPath(name).suffix.lower() in TEXT:
                if size <= LIMITS["codeFile"]:
                    self.scan(name, (base/name).read_bytes())
                else:
                    self.pending.append(name + " 超过本地单文件扫描范围，需另查外部引用")

    def draft(self, path, save):
        doc = {}
        if path:
            doc = parse_json(path.read_bytes())
            if not isinstance(doc, dict):
                raise ValueError("投稿资料必须为 JSON 对象")
            submitted = doc.get("alreadySubmitted")
            if submitted is True:
                self.errors.append("已投稿，原作品禁止再上传更新或再次投稿")
            elif submitted is not False:
                self.pending.append("尚未核实投稿历史，不能当作新作品")
            self.metrics["declaredSubmitted"] = submitted if type(submitted) is bool else None
            title = doc.get("title")
            if not isinstance(title, str) or not title.strip():
                self.pending.append("缺少标题")
            else:
                self.metrics["titleLength"] = len(title)
                if len(title) > 30:
                    self.errors.append("标题超过 30 字")
            topics = doc.get("topics")
            self.metrics["topicFound"] = isinstance(topics, list) and "#抖音小站" in topics
            if not self.metrics["topicFound"]:
                self.pending.append("在设置话题中单独核对 #抖音小站")
            name = doc.get("cover")
            if not isinstance(name, str) or not name.strip():
                self.pending.append("缺少封面")
            else:
                cover = path.parent/name
                try:
                    kind, w, h = image_header(cover)
                    self.metrics["cover"] = dict(format=kind, width=w, height=h)
                    if cover.suffix.lower() not in ((".jpg", ".jpeg") if kind == "jpg" else (".png",)):
                        self.errors.append("封面扩展名与图像头不符")
                    if min(w, h) <= 0 or w*16 != h*9:
                        self.errors.append("供给封面须为 9:16，另查 3:4 裁切")
                except (OSError, ValueError, struct.error):
                    self.errors.append("封面不存在或未读到 PNG/JPG 图像头")
            if type(doc.get("usesCloudSave")) is not bool:
                self.pending.append("未说明是否使用跨次云存档")
        else:
            self.pending.append("缺少投稿资料，无法核对标题、封面、话题、存档需求及一次投稿状态")
        if "saveArchive" in self.calls and "loadArchive" not in self.calls:
            self.pending.append("发现云档写入线索但未发现读档调用，核对先成功读档再写")
        if doc.get("usesCloudSave") is False and any(method in ("loadArchive", "saveArchive")
                                                    for _, method in self.entry_calls):
            self.pending.append("草稿声明不使用云档，但发现 dy 云档调用线索，请核实实际执行路径")
        if doc.get("usesCloudSave") is True and not save:
            self.pending.append("未提供云档快照，需核实单份容量")
        if save:
            size = save.stat().st_size
            self.metrics["saveBytes"] = size
            # 文档仅写 500 KB。保留两种换算之间的待核区间，不能自定服务端边界。
            if size > 512000:
                self.errors.append("云存档超过 500 KB 的两种常用换算上限")
            else:
                try:
                    if not save.read_bytes().decode("utf-8-sig").strip():
                        self.pending.append("存档样本为空，缺少实际进度快照")
                except UnicodeDecodeError:
                    self.errors.append("存档样本必须是实际发送的 UTF-8 文本")
                if size > 500000:
                    self.pending.append("云档在 500000 与 512000 字节之间，需缩减或核实 SDK 字节口径")
            if doc.get("usesCloudSave") is False:
                self.pending.append("已提供云档但草稿声明不使用，请核对")

    def layout(self, path):
        """只判断已导出的矩形，不猜 pt 到逻辑像素的缩放。"""
        def rect(a):
            if not (isinstance(a, list) and len(a) == 4 and
                    all(type(n) in (int, float) and math.isfinite(n) for n in a)
                    and a[0] < a[2] and a[1] < a[3]):
                raise ValueError("请提供有效的 [左,上,右,下] 矩形")
            return a

        samples = parse_json(path.read_bytes())
        if not isinstance(samples, list) or not samples:
            raise ValueError("布局须为非空数组")
        self.metrics["layoutSamples"] = len(samples)
        for i, row in enumerate(samples, 1):
            if not isinstance(row, dict) or row.get("scene") not in ("feed", "detail"):
                raise ValueError("场景须为 feed 或 detail")
            scene = row["scene"]
            label = f"布局 {i} {scene} "
            if not row.get("safeArea") or not isinstance(row.get("avoidAreas"), list) or not row.get("hits"):
                self.pending.append(label + "缺少安全区、避让信息或命中矩形")
                continue
            left, top, right, bottom = rect(row["safeArea"])
            avoid = [rect(a) for a in row["avoidAreas"]]
            if scene == "detail":
                # 右边界已由项目按当前设备映射。其他场景不沿用 44pt。
                edge = row.get("right44ptStart")
                if type(edge) in (int, float) and math.isfinite(edge):
                    right = min(right, edge)
                else:
                    self.pending.append(label + "缺少详情右侧 44pt 起点，待确认")
            if not isinstance(row["hits"], dict):
                raise ValueError("hits 须按控件名提供矩形")
            for name, box in row["hits"].items():
                x, y, r, b = rect(box)
                if x < left or y < top or r > right or b > bottom:
                    self.errors.append(label + name + " 超出安全区或侵入右侧手势区")
                if any(x < rr and r > xx and y < bb and b > yy for xx, yy, rr, bb in avoid):
                    self.errors.append(label + name + " 与框架避让区重叠")

    def result(self):
        # 扫描完再关联配置。SDK 定义不算调用，直接调用可能位于条件分支或注释中，先待核。
        for name, method in sorted(self.entry_calls):
            if method not in ("enterDetail", "setBtnVisibility"):
                continue
            if self.metrics.get("feedOrientation") == "landscape":
                self.pending.append(f"{name} 横屏 Feed 疑似调用 dy.{method}，应保留原生主按钮，请检查实际执行路径")
            elif self.metrics.get("feedOrientation") == "portrait" and method == "enterDetail" and self.metrics.get("customDetailEntryButton") is not True:
                self.pending.append(f"{name} 出现 dy.enterDetail 调用，竖屏自绘入口需核对 customDetailEntryButton")
        self.data["verdict"] = "BLOCK" if self.errors else "PENDING" if self.pending else "LOCAL_OK"
        self.metrics["staticHints"] = sorted(self.calls)
        if not self.metrics["layoutSamples"]:
            self.warnings.append("未提供布局快照，未进行命中区碰撞计算")
        if self.data.get("kind") == "zip" and self.metrics.get("zipRead"):
            if not {"watchSafeArea", "onSafeAreaChange"} & self.calls:
                self.warnings.append("未见安全区监听字样，需查 SDK 快照与命中区")
            if {"showToast", "showModal"} & self.calls:
                self.warnings.append("检出提示或弹窗接口字样，区分 SDK 定义与业务调用")
        for key in ("errors", "pending", "warnings"):
            values = self.data[key]
            if len(values) > 50:
                values[50:] = [f"另有 {len(values)-50} 项，修正后复查"]
        return self.data


def gallery_audits(path):
    """逐个检查本地 H5，避免把整个试玩合集套入单件投稿包的限制。"""
    files = sorted((path / "games").glob("*.html"))
    if not files or (path / "games").is_symlink():
        raise ValueError("找不到本地合集 games/*.html")
    rows = []
    for item in files:
        if item.is_symlink() or not item.is_file():
            raise ValueError("合集只检查普通文件 " + item.name)
        audit = Audit(item)
        audit.local(item)
        audit.draft(None, None)
        rows.append(audit.result())
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path, help="作品 ZIP、本地 HTML 或工程目录")
    parser.add_argument("--draft", type=Path, help="投稿草稿 JSON，字段见 references/preflight.md")
    parser.add_argument("--save", type=Path, help="实际序列化的单份 UTF-8 存档")
    parser.add_argument("--layout", type=Path, help="已统一坐标的安全区与命中区 JSON")
    parser.add_argument("--report", type=Path, help="写入新 JSON 文件，不覆盖已有报告")
    parser.add_argument("--gallery", action="store_true", help="逐个预查本地合集的 games/*.html，须给 --report")
    args = parser.parse_args()
    audit = Audit(args.target)
    if not args.target.exists():
        parser.error("找不到待查文件或目录")
    if args.gallery:
        if not args.report or args.draft or args.save or args.layout:
            parser.error("--gallery 只与 --report 搭配，正式资料另按单件核对")
        try:
            rows = gallery_audits(args.target)
            args.report.parent.mkdir(exist_ok=True, parents=True)
            with args.report.open("x", encoding="utf-8") as out:
                json.dump(rows, out, ensure_ascii=False, indent=2)
                out.write("\n")
        except (OSError, ValueError) as exc:
            parser.error("无法完整预查合集 " + str(exc))
        print("本地 H5", len(rows), "项，阻断", sum(row["verdict"] == "BLOCK" for row in rows),
              "项，待核", sum(row["verdict"] == "PENDING" for row in rows), "项，未做官方校验")
        return int(any(row["verdict"] != "LOCAL_OK" for row in rows))
    try:
        if args.target.is_file() and args.target.suffix.lower() == ".zip":
            audit.archive(args.target)
        else:
            audit.local(args.target)
    except (OSError, ValueError, EOFError, RuntimeError, zipfile.BadZipFile, zlib.error, struct.error) as exc:
        audit.errors.append("无法完整读取作品 " + str(exc))
    try:
        audit.draft(args.draft, args.save)
        if args.layout:
            audit.layout(args.layout)
    except (OSError, ValueError, RecursionError, OverflowError) as exc:
        parser.error("检查输入有误 " + str(exc))
    data = audit.result()
    if args.report:
        try:
            args.report.parent.mkdir(exist_ok=True, parents=True)
            with args.report.open("x", encoding="utf-8") as out:
                json.dump(data, out, ensure_ascii=False, indent=2)
                out.write("\n")
        except OSError as exc:
            parser.error("不能创建报告 " + str(exc))
    print(data["verdict"], data["target"], "仅本地预检，未做官方校验或线上查询")
    print(json.dumps(audit.metrics, ensure_ascii=False))
    for label, key in [("阻断", "errors"), ("待核", "pending"), ("提醒", "warnings"), ("另测", "manual")]:
        for msg in data[key]:
            print(label, msg)
    return 0 if data["verdict"] == "LOCAL_OK" else 1


if __name__ == "__main__":
    # Windows 默认控制台未必能编码作品名中的表情。文件报告始终使用 UTF-8。
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")
    sys.exit(main())
