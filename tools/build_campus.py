# メンバーが調べたデータから、data/campus.json を作り直すプログラム
#   ・窓口の一覧（CSV）から「窓口」（offices）を作り直す
#   ・地図の印の位置のファイルから、建物の「map」を直す
#
# 使い方：
#   python tools/build_campus.py --offices data/src/campus-offices.csv   … 窓口を作り直す
#   python tools/build_campus.py --map map-positions.json               … 地図の印の位置を直す（tools/map-editor.html で書き出したもの）
#
# CSV の列（1行目の見出し。順番は変えてもよい。型は docs/campus-format.md の「窓口の CSV」）：
#   窓口ID, 窓口名（正式名称）, 略称・通称, 区分, 場所, 電話, 受付時間（公式記載）, できること（概要）, メモ
#   （あれば）出どころ（URL・資料名）, 確かめた日, 調べた人
#
# 決まり：
#   ・窓口ID（例：W01）は、アプリの中では小文字（w01）にする。こんなときは のリンクもこの id を使う
#   ・メモに「【アプリに出さない】」とある行は入れない
#   ・メモに「【休み・注意】文」とあれば、その文を「休み・注意」にする（自動で作る文の代わり。文はメモの終わりまで）
#   ・CSV にない窓口（id が w で始まらないもの。例：大学の代表電話 main-office）は、そのまま残す
#   ・出どころと確かめた日の両方があれば「確かめた」（verified）にする。なければ「確認中」
#   ・建物は、場所の文字に建物の名前が入っていれば、その建物にする（2つ以上入っていたら決めない）
import argparse
import csv
import datetime
import json
import re
import sys

CAMPUS_FILE = "data/campus.json"
HIDE_MARK = "【アプリに出さない】"
NOTE_MARK = "【休み・注意】"
NOT_LISTED = "公式記載なし"

# CSV の見出し → 使う名前（見出しに「（」以降の説明が付いていても、前の部分で見分ける）
COLUMNS = {
    "窓口ID": "id",
    "窓口名": "fullName",
    "略称・通称": "name",
    "区分": "category",
    "場所": "place",
    "電話": "phone",
    "受付時間": "hours",
    "できること": "services",
    "メモ": "memo",
    "出どころ": "source",
    "確かめた日": "checkedAt",
    "調べた人": "checkedBy",
}


