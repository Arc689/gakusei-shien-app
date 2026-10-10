# 大学のシラバス（授業計画）のページから科目の一覧を集めて、JSON にするプログラム
# 出力の型は docs/syllabus-format.md を参照
#
# 使い方：
#   python tools/scrape_syllabus.py --year 2026 --semester s2            # 全部集める
#   python tools/scrape_syllabus.py --year 2026 --semester s2 --limit 5  # 最初の5件だけ（お試し）
#
# 詳細まで集めると1時間ほどかかる。集めた詳細は1件ごとに一時ファイル
# （data/.syllabus-{年度}-{学期}.partial.json）に保存するので、途中で止まっても（Ctrl+C でも）、
# もう一度同じコマンドを動かせば続きから集める。全部集め終わると一時ファイルは消す。
#
# シラバスのサイトは JSF / PrimeFaces という仕組みで、ボタンを押すと画面の一部だけが
# 裏の通信（Ajax）で書き換わる。URL を開くだけではデータが取れないので、
# Playwright で本物のブラウザ（Chromium）を動かし、人と同じようにボタンを押して集める。
# 必要なもの：playwright（pip install playwright と python -m playwright install chromium）
import argparse
import datetime
import json
import os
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
DETAIL_DIALOG = "[id='pkx02301:dialog']"         # 詳細（シラバス照会）の小窓
DETAIL_TABLE = "[id='pkx02301:ch:table']"        # 小窓の中の表
ERROR_DIALOG = ".ui-dialog:visible >> text=エラーがあります"

# 詳細の小窓の見出し → detail の項目名（型にあるものだけ集める）
DETAIL_FIELDS = {
    "科目名（英）": "nameEn",
    "E-mail": "email",
    "登録人数": "capacity",
    "研究室": "office",
    "オフィスアワー": "officeHours",
    "時間割": "scheduleText",
}
# 見出しはあるが、一覧の値を使うので detail には入れないもの（「受講年次」は grades に使う）
DETAIL_SKIP = {"授業コード", "科目名", "担当教員", "単位数", "開講学期", "受講年次"}

# 受講年次がこの書き方なら、学年の指定なし（grades は []）
NO_GRADE_TEXTS = ("学年指定なし", "カリキュラムにより異なります")

# 本文の見出しの番号 → detail.sections の項目名
# （見出しの文字は科目によって少し違う。例：「6．準備学習」「7．成績評価の方法」）
SECTION_KEYS = {
    1: "overview", 2: "goals", 3: "dp", 4: "plan", 5: "textbooks",
    6: "preparation", 7: "evaluation", 8: "requirements", 9: "notes",
}

# 小窓の表を、行ごとに [["h" か "v", 文字], …] の形で取り出す（ブラウザの中で動かす JavaScript）
# h＝見出しのマス、v＝値のマス。innerText は <br> を改行にしてくれる
READ_TABLE_JS = """el => Array.from(el.querySelectorAll(':scope > .rowStyle')).map(row =>
    Array.from(row.children).filter(c => c.classList.contains('colStyle')).map(c =>
        [c.classList.contains('ui-widget-header') ? 'h' : 'v', c.innerText]))"""


class Stop(Exception):
    # 集めるのを、その場でやめるとき（メンテナンスの時間になった、など）
    pass


def in_maintenance():
    return datetime.datetime.now().hour in MAINTENANCE_HOURS


def load_partial(path, year, semester):
    # 途中経過の一時ファイルを読む。なければ空
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if data.get("year") != year or data.get("semester") != semester:
        sys.exit(f"一時ファイル {path} の年度・学期がちがいます。--restart で最初からやり直してください。")
    return data["details"]


def save_partial(path, year, semester, details):
    # 途中経過を保存する。書いている途中で止まっても壊れないよう、別の名前で書いてから置きかえる
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"year": year, "semester": semester, "details": details}, f, ensure_ascii=False, indent=1)
    os.replace(temp, path)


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
    if in_maintenance():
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


