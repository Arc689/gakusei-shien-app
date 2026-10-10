# シラバスのデータ（JSON）が、決めた型どおりかをチェックするプログラム
# 型の説明は docs/syllabus-format.md を参照
#
# 使い方：python tools/check_syllabus.py data/syllabus-2026-s2.json
import json
import re
import sys

# 開講区分として使える値
TYPES = {"週間授業", "隔週偶数", "隔週奇数", "集中講義", "演習"}

# 科目に必要な項目と、その型
COURSE_FIELDS = {
    "code": str,
    "name": str,
    "class": str,
    "teachers": list,
    "type": list,
    "slots": list,
    "grades": list,
    "credits": int,
}

# 書かなくてもよい項目（詳細をまだ集めていない科目は書かない）
OPTIONAL_FIELDS = {"detail"}

# 詳細（detail）の中の項目。すべて文字列（sections だけはオブジェクト）
DETAIL_FIELDS = {"nameEn", "email", "capacity", "office", "officeHours", "scheduleText", "sections"}

# 本文（detail.sections）の中の項目。すべて文字列
SECTION_FIELDS = {
    "overview", "goals", "dp", "plan", "textbooks",
    "preparation", "evaluation", "requirements", "notes",
}


def is_int(value):
    # True / False も int の仲間なので、それは除く
    return isinstance(value, int) and not isinstance(value, bool)


def check_text(errors, where, field, value):
    # 文字列の決まり：前後に空白がない、全角スペースがない
    if value != value.strip():
        errors.append(f"{where}: {field} の前後に空白があります（{value!r}）")
    if "　" in value:
        errors.append(f"{where}: {field} に全角スペースがあります（{value!r}）")


def check_course(errors, index, course):
    where = f"courses[{index}]（{course.get('code', '?')} {course.get('name', '')}）"

    if not isinstance(course, dict):
        errors.append(f"courses[{index}]: 科目は {{ }} の形にしてください")
        return

    # 項目がそろっているか、余分な項目がないか、型が合っているか
    for field, expected in COURSE_FIELDS.items():
        if field not in course:
            errors.append(f"{where}: {field} がありません")
        elif expected is int and not is_int(course[field]):
            errors.append(f"{where}: {field} は数値にしてください")
        elif expected is not int and not isinstance(course[field], expected):
            errors.append(f"{where}: {field} の型がちがいます（{expected.__name__} にしてください）")
    for field in course:
        if field not in COURSE_FIELDS and field not in OPTIONAL_FIELDS:
            errors.append(f"{where}: 決めていない項目 {field} があります")
    if any(e.startswith(where) for e in errors):
        return  # 型がちがうと、この先のチェックができない

    if course["code"] == "":
        errors.append(f"{where}: code が空です")
    if course["name"] == "":
        errors.append(f"{where}: name が空です")
    for field in ("code", "name", "class"):
        check_text(errors, where, field, course[field])

    for teacher in course["teachers"]:
        if not isinstance(teacher, str) or teacher == "":
            errors.append(f"{where}: teachers の中に空や文字列でないものがあります")
        else:
            check_text(errors, where, "teachers", teacher)
        if isinstance(teacher, str) and "@" in teacher:
            errors.append(f"{where}: teachers にメールアドレスのようなものがあります")

    # 開講区分は配列。1つ以上あって、どれも決めた値であること
    if len(course["type"]) == 0:
        errors.append(f"{where}: type が空です")
    for t in course["type"]:
        if t not in TYPES:
            errors.append(f"{where}: type の中は {sorted(TYPES)} のどれかにしてください（{t!r}）")

    for slot in course["slots"]:
        if not isinstance(slot, dict) or set(slot) != {"day", "period"}:
            errors.append(f"{where}: slots の中は {{\"day\": 数字, \"period\": 数字}} の形にしてください")
            continue
        if not is_int(slot["day"]) or not 0 <= slot["day"] <= 6:
            errors.append(f"{where}: day は 0〜6 にしてください（{slot['day']!r}）")
        if not is_int(slot["period"]) or not 1 <= slot["period"] <= 7:
            errors.append(f"{where}: period は 1〜7 にしてください（{slot['period']!r}）")
    if "集中講義" not in course["type"] and len(course["slots"]) == 0:
        # エラーではないが、確認してほしいもの
        print(f"確認: {where}: 集中講義ではないのに slots が空です")

    for grade in course["grades"]:
        if not is_int(grade) or not 1 <= grade <= 4:
            errors.append(f"{where}: grades は 1〜4 の数字にしてください（{grade!r}）")

    if "detail" in course:
        check_detail(errors, where, course["detail"])