def read_rows(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        keys = []
        for h in header:
            base = h.split("（")[0].strip()
            keys.append(COLUMNS.get(base))
        for line in reader:
            if not any(cell.strip() for cell in line):
                continue
            row = {k: "" for k in COLUMNS.values()}
            for key, cell in zip(keys, line):
                if key:
                    row[key] = cell.strip()
            yield row


def name_pattern(name):
    # 建物の名前を、空白のあるなし・「第2／第二」のちがいを無視して探す正規表現にする
    text = re.sub(r"\s+", "", name)
    parts = []
    for ch in text:
        if ch == "2":
            parts.append("[2２二]")
        elif ch == "1":
            parts.append("[1１一]")
        else:
            parts.append(re.escape(ch))
    return re.compile(r"\s*".join(parts), re.IGNORECASE)


def find_building(place, buildings):
    # 場所の文字から建物を探す。返す形：(建物の id か None, 建物の名前を除いた残りの文字)
    found = []
    for b in buildings:
        for name in [b["name"], *b.get("aliases", [])]:
            m = name_pattern(name).search(place)
            if m:
                found.append((len(m.group(0)), b["id"], m))
    ids = {f[1] for f in found}
    if len(ids) != 1:
        return None, place  # 見つからない・2つ以上の建物が入っている
    _, building_id, m = max(found, key=lambda f: f[0])
    rest = (place[:m.start()] + place[m.end():]).strip(" 　")
    return building_id, rest


def to_office(row, buildings):
    building, place = find_building(row["place"], buildings)
    phone = row["phone"]
    if not re.search(r"\d", phone):
        phone = ""  # 「メモ欄にHP記載」など、番号が入っていないもの
    hours = row["hours"]
    closed = ""
    if hours == NOT_LISTED:
        hours = ""
        closed = "電話・受付時間は公式サイトに記載がありません" if not phone else "受付時間は公式サイトに記載がありません"
    elif not phone:
        closed = "電話は公式サイトに記載がありません"
    # メモに「【休み・注意】」があれば、その後ろの文を使う（例：問い合わせの方法）
    memo = row["memo"]
    if NOTE_MARK in memo:
        memo, note = memo.split(NOTE_MARK, 1)
        closed = note.strip()
    url = next(iter(re.findall(r"https?://\S+", memo + " " + row["source"])), "")
    # 表示する名前：ふだんは略称・通称（例：学生課）。略称が英字だけ（例：LLC）のときは、
    # 正式名称から英語のかっこを除いたもの（例：言語学習センター）にし、略称は探す欄で引けるようにする
    short = row["name"]
    if not short or re.fullmatch(r"[A-Za-z]+", short):
        name = re.sub(r"[（(][A-Za-z\s]+[）)]", "", row["fullName"]).strip() or row["fullName"]
        aliases = [short] if short else []
    else:
        name, aliases = short, []
    office = {
        "id": row["id"].lower(),
        "name": name,
        "fullName": row["fullName"] if row["fullName"] != name else "",
        "aliases": aliases,
        "category": row["category"],
        "building": building,
        "place": place,
        "phone": phone,
        "email": "",
        "hours": hours,
        "closed": closed,
        "services": row["services"],
        "url": url,
        "verified": bool(row["source"] and row["checkedAt"]),
        "source": row["source"],
        "checkedAt": row["checkedAt"],
    }
    return office


def update_offices(data, path):
    # 窓口の CSV から、窓口（offices）を作り直す
    offices, skipped = [], []
    for row in read_rows(path):
        if HIDE_MARK in row["memo"]:
            skipped.append(f"{row['id']} {row['fullName']}")
            continue
        if not re.fullmatch(r"[Ww]\d+", row["id"]):
            print(f"！ 窓口ID の形がちがうので入れませんでした：{row['id']}（W と数字にしてください）")
            continue
        offices.append(to_office(row, data["buildings"]))

    keep = [o for o in data["offices"] if not re.fullmatch(r"w\d+", o["id"])]
    data["offices"] = offices + keep

    print(f"窓口：{len(offices)}件（CSV から）＋ {len(keep)}件（そのまま残した）")
    for o in offices:
        building = next((b["name"] for b in data["buildings"] if b["id"] == o["building"]), "建物は決めていない")
        mark = "確かめた" if o["verified"] else "確認中"
        print(f"  {o['id']} {o['name']}｜{building} {o['place']}｜{o['phone'] or '電話なし'}｜{mark}")
    if skipped:
        print("入れなかった（【アプリに出さない】）：" + "、".join(skipped))


def update_map(data, path):
    # tools/map-editor.html で書き出した位置のファイル（{ 建物の id: { x, y } か null }）を、建物の map に入れる
    with open(path, encoding="utf-8") as f:
        positions = json.load(f)
    by_id = {b["id"]: b for b in data["buildings"]}
    changed = []
    for bid, pos in positions.items():
        b = by_id.get(bid)
        if b is None:
            print(f"！ 建物 {bid} がないので入れませんでした")
            continue
        value = None if pos is None else {"x": round(float(pos["x"]), 1), "y": round(float(pos["y"]), 1)}
        if value is not None and not (0 <= value["x"] <= 100 and 0 <= value["y"] <= 100):
            print(f"！ {b['name']} の位置が地図の外なので入れませんでした：{value}")
            continue
        if b.get("map") != value:
            changed.append(f"{b['name']}：{b.get('map')} → {value}")
            b["map"] = value
    print(f"地図の位置：{len(changed)}件を直した")
    for c in changed:
        print("  " + c)


def main():
    parser = argparse.ArgumentParser(description="調べたデータから data/campus.json を作り直す")
    parser.add_argument("--offices", help="窓口の CSV（例：data/src/campus-offices.csv）")
    parser.add_argument("--map", help="地図の位置のファイル（tools/map-editor.html で書き出した map-positions.json）")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if not args.offices and not args.map:
        parser.error("--offices か --map のどちらかを指定してください")

    with open(CAMPUS_FILE, encoding="utf-8") as f:
        data = json.load(f)
    if args.offices:
        update_offices(data, args.offices)
    if args.map:
        update_map(data, args.map)
    data["updatedAt"] = datetime.date.today().isoformat()

    # 確かめること：こんなときは のリンク先の窓口があるか
    ids = {o["id"] for o in data["offices"]}
    problems = []
    for g in data["guides"]:
        for link in g.get("links", []):
            if link["type"] == "office" and link["id"] not in ids:
                problems.append(f"こんなときは「{g['title']}」の窓口 {link['id']} がありません")

    with open(CAMPUS_FILE, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")

    for p in problems:
        print("！ " + p)
    print("確かめること：" + ("なし" if not problems else f"{len(problems)}件（上の ！）"))


if __name__ == "__main__":
    main()