def pair_cells(rows):
    # 表のマスを「見出し → 値」の組にする。小窓の表は次のような並びになっている
    #   行1：[見出し 授業コード][見出し 科目名][値][見出し 担当教員][値]
    #   行2：[値 授業コードの値][見出し 科目名（英）][値][見出し E-mail][値]
    #   行3：[見出し 単位数][見出し 受講年次]…（見出しだけの行）
    #   行4：[値][値]…（行3の見出しの値が、同じ順番で並ぶ）
    # そこで、値は「同じ行のすぐ左の見出し」に、それがなければ
    # 「まだ値が決まっていない見出しのうち、いちばん古いもの」に付ける
    pairs = []
    waiting = []  # まだ値が決まっていない見出し
    for row in rows:
        previous = None
        for kind, text in row:
            if kind == "h":
                if previous is not None:
                    waiting.append(previous)
                previous = text.strip()
            elif previous is not None:
                pairs.append((previous, text))
                previous = None
            elif waiting:
                pairs.append((waiting.pop(0), text))
        if previous is not None:
            waiting.append(previous)
    return pairs


def parse_grades(text):
    # 受講年次（例：「1年」「2・3年」「2年～4年」「3年以上」）→ [1] [2, 3] [2, 3, 4] [3, 4]
    # 読めなければ None
    text = clean(text)
    numbers = [int(n) for n in re.findall(r"[1-4]", text)]
    if not numbers or re.search(r"[05-9]", text):
        return None
    if re.search(r"[～~〜-]", text) and len(numbers) == 2:
        return list(range(numbers[0], numbers[1] + 1))
    if "以上" in text and len(numbers) == 1:
        return list(range(numbers[0], 5))
    return sorted(set(numbers))


def read_detail(page, row, code, seconds):
    # 一覧の科目名のリンクを押して詳細の小窓を開き、detail と grades を読んで、小窓を閉じる
    dialog = page.locator(DETAIL_DIALOG)
    page.click(f"[id='{row['linkId']}']")
    settle(page, seconds)
    if page.locator(ERROR_DIALOG).count():
        raise RuntimeError("サイトがエラーの画面を出しました")
    dialog.wait_for(state="visible", timeout=30000)
    rows = page.locator(DETAIL_TABLE).evaluate(READ_TABLE_JS)

    detail = {field: "" for field in DETAIL_FIELDS.values()}
    sections = {key: "" for key in SECTION_KEYS.values()}
    shown_code, grades_text, unknown = None, "", []
    for label, value in pair_cells(rows):
        value = value.strip()  # 本文は画面に出ているまま。前後の空白だけ消す
        m = re.match(r"(\d)\s*[.．]", clean(label))
        if m and int(m.group(1)) in SECTION_KEYS:
            sections[SECTION_KEYS[int(m.group(1))]] = value
        elif label in DETAIL_FIELDS:
            detail[DETAIL_FIELDS[label]] = value
        elif label == "授業コード":
            shown_code = clean(value)
        elif label == "受講年次":
            grades_text = value
        elif label not in DETAIL_SKIP:
            unknown.append(label)
    detail["sections"] = sections

    # 小窓を閉じる（×ボタン）
    dialog.locator(".ui-dialog-titlebar-close").click()
    dialog.wait_for(state="hidden", timeout=30000)
    wait(1)

    if shown_code != code:
        # 前の科目の小窓が残っていた、などのとき
        raise RuntimeError(f"開いた詳細の授業コードがちがいます（{shown_code!r}）")
    notes = []
    if unknown:
        notes.append(f"知らない見出しがありました（集めていません）：{'、'.join(unknown)}")
    # 「学年指定なし」「カリキュラムにより異なります。」は、型の「指定なし」として [] にする
    no_grade = grades_text.strip() == "" or any(w in grades_text for w in NO_GRADE_TEXTS)
    grades = [] if no_grade else parse_grades(grades_text)
    if grades is None:
        notes.append(f"受講年次が読めません（{grades_text!r}）。grades は [] にしました")
        grades = []
    return detail, grades, notes