def check_fields(errors, where, name, value, fields):
    # { } の形で、決めた項目がそろっていて、余分な項目がないか
    if not isinstance(value, dict):
        errors.append(f"{where}: {name} は {{ }} の形にしてください")
        return False
    for field in fields - set(value):
        errors.append(f"{where}: {name}.{field} がありません")
    for field in set(value) - fields:
        errors.append(f"{where}: {name} に決めていない項目 {field} があります")
    return True


def check_detail(errors, where, detail):
    # 詳細（detail）のチェック。本文は改行を含んでよいので、前後の空白だけ確認する
    if not check_fields(errors, where, "detail", detail, DETAIL_FIELDS):
        return
    for field in DETAIL_FIELDS - {"sections"}:
        value = detail.get(field)
        if field in detail and not isinstance(value, str):
            errors.append(f"{where}: detail.{field} は文字列にしてください（ない場合は \"\"）")
        elif isinstance(value, str) and value != value.strip():
            errors.append(f"{where}: detail.{field} の前後に空白があります")
    sections = detail.get("sections")
    if "sections" in detail and check_fields(errors, where, "detail.sections", sections, SECTION_FIELDS):
        for field, value in sections.items():
            if field in SECTION_FIELDS and not isinstance(value, str):
                errors.append(f"{where}: detail.sections.{field} は文字列にしてください（ない場合は \"\"）")
            elif isinstance(value, str) and value != value.strip():
                errors.append(f"{where}: detail.sections.{field} の前後に空白があります")


def check_file(path):
    errors = []
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except UnicodeDecodeError:
        return ["文字コードを UTF-8 にしてください"], 0
    except json.JSONDecodeError as e:
        return [f"JSON の書き方がまちがっています（{e.lineno}行目 {e.colno}文字目: {e.msg}）"], 0

    if not isinstance(data, dict):
        return ["ファイル全体を { } の形にしてください"], 0

    # 全体の項目
    if not is_int(data.get("year")):
        errors.append("year は数値にしてください（例：2026）")
    if data.get("semester") not in ("s1", "s2"):
        errors.append('semester は "s1"（前期）か "s2"（後期）にしてください')
    if not isinstance(data.get("source"), str):
        errors.append("source（集めたページの URL）がありません")
    if not isinstance(data.get("collectedAt"), str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data["collectedAt"]):
        errors.append('collectedAt は "YYYY-MM-DD" の形にしてください')
    courses = data.get("courses")
    if not isinstance(courses, list):
        errors.append("courses（科目の一覧）がありません")
        return errors, 0

    # 科目ごと
    for i, course in enumerate(courses):
        check_course(errors, i, course)

    # 授業コードの重複
    seen = set()
    for course in courses:
        code = course.get("code") if isinstance(course, dict) else None
        if code in seen:
            errors.append(f"授業コード {code} が重複しています")
        seen.add(code)

    return errors, len(courses)


def main():
    if len(sys.argv) != 2:
        print("使い方：python tools/check_syllabus.py data/syllabus-2026-s2.json")
        sys.exit(2)
    errors, count = check_file(sys.argv[1])
    if errors:
        print(f"NG：{len(errors)}件の問題があります")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print(f"OK：{count}件の科目")


if __name__ == "__main__":
    main()
