"""离线回归。运行 python test_preflight.py，临时目录需约 55 MiB 可用空间。"""
import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

CHECKER = Path(__file__).resolve().with_name("preflight.py")
MIB = 1024 * 1024
ROOT = {"game.js": b"void 0;", "game.json": b"{}", "project.config.json": b"{}"}
# 仅造帧头与等长空字节供静态测试，不能拿来测试实际声音。
FRAME_44 = b"\xff\xfb\x90\0" + bytes(417-4)
FRAME_48 = b"\xff\xfb\x94\0" + bytes(384-4)


def png(width, height):
    """纯色测试样本，避免测试额外依赖图像库或联网取图。"""
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
    header = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    pixels = zlib.compress(bytes((1 + width) * height))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", pixels) + chunk(b"IEND", b"")


class PreflightTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.zip = self.base / "作品.zip"
        self.package()
        self.cover = self.base / "资料" / "封面.png"
        self.cover.parent.mkdir()
        self.cover.write_bytes(png(1080, 1920))
        self.draft = self.cover.with_name("draft.json")
        self.metadata = dict(title="冬夜小站", cover=self.cover.name, topics=["#抖音小站"],
                             alreadySubmitted=False, usesCloudSave=False)
        self.number = 0

    def package(self, entries=None, sizes=(), compression=ZIP_DEFLATED):
        # 写真实 ZIP 和有效 JS 注释块，按 MiB 分批填充，避免构造 256 MiB 的单个对象。
        with ZipFile(self.zip, "w", compression=compression) as archive:
            for name, data in (ROOT if entries is None else entries).items():
                archive.writestr(name, data)
            for name, size in sizes:
                with archive.open(name, "w") as out:
                    if name.endswith(".js"):
                        out.write(b"//")
                        size -= 2
                    while size:
                        n = min(MIB, size)
                        out.write(b"x" * n)
                        size -= n

    def invoke(self, *args):
        return subprocess.run([sys.executable, "-B", "-X", "utf8", CHECKER, *args],
                              cwd=self.base, capture_output=True, encoding="utf-8", timeout=90)

    def check(self, verdict, target=None, *, draft=True, save=None, layout=None, **fields):
        self.number += 1
        report = self.base / f"report-{self.number}.json"
        args = [target or self.zip, "--report", report]
        if draft:
            self.draft.write_text(json.dumps({**self.metadata, **fields}, ensure_ascii=False), encoding="utf-8")
            args.extend(["--draft", self.draft])
        if save is not None:
            args.extend(["--save", save])
        if layout is not None:
            path = self.base / "layout.json"
            path.write_text(json.dumps(layout), encoding="utf-8")
            args.extend(["--layout", path])
        result = self.invoke(*args)
        self.assertEqual(result.returncode, 0 if verdict == "LOCAL_OK" else 1, result.stderr + result.stdout)
        data = json.loads(report.read_text(encoding="utf-8-sig"))
        self.assertEqual(data["verdict"], verdict, data)
        return data

    def test_draft_and_publication(self):
        self.check("LOCAL_OK", title="雪" * 30)
        self.check("BLOCK", title="雪" * 31)
        self.check("PENDING", draft=False)
        self.check("PENDING", alreadySubmitted=None)
        self.check("BLOCK", alreadySubmitted=True)
        self.check("PENDING", topics=["#抖音小站游戏"])
        self.cover.write_bytes(png(1080, 1440))
        self.check("BLOCK")

    def test_gallery(self):
        games = self.base / "games"
        games.mkdir()
        (games / "甲.html").write_text('<audio src="data:audio/wav;base64,AA=="></audio>', encoding="utf8")
        (games / "乙.html").write_text('<img src="data:image/webp;base64,AA==">', encoding="utf8")
        report = self.base / "集合.json"
        result = self.invoke(self.base, "--gallery", "--report", report)
        self.assertEqual(result.returncode, 1, result.stderr)
        rows = json.loads(report.read_text(encoding="utf-8"))
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(r["verdict"] == "PENDING" and not r["errors"] for r in rows))
        self.assertTrue(any("WAV" in str(r["warnings"]) for r in rows))
        self.assertTrue(any("WebP" in str(r["warnings"]) for r in rows))
        self.assertEqual(self.invoke(self.base, "--gallery", "--report", report).returncode, 2)

    def test_local_only(self):
        html = self.base / "index.html"
        html.write_text("<html><canvas></canvas><script>void 0;</script></html>", encoding="utf-8")
        self.check("PENDING", html)
        folder = self.base / "构建"
        folder.mkdir()
        for name, data in ROOT.items():
            (folder / name).write_bytes(data)
        self.check("PENDING", folder)

    def test_invalid_package(self):
        for files in ({"douyin-station-game/SKILL.md": b"# Skill"},
                      {**ROOT, "game.json": b"[]"}, {**ROOT, "project.config.json": b"{"},
                      {**ROOT, "items/../outside.js": b"void 0;"}):
            with self.subTest(entries=list(files)):
                self.package(files)
                self.check("BLOCK")
        self.assertFalse((self.base / "outside.js").exists())
        self.zip.write_bytes(b"not a zip")
        self.check("BLOCK")

    def test_mp3_prefix_and_tags(self):
        # ID3 占 128 个内容字节，其中故意插入错采样率的伪帧头。
        tag = b"ID3\x04\0\x10\0\0\x01\0"
        footer = b"3DI" + tag[3:]
        padded = b"\xff\xfb\x92\0" + bytes(418-4)
        vbr = b"\xff\xfb\xa0\0" + bytes(522-4)
        self.package({**ROOT, "音效.MP3": FRAME_44 * 2,
                      "音乐.mp3": tag + FRAME_48[:128] + footer + padded + vbr,
                      "配音.mp3": b"ID3\x03\0\0\0\0\0\x05abcde" + FRAME_44 * 2})
        data = self.check("LOCAL_OK")
        self.assertIn("1.3.1", data["audioRules"])
        self.assertIn("1.3.0", data["rules"])
        self.assertEqual(data["metrics"]["mp3RatesHz"], {"44100": 3})
        self.assertEqual(data["metrics"]["mp3Unverified"], 0)
        self.assertEqual(data["metrics"]["zipRead"], "完成")
        # 头部检查不能跳过剩余数据的 ZIP 完整性验证。
        self.package({**ROOT, "long.mp3": FRAME_44*180 + b"tail-marker"}, compression=ZIP_STORED)
        self.zip.write_bytes(self.zip.read_bytes().replace(b"tail-marker", b"tail-broken"))
        self.assertIn("long.mp3", str(self.check("BLOCK")["errors"]))

    def test_mp3_rate_and_uncertain(self):
        # MPEG-2 64 kbps / 22.05 kHz。
        low = b"\xff\xf3\x80\0" + bytes(208-4)
        invalid = [b"", b"ID3", b"ID3\x04\0\0\x80\0\0\0" + 2*FRAME_44,
                   b"ID3\x03\0\0\0\x04\0\0" + bytes(65536) + 2*FRAME_44,
                   b"RIFF" + FRAME_44*2, FRAME_44 + FRAME_44[:-1],
                   FRAME_48 + FRAME_44, b"\xff\xfb\x9c\0" + bytes(1000)]
        self.package({**ROOT, "低.mp3": low*2, "高.mp3": FRAME_48*2,
                      **{f"未知{i}.mp3": data for i, data in enumerate(invalid)}})
        report = self.check("PENDING")
        self.assertEqual(report["metrics"]["mp3RatesHz"], {"48000": 1, "22050": 1})
        self.assertEqual(report["metrics"]["mp3Unverified"], len(invalid))
        self.assertIn("48000 Hz", str(report["pending"]))
        self.assertIn("22050 Hz", str(report["pending"]))
        self.assertFalse(report["errors"])

    def test_mp3_in_directory_and_preview(self):
        folder = self.base / "本地"
        folder.mkdir()
        for name, data in {**ROOT, "录音.mp3": 2*FRAME_48, "短声.mp3": FRAME_44}.items():
            (folder / name).write_bytes(data)
        packaged = self.check("PENDING", folder)
        self.assertIn("48000 Hz", str(packaged["pending"]))
        self.assertEqual(packaged["metrics"]["mp3Unverified"], 1)
        (folder / "index.html").write_text("<script>x.createOscillator()</script>", encoding="utf-8")
        preview = self.check("PENDING", folder)
        self.assertNotIn("48000 Hz", str(preview["pending"]))
        self.assertIn("48000 Hz", str(preview["warnings"]))
        self.assertIn("createOscillator", str(preview["warnings"]))

    def test_audio_format_warnings(self):
        self.package({**ROOT, "母带.WAV": b"RIFF", "demo.ogg": b"OggS",
                      "test.m4a": b"", "game.js": b"let x='data:audio/ogg;base64,AA=='"})
        report = self.check("LOCAL_OK")
        for key in ("母带.WAV", "demo.ogg", "test.m4a", "内嵌 OGG"):
            self.assertIn(key, str(report["warnings"]))

    def test_audio_runtime_hints(self):
        for expr in ("c.createOscillator()", "ctx?.createBiquadFilter?.()", "new StereoPannerNode(ctx)",
                     "c.createDynamicsCompressor()", "new ConvolverNode(ctx)", "c.createWaveShaper()",
                     "c.createDelay(0.3)"):
            with self.subTest(expr=expr):
                self.package({**ROOT, "game.js": b"/*\nctx.createGain()\n*/\n" + expr.encode()})
                report = self.check("PENDING")
                self.assertIn("game.js:4", str(report["pending"]))
                self.assertIn("common.runtime-audio", str(report["pending"]))
                self.assertEqual(report["officialCheck"], "未运行")
                self.assertFalse(report["errors"])

    def test_audio_playback_and_non_calls(self):
        self.package({**ROOT, "info.json": b'{"doc":"ctx.createOscillator()"}',
                      "game.js": b"""// c.createOscillator()
                        /* new PannerNode(c) */
                        let text = "new DelayNode(ctx)", help = 'x.createConvolver()';
                        let label = `c.createStereoPanner()`, foo = {createDelay(){}};
                        c.decodeAudioData(buf);c.createGain();c.createBufferSource();
                        c.createAnalyser();c.resume();src.loop=true;src.start();src.stop();"""})
        self.check("LOCAL_OK")

    def test_subpackage_and_remote(self):
        bundle = {**ROOT, "game.json": b'{"subPackages":[{"root":"detail"}]}'}
        self.package(bundle)
        self.check("BLOCK")
        self.package({**bundle, "detail/game.js": b"void 0;"})
        self.check("LOCAL_OK")
        self.package({**bundle, "detail/game.js": b"fetch('https://example.com/one.png?foo=private')"})
        report = self.check("PENDING")
        self.assertNotIn("foo=private", json.dumps(report))

    def test_hardcoded_request(self):
        for code in [b"req.open('GET', 'https://example.invalid/a?private=yes')",
                     b"""dy.request({"url":"https://example.invalid/b"})""",
                     b"x.open('POST','//example.invalid/a')"]:
            self.package({**ROOT, "game.js": code})
            r = self.check("PENDING")
            self.assertNotIn("example.invalid", json.dumps(r))
        self.package({**ROOT, "game.js": b"x.open('GET','./a.png')"})
        self.check("LOCAL_OK")

    def test_entry_against_orientation(self):
        cfg = dict(feedOrientation="landscape", customDetailEntryButton=False)
        for orientation, custom, expected in [("landscape", False, "PENDING"),
                                              ("portrait", False, "PENDING"),
                                              ("portrait", True, "LOCAL_OK")]:
            cfg.update(feedOrientation=orientation, customDetailEntryButton=custom)
            self.package({**ROOT, "game.json": json.dumps(cfg).encode(),
                          "game.js": b"dy.enterDetail(); dy.setBtnVisibility(false)"})
            self.check(expected)
        self.package({**ROOT, "game.json": b'{"feedOrientation":"landscape","customDetailEntryButton":false}',
                      "game.js": b"const dy={enterDetail(){},setBtnVisibility(){}};"})
        self.check("LOCAL_OK")

    def test_layout_edges(self):
        # 右热区起点来自测试快照。仅接触边界合法，侵入一单位则阻断。
        feed = dict(scene="feed", safeArea=[10, 20, 700, 1200], avoidAreas=[[550, 100, 700, 300]],
                    hits={"tap": [450, 150, 550, 250]})
        detail = dict(scene="detail", safeArea=feed["safeArea"], avoidAreas=[],
                      hits={"play": [532, 150, 632, 250]})
        self.check("PENDING", layout=[feed, detail])
        detail["right44ptStart"] = 632
        self.check("LOCAL_OK", layout=[feed, detail])
        detail["hits"]["play"][2] += 1
        self.check("BLOCK", layout=[feed, detail])
        feed["hits"]["tap"][2] += 1
        self.check("BLOCK", layout=[feed])

    def test_zip_size_strict(self):
        self.package(sizes=[("data.bin", 0)], compression=ZIP_STORED)
        payload = 50 * MIB - self.zip.stat().st_size - 1
        self.package(sizes=[("data.bin", payload)], compression=ZIP_STORED)
        self.assertEqual(self.zip.stat().st_size, 50 * MIB - 1)
        self.check("LOCAL_OK")
        with ZipFile(self.zip, "a") as archive:
            archive.comment = b"x"
        self.assertEqual(self.zip.stat().st_size, 50 * MIB)
        self.check("BLOCK")

    def test_expanded_and_count_inclusive(self):
        for sizes in ([("data.bin", 256 * MIB - sum(map(len, ROOT.values())))],
                      ((f"items/{i}.bin", 0) for i in range(10000 - len(ROOT)))):
            self.package(sizes=sizes)
            self.check("LOCAL_OK")
            with ZipFile(self.zip, "a") as archive:
                archive.writestr("one_more.bin", b"x")
            self.check("BLOCK")

    def test_script_limits(self):
        self.package(sizes=[("other.js", 16 * MIB + 1)])
        self.check("BLOCK")
        rest = 16 * MIB - sum(map(len, ROOT.values()))
        self.package(sizes=[(f"part{i}.js", 16 * MIB) for i in range(3)] + [("tail.js", rest)])
        self.check("LOCAL_OK")
        with ZipFile(self.zip, "a") as archive:
            archive.writestr("extra.js", b";")
        self.check("BLOCK")

    def test_archive_utf8_bytes(self):
        save = self.base / "云档.json"
        for size, expected in [(500000, "LOCAL_OK"), (500001, "PENDING"),
                               (512000, "PENDING"), (512001, "BLOCK")]:
            with self.subTest(bytes=size):
                prefix = ('{"name":"' + "雪" * 160000).encode("utf-8")
                save.write_bytes(prefix + b"a" * (size - len(prefix) - 2) + b'"}')
                self.check(expected, usesCloudSave=True, save=save)

    def test_empty_entry_and_conflicting_save_evidence(self):
        self.package({**ROOT, "game.js": b"\xef\xbb\xbf \r\n"})
        self.check("BLOCK")
        self.package({**ROOT, "game.js": b"dy?.loadArchive();dy.saveArchive?.('ok');"})
        self.check("PENDING", usesCloudSave=False)
        save = self.base / "save.txt"
        for payload in (b"", b"\xef\xbb\xbf \n"):
            save.write_bytes(payload)
            self.check("PENDING", save=save, usesCloudSave=True)
        save.write_text("ok", encoding="utf-8")
        self.check("LOCAL_OK", save=save, usesCloudSave=True)
        self.package({**ROOT, "game.js": b"const dy={loadArchive(){},saveArchive(){}};"})
        self.check("LOCAL_OK", usesCloudSave=False)

    def test_do_not_overwrite(self):
        report = self.base / "report.json"
        report.write_bytes(b"existing")
        self.assertEqual(self.invoke(self.zip, "--report", report).returncode, 2)
        self.assertEqual(report.read_bytes(), b"existing")


if __name__ == "__main__":
    unittest.main()
