"""在給信眾看的網頁上，替每一段字標 data-t="t<n>"，素材後台的「文字」分頁靠它找到那一段（規格 docs/asset-admin.md G1、G4）。
用法: python -I tools/tag_texts.py            （標過的不會重標；新加的字會接著編號）
      python -I tools/tag_texts.py --check    （有沒標到的字就列出來、回傳 1；測試 G2 也會檢查）
規則:
  - 一個元素裡面只有字和 <br>：在那個元素上標。
  - 字旁邊夾著連結、粗體：每一段字各包一個 <span data-t>（連結、粗體裡面的字另外標）。
  - 「待填」框（class 有 todo）：整個框是一段，裡面的「待填」小標不另外標。
  - 有 data-no-t="理由" 的元素：整塊不標（例如放照片的位置）。
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

PAGES = ["index.html", "new-home.html", "about.html", "events.html", "gallery.html", "services.html", "services-story.html", "household.html", "lamp.html"]
CJK = re.compile(r"[一-鿿]")
VOID = {"br", "img", "input", "meta", "link", "hr", "source", "area", "base", "col", "embed", "track", "wbr"}
SKIP = {"script", "style", "head", "noscript", "template", "svg"}


class Node:
    def __init__(self, tag, attrs, start, start_end):
        self.tag = tag
        self.attrs = dict(attrs)
        self.start = start  # "<" 的位置
        self.start_end = start_end  # ">" 後面的位置
        self.children = []  # 子元素（不含 br）
        self.texts = []  # (位置, 字)
        self.has_br = False

    @property
    def classes(self):
        return (self.attrs.get("class") or "").split()


class Tagger(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.line_starts = [0] + [m.end() for m in re.finditer("\n", source)]
        self.stack = []
        self.skip_depth = 0
        self.leaf_targets = []  # 要在開頭標籤上加 data-t 的元素
        self.wraps = []  # 要包 span 的字 (位置, 長度)
        self.missing = []

    def abs_pos(self):
        line, col = self.getpos()
        return self.line_starts[line - 1] + col

    def handle_starttag(self, tag, attrs):
        at = self.abs_pos()
        end = at + len(self.get_starttag_text())
        if tag == "br":
            if self.stack:
                self.stack[-1].has_br = True
            return
        if tag in VOID:
            if self.stack:
                self.stack[-1].children.append(None)  # 勾選框、圖片也是元素：旁邊的字要另外包 span
            return
        node = Node(tag, attrs, at, end)
        if self.stack:
            self.stack[-1].children.append(node)
        self.stack.append(node)
        if self.skip_depth or tag in SKIP or "data-no-t" in node.attrs:
            self.skip_depth += 1

    def handle_startendtag(self, tag, attrs):  # <input /> 這種自己關起來的
        if not self.stack:
            return
        if tag == "br":
            self.stack[-1].has_br = True
        else:
            self.stack[-1].children.append(None)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        while self.stack:
            node = self.stack.pop()
            skipped = self.skip_depth > 0
            if skipped:
                self.skip_depth -= 1
            else:
                self.finish(node)
            if node.tag == tag:
                return

    def handle_data(self, data):
        if self.stack and CJK.search(data):
            self.stack[-1].texts.append((self.abs_pos(), data))

    def handle_entityref(self, name):
        pass

    def finish(self, node):
        if "todo-tag" in node.classes:
            return  # 待填框裡的小標：跟著框
        if "todo" in node.classes:
            self.target(node)
            return
        if not node.texts:
            return
        if not node.children:
            self.target(node)
            return
        for at, data in node.texts:  # 字旁邊夾著元素：每段字各包一個 span
            lead = len(data) - len(data.lstrip())
            body = data.strip()
            self.wraps.append((at + lead, len(body)))

    def target(self, node):
        if "data-t" not in node.attrs:
            self.leaf_targets.append(node)


def todo_ranges(source):
    out = []
    for m in re.finditer(r'<(div|p)\b[^>]*class="[^"]*\btodo\b[^"]*"[^>]*>', source):
        close = source.index(f"</{m.group(1)}>", m.end())
        out.append((m.start(), close))
    return out


def tag_page(path, check):
    source = path.read_text(encoding="utf-8")
    parser = Tagger(source)
    parser.feed(source)
    todos = todo_ranges(source)

    def in_todo(at):
        return any(s < at < e for s, e in todos)

    used = [int(n) for n in re.findall(r'data-t="t(\d+)"', source)]
    next_id = max(used, default=0) + 1
    edits = []  # (位置, 要刪掉幾個字, 要放進去的字)
    for node in parser.leaf_targets:
        if in_todo(node.start):
            continue
        insert_at = node.start_end - 1 - (1 if source[node.start_end - 2] == "/" else 0)
        edits.append((insert_at, 0, f' data-t="t{next_id}"'))
        next_id += 1
    for at, length in parser.wraps:
        if in_todo(at):
            continue
        edits.append((at, length, f'<span data-t="t{next_id}">{source[at:at + length]}</span>'))
        next_id += 1
    if check:
        return [source[e[0] : e[0] + 40].strip() for e in edits]
    for at, length, text in sorted(edits, key=lambda e: e[0], reverse=True):
        source = source[:at] + text + source[at + length :]
    path.write_text(source, encoding="utf-8", newline="\n")
    return [e for e in edits]


def main():
    check = "--check" in sys.argv
    problems = 0
    for page in PAGES:
        done = tag_page(Path(page), check)
        if done:
            problems += len(done)
            print(page, len(done), "段" + ("沒標到" if check else "標好了"))
            if check:
                for line in done[:5]:
                    print("   ", line)
    if check and problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