def add_detail(page, row, course, problems, seconds, saved):
    # 1件の詳細を course に入れる。前に集めたもの（saved）があれば、それを使う
    # 新しく読んだときは saved に足す（呼び出し元が一時ファイルに保存する）。失敗したら1回だけやり直す
    code = course["code"]
    if code not in saved:
        if in_maintenance():
            raise Stop("深夜のメンテナンスの時間（1時〜5時）になりました")
        result = read_detail_with_retry(page, row, course, problems, seconds)
        if result is None:
            return False
        detail, grades, notes = result
        saved[code] = {"grades": grades, "detail": detail, "notes": notes}
        print(f"    詳細：{code} {course['name']}（集めた詳細 {len(saved)}件）")
    course["grades"] = saved[code]["grades"]
    course["detail"] = saved[code]["detail"]
    for note in saved[code]["notes"]:
        problems.append((code, note))
    return True


def read_detail_with_retry(page, row, course, problems, seconds):
    for attempt in (1, 2):
        try:
            return read_detail(page, row, course["code"], seconds)
        except Exception as e:  # 小窓が開かない・閉じない、など
            if attempt == 2:
                problems.append((course["code"], f"詳細を読めませんでした（{str(e).splitlines()[0]}）"))
                return None
            page.keyboard.press("Escape")  # 開いたままの小窓があれば閉じる
            wait(seconds * 2)


def collect(args, saved, partial_path):
    # ブラウザを開いて、一覧（と詳細）を集める。saved は前に集めた詳細（一時ファイルの中身）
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
                if args.detail:
                    before = len(saved)
                    add_detail(page, row, course, problems, args.wait, saved)
                    if len(saved) != before:
                        save_partial(partial_path, args.year, args.semester, saved)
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
    parser.add_argument("--no-detail", dest="detail", action="store_false",
                        help="詳細を開かず、一覧だけ集める（速い。grades は [] になる）")
    parser.add_argument("--restart", action="store_true", help="途中経過（一時ファイル）を捨てて、最初から集める")
    parser.add_argument("--out", help="書き出す JSON ファイル（標準：data/syllabus-{年度}-{学期}.json）")
    args = parser.parse_args()
    out = args.out or f"data/syllabus-{args.year}-{args.semester}.json"

    partial_path = f"data/.syllabus-{args.year}-{args.semester}.partial.json"

    check_maintenance()
    if args.restart and os.path.exists(partial_path):
        os.remove(partial_path)
    saved = load_partial(partial_path, args.year, args.semester) if args.detail else {}
    if saved:
        print(f"前に集めた詳細が {len(saved)}件あります。続きから集めます（最初からにするときは --restart）")

    # 通信が切れた・サイトがエラーを出した、などで止まったときは、少し待ってブラウザを開き直す
    # （集めた詳細は一時ファイルにあるので、続きから）
    for attempt in range(1, 4):
        try:
            courses, problems = collect(args, saved, partial_path)
            break
        except Stop as e:
            sys.exit(f"{e}。集めた詳細は保存しました。5時をすぎてから、同じコマンドで続きを集めてください。")
        except KeyboardInterrupt:
            sys.exit("止めました。集めた詳細は保存しました。同じコマンドで続きから集められます。")
        except Exception as e:
            if attempt == 3:
                raise
            print(f"うまくいかなかったので、60秒待ってからブラウザを開き直します（{str(e).splitlines()[0]}）")
            wait(60)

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

    print(f"書き出しました：{out}（科目 {len(courses)}件、うち詳細あり {sum('detail' in c for c in courses)}件）")
    # 全部の科目の詳細を集め終わったら、一時ファイルは消す（次に集めるときは最初から）
    if args.detail and not args.limit and all("detail" in c for c in courses) and os.path.exists(partial_path):
        os.remove(partial_path)
        print(f"全部の詳細を集め終わったので、一時ファイル {partial_path} を消しました")
    if problems:
        print(f"集められなかった・型に合わなかったもの：{len(problems)}件")
        for what, why in problems:
            print(f"  - {what}：{why}")


if __name__ == "__main__":
    main()
