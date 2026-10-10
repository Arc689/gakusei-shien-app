# 大学のシラバス（授業計画）のページから科目の一覧を集めて、JSON にするプログラム
# 出力の型は docs/syllabus-format.md を参照
#
# 使い方：
#   python tools/scrape_syllabus.py --year 2026 --semester s2            # 全部集める
#   python tools/scrape_syllabus.py --year 2026 --semester s2 --limit 5  # 最初の5件だけ（お試し）
#
# シラバスのサイトは JSF / PrimeFaces という仕組みで、ボタンを押すと画面の一部だけが
# 裏の通信（Ajax）で書き換わる。URL を開くだけではデータが取れないので、
# Playwright で本物のブラウザ（Chromium）を動かし、人と同じようにボタンを押して集める。
# 必要なもの：playwright（pip install playwright と python -m playwright install chromium）
import argparse
import datetime
import json
import re
import sys
import time
import unicodedata

from playwright.sync_api import sync_playwright

# シラバス照会の入口（ゲストで見られる。ログイン不要）
SOURCE = "https://mup.meio-u.ac.jp/uprx/up/pk/pky001/Pky00101.xhtml?guestlogin=Kmh006"

# 学期の記号 → 検索画面の「開講年度学期」の選択肢の値と、一覧に出る表示
SEMESTERS = {
    "s1": {"value": "01", "label": "前学期"},
    "s2": {"value": "02", "label": "後学期"},
}

# 曜日の文字 → 番号（日=0 〜 土=6。アプリと同じ）
DAY_NUMBERS = {"日": 0, "月": 1, "火": 2, "水": 3, "木": 4, "金": 5, "土": 6}

# 開講区分として使える値（型の説明のとおり）
TYPES = {"週間授業", "隔週偶数", "隔週奇数", "集中講義", "演習"}

# 毎日のメンテナンスの時間（この時間はサイトが使えない）
MAINTENANCE_HOURS = range(1, 5)  # 1時〜4時59分

# 画面の部品の id（JSF が付ける名前。「:」を含むので [id='…'] の形で探す）
SEARCH_BUTTON = "[id='funcForm:search']"
YEAR_INPUT = "[id='funcForm:kaikoNendo_input']"
SEMESTER_SELECT = "[id='funcForm:kaikoGakki_input']"
TABLE_ROWS = "[id='funcForm:table_data'] > tr"


def clean(value):
    # 文字の書き方のゆれをそろえ、空白を1つにまとめ、前後の空白を消す
    # NFKC 正規化：「Ⅱ」→「II」、全角スペース・全角英数字→半角、半角カタカナ→全角カタカナ、
    #              のように文字の書き方をそろえる標準の方法。
    #              時間割の Excel から作ったデータ（tools/convert_timetable.py）と同じそろえ方にして、
    #              「科目名＋クラス」で照らし合わせやすくする
    text = unicodedata.normalize("NFKC", value or "")
    return re.sub(r"\s+", " ", text).strip()


def wait(seconds):
    # 大学のサーバーに負担をかけないよう、操作のたびに少し待つ
    time.sleep(seconds)


def check_maintenance():
    # メンテナンスの時間なら止める
    if datetime.datetime.now().hour in MAINTENANCE_HOURS:
        sys.exit("今は深夜のメンテナンスの時間（1時〜5時）です。5時をすぎてから動かしてください。")


def settle(page, seconds):
    # ボタンを押したあと、裏の通信が終わるのを待ってから、さらに数秒待つ
    page.wait_for_load_state("networkidle")
    wait(seconds)


def open_search(page, year, semester, seconds):
    # 入口を開き、開講年度学期を選んで検索する
    page.goto(SOURCE, wait_until="networkidle")
    wait(seconds)

    if page.input_value(YEAR_INPUT) != str(year):
        # 年度を変えると、学期の選択肢が裏の通信で作り直されるので、そのあとで学期を選ぶ
        page.fill(YEAR_INPUT, str(year))
        page.press(YEAR_INPUT, "Tab")  # Tab で入力欄から出ると「変わった」と伝わる
        settle(page, seconds)
    page.select_option(SEMESTER_SELECT, SEMESTERS[semester]["value"])

    page.click(SEARCH_BUTTON)
    settle(page, seconds)


def page_count_text(page):
    # 一覧の上にある「665件　(1 / 7)」の文字
    return page.locator(".ui-paginator-current:visible").first.inner_text()


def go_next_page(page, seconds):
    # 一覧の「次のページ」を押す。最後のページなら False
    button = page.locator(".ui-paginator-next:visible").first
    if "ui-state-disabled" in (button.get_attribute("class") or ""):
        return False
    button.click()
    settle(page, seconds)
    return True


def read_rows(page):
    # 今のページの一覧を、1行ずつ {列の名前: 文字} にして返す
    rows = []
    for tr in page.locator(TABLE_ROWS).all():
        cells = [c.strip() for c in tr.locator(":scope > td").all_inner_texts()]
        if len(cells) < 6:
            continue  # 「該当なし」の行など
        link = tr.locator("a.ui-commandlink").first
        rows.append({
            "slots": cells[0],
            "title": cells[1],
            "teachers": cells[2],
            "type": cells[3],
            "term": cells[4],
            "credits": cells[5],
            "linkId": link.get_attribute("id"),  # 詳細を開くときに押すリンク
        })
    return rows


