# 大学が公開している時間割の Excel を、アプリで使う JSON に変換するプログラム
#
# 使い方：
#   python tools/convert_timetable.py 元データ/【R8年度後学期時間割】.xlsx data/timetable-2026-s2.json --source-updated 2026-10-07
#
# Excel は「1行 ＝ 1つのコマの1つの教室」になっているので、
# 「科目名＋クラス＋先生」が同じ行を、1つの科目にまとめる。
# 必要なもの：openpyxl（pip install openpyxl）
import argparse
import datetime
import json
import re
import sys
import unicodedata

import openpyxl

# 取得元（大学のホームページ）
DEFAULT_SOURCE = "https://www.meio-u.ac.jp/student/assets/r8_jikanwari_1006.xlsx"

# 曜日の文字 → 番号（日=0 〜 土=6。アプリと同じ）
DAY_NUMBERS = {"日": 0, "月": 1, "火": 2, "水": 3, "木": 4, "金": 5, "土": 6}

# 学期の文字 → アプリの学期の記号
SEMESTERS = {"前期": "s1", "後期": "s2"}

# 使う列の見出し（Excel の1行目）
COLUMNS = {
    "year": "年度",
    "semester": "開講学期",
    "day": "曜日",
    "period": "時限",
    "room": "教室",
    "target": "対象",
    "remote": "遠隔対象",
    "name": "授業科目名",
    "class": "クラス",
    "credits": "単位数",
    "together": "同時履修時限",
    "teachers": "担当教員",
}


def clean(value):
    # 文字にして、書き方のゆれをそろえ、前後の空白を消す。空なら ""
    # NFKC 正規化：「Ⅱ」→「II」、全角かっこ・全角スペース・全角英数字→半角、
    #              半角カタカナ→全角カタカナ、のように文字の書き方をそろえる標準の方法
    #              （同じ科目なのに「中国語Ⅰ」と「中国語I」が混ざっていたため）
    if value is None:
        return ""
    return unicodedata.normalize("NFKC", str(value)).strip()


def clean_room(value):
    # 教室名は、建物の表示と同じ書き方（例：「看・講義室⑤」）を残したいので、
    # NFKC 正規化はせず、全角スペースを半角にして前後の空白を消すだけにする
    if value is None:
        return ""
    return str(value).replace("　", " ").strip()


def clean_class(value):
    # クラスのかっこを外す：「(SⅡ)」→「SⅡ」
    # 「(看1A)～(看編入)」のように、かっこが2組以上あるものはそのまま
    text = clean(value)  # 全角かっこは clean で半角になっている
    m = re.fullmatch(r"\(([^()]*)\)", text)
    return m.group(1).strip() if m else text


def split_list(value):
    # 「、」で区切られた文字を配列にする（空のものは除く）
    return [s.strip() for s in clean(value).split("、") if s.strip()]


def grades_of(targets):
    # 対象（例：「文化2」「共通1」）の最後の数字を学年とみなす
    grades = set()
    for t in targets:
        m = re.search(r"([1-4])$", t)
        if m:
            grades.add(int(m.group(1)))
    return sorted(grades)


def parse_together(value):
    # 同時履修時限（例：「月1\n 木1」「月1-2」「火4\n 火5」）を {(曜日, 時限)} にする
    slots = set()
    for part in re.split(r"[\s、,]+", clean(value)):
        m = re.fullmatch(r"([日月火水木金土])(\d)(?:-(\d))?", part)
        if not m:
            continue
        day = DAY_NUMBERS[m.group(1)]
        start = int(m.group(2))
        end = int(m.group(3) or start)
        for period in range(start, end + 1):
            slots.add((day, period))
    return slots


def add_unique(items, value):
    # 配列に、まだないときだけ足す（順番は保つ）
    if value and value not in items:
        items.append(value)


def read_rows(path):
    # Excel を読み、見出しの名前で列を探して、1行ずつ辞書にして返す
    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [clean(h) for h in next(rows)]
    index = {}
    for key, title in COLUMNS.items():
        if title not in header:
            sys.exit(f"Excel に「{title}」の列がありません。見出しが変わっていないか確認してください。")
        index[key] = header.index(title)
    for row in rows:
        yield {key: row[i] for key, i in index.items()}


def convert(path):
    courses = {}   # まとめるときの「科目名＋クラス＋先生（＋集中かどうか）」→ 科目
    together = {}  # 同じキー → 同時履修時限から読み取ったコマ（確認用）
    years, semesters = set(), set()
    reserved = set()  # 授業ではない、教室の予約の名前
    warnings = []

    for row in read_rows(path):
        name = clean(row["name"])
        if name == "":
            continue  # 科目が入っていない教室の行
        if re.fullmatch(r"\(.*\)", name):
            # 名前全体がかっこで囲まれた行は、授業ではなく教室の予約（例：「(教務課:会議)」）
            reserved.add(name)
            continue

        years.add(row["year"])
        semesters.add(clean(row["semester"]))

        day_text = clean(row["day"])
        intensive = day_text == "集中"
        if not intensive and day_text not in DAY_NUMBERS:
            warnings.append(f"曜日が読めない行を飛ばしました：{name}（{day_text!r}）")
            continue
        if not intensive and not isinstance(row["period"], int):
            warnings.append(f"時限が読めない行を飛ばしました：{name}（{row['period']!r}）")
            continue

        class_name = clean_class(row["class"])
        teachers = split_list(row["teachers"])
        key = (name, class_name, tuple(teachers), intensive)

        if key not in courses:
            courses[key] = {
                "name": name,
                "class": class_name,
                "teachers": teachers,
                "intensive": intensive,
                "slots": [],
                "rooms": [],
                "targets": [],
                "grades": [],
                "credits": None,
                "remote": False,
            }
            together[key] = set()
        course = courses[key]
        room = clean_room(row["room"])

        if intensive:
            add_unique(course["rooms"], room)
        else:
            day, period = DAY_NUMBERS[day_text], row["period"]
            slot = next((s for s in course["slots"] if s["day"] == day and s["period"] == period), None)
            if slot is None:
                slot = {"day": day, "period": period, "rooms": []}
                course["slots"].append(slot)
            add_unique(slot["rooms"], room)
            together[key] |= parse_together(row["together"])

        for t in split_list(row["target"]):
            add_unique(course["targets"], t)
        course["grades"] = grades_of(course["targets"])

        credits = row["credits"]
        if isinstance(credits, int):
            if course["credits"] is not None and course["credits"] != credits:
                warnings.append(f"単位数が行によって違います：{name}（{course['credits']} と {credits}）")
            course["credits"] = course["credits"] or credits

        if clean(row["remote"]) == "遠隔":
            course["remote"] = True

    if len(years) != 1 or len(semesters) != 1 or next(iter(semesters)) not in SEMESTERS:
        sys.exit(f"年度・学期が1つにそろっていません：{years} {semesters}")

    # まとめ方の確認：同時履修時限に書いてあるコマが、まとめた科目のコマに全部あるか
    for key, expected in together.items():
        actual = {(s["day"], s["period"]) for s in courses[key]["slots"]}
        missing = expected - actual
        if missing:
            warnings.append(f"同時履修時限と合いません：{key[0]}（{key[1] or 'クラスなし'}） 足りないコマ {sorted(missing)}")

    # 並べ替え：ふつうの科目（月曜1限から順）→ 集中講義、同じなら科目名順
    def sort_key(c):
        first = min(((s["day"] or 7), s["period"]) for s in c["slots"]) if c["slots"] else (9, 9)
        return (c["intensive"], first, c["name"], c["class"])

    for c in courses.values():
        c["slots"].sort(key=lambda s: ((s["day"] or 7), s["period"]))  # 日曜(0)は最後に

    if reserved:
        warnings.append(f"授業ではない教室の予約として除きました：{'、'.join(sorted(reserved))}")

    result = sorted(courses.values(), key=sort_key)
    return next(iter(years)), SEMESTERS[next(iter(semesters))], result, warnings


def main():
    parser = argparse.ArgumentParser(description="時間割の Excel を JSON に変換する")
    parser.add_argument("excel", help="時間割の Excel ファイル")
    parser.add_argument("output", help="書き出す JSON ファイル（例：data/timetable-2026-s2.json）")
    parser.add_argument("--source", default=DEFAULT_SOURCE, help="Excel の取得元の URL")
    parser.add_argument("--source-updated", default="", help="取得元の更新日（YYYY-MM-DD）")
    args = parser.parse_args()

    year, semester, courses, warnings = convert(args.excel)
    data = {
        "year": year,
        "semester": semester,
        "source": args.source,
        "sourceUpdatedAt": args.source_updated,
        "convertedAt": datetime.date.today().isoformat(),
        "courses": courses,
    }
    with open(args.output, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")

    normal = sum(1 for c in courses if not c["intensive"])
    print(f"書き出しました：{args.output}")
    print(f"  {year}年度 {semester}：科目 {len(courses)}件（ふつう {normal}件、集中講義 {len(courses) - normal}件）")
    if warnings:
        print(f"確認してほしいこと：{len(warnings)}件")
        for w in warnings:
            print("  -", w)


if __name__ == "__main__":
    main()