def parse_title(text):
    # 「jgk0010 教養演習II (国文1)」→ ("jgk0010", "教養演習II", "国文1")
    # クラスは、最後にあるかっこの中身。なければ ""
    text = clean(text)
    m = re.fullmatch(r"(\S+) (.+?)(?: ?\(([^()]*)\))?", text)
    if not m:
        return None
    return m.group(1), m.group(2).strip(), (m.group(3) or "").strip()


def parse_slots(text):
    # 「火4 金4」→ [{"day": 2, "period": 4}, {"day": 5, "period": 4}]。空なら []
    # 読めない書き方があれば None
    slots = []
    for part in clean(text).split():
        m = re.fullmatch(r"([日月火水木金土])([1-7])", part)
        if not m:
            return None
        slot = {"day": DAY_NUMBERS[m.group(1)], "period": int(m.group(2))}
        if slot not in slots:
            slots.append(slot)
    return slots


def parse_teachers(text):
    # 「波平 貢司／小番　達」→ ["波平 貢司", "小番 達"]（「／」は NFKC で「/」になる）
    return [t for t in (clean(s) for s in clean(text).split("/")) if t]


def row_to_course(row, year, semester):
    # 一覧の1行を、型の形の科目にする。型に合わない値があれば、理由の文字を返す
    title = parse_title(row["title"])
    if title is None:
        return None, f"授業コード・科目名が読めません（{row['title']!r}）"
    code, name, class_name = title

    slots = parse_slots(row["slots"])
    if slots is None:
        return None, f"曜日時限が読めません（{row['slots']!r}）"

    # 開講区分は、2つ以上あると改行で区切られて出る（例：「週間授業」の下の行に「演習」）
    types = [t for t in (clean(s) for s in row["type"].splitlines()) if t]
    if not types or any(t not in TYPES for t in types):
        return None, f"開講区分が決めた値ではありません（{row['type']!r}）"

    m = re.fullmatch(r"(\d+)単位", clean(row["credits"]))
    if not m:
        return None, f"単位数が整数で読めません（{row['credits']!r}）"

    # 通年の科目は「2026年度 前学期」「2026年度 後学期」の2行で出る。
    # 選んだ学期が含まれていれば、その学期の科目として入れる
    terms = [clean(s) for s in row["term"].splitlines()]
    expected = f"{year}年度 {SEMESTERS[semester]['label']}"
    if expected not in terms:
        return None, f"開講年度学期に {expected} がありません（{row['term']!r}）"

    return {
        "code": code,
        "name": name,
        "class": class_name,
        "teachers": parse_teachers(row["teachers"]),
        "type": types,
        "slots": slots,
        "grades": [],
        "credits": int(m.group(1)),
    }, None


def collect(args):
    courses = []
    problems = []  # (授業コードか一覧の文字, 理由)
    seen = set()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.show)
        page = browser.new_page()
        print(f"シラバスを開いて、{args.year}年度 {SEMESTERS[args.semester]['label']} を検索します…")
        open_search(page, args.year, args.semester, args.wait)

        while True:
            print(f"  一覧：{page_count_text(page)}")
            for row in read_rows(page):
                course, problem = row_to_course(row, args.year, args.semester)
                if problem:
                    problems.append((row["title"], problem))
                    continue
                if course["code"] in seen:
                    problems.append((course["code"], "授業コードが一覧に2回以上出てきました（2回目以降は除きました）"))
                    continue
                seen.add(course["code"])
                courses.append(course)
                if args.limit and len(courses) >= args.limit:
                    break
            if args.limit and len(courses) >= args.limit:
                break
            if not go_next_page(page, args.wait):
                break

        browser.close()
    return courses, problems


def main():
    parser = argparse.ArgumentParser(description="シラバスから科目の一覧を集めて JSON にする")
    parser.add_argument("--year", type=int, required=True, help="開講年度（例：2026）")
    parser.add_argument("--semester", choices=SEMESTERS, required=True, help="s1＝前期、s2＝後期")
    parser.add_argument("--limit", type=int, default=0, help="最初の何件だけ集めるか（お試し用。0 は全部）")
    parser.add_argument("--wait", type=float, default=3.0, help="操作ごとに待つ秒数（標準 3秒）")
    parser.add_argument("--show", action="store_true", help="ブラウザの画面を表示しながら動かす")
    parser.add_argument("--out", help="書き出す JSON ファイル（標準：data/syllabus-{年度}-{学期}.json）")
    args = parser.parse_args()
    out = args.out or f"data/syllabus-{args.year}-{args.semester}.json"

    check_maintenance()
    courses, problems = collect(args)

    data = {
        "year": args.year,
        "semester": args.semester,
        "source": SOURCE,
        "collectedAt": datetime.date.today().isoformat(),
        "courses": courses,
    }
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print(f"書き出しました：{out}（科目 {len(courses)}件）")
    if problems:
        print(f"集められなかった・型に合わなかったもの：{len(problems)}件")
        for what, why in problems:
            print(f"  - {what}：{why}")


if __name__ == "__main__":
    main()
