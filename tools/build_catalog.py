# シラバスのデータと時間割のデータを照らし合わせて、アプリで使うファイルを作るプログラム
#
# 使い方：
#   python tools/build_catalog.py data/syllabus-2026-s2.json data/timetable-2026-s2.json
#
# 作るもの：
#   data/catalog-{年度}-{学期}.json            … 「授業を探す」で使う軽い一覧（本文・メールなし）
#   data/syllabus/{年度}-{学期}/{授業コード}.json … 「シラバスを見る」で、1科目ずつ読み込む詳細
#
# アプリを公開すると data/ のファイルは誰でもダウンロードできるので、
# 本文・メールアドレスを入れるかどうかは、ここ（作るとき）で決める：
#   --no-sections  … 本文（授業の概要など）を入れない
#   --with-email   … 先生のメールアドレスを入れる（ふつうは入れない）
#   --with-graduate … 大学院の科目（授業コードが jgy で始まる）も入れる（ふつうは入れない）
#
# 照らし合わせ方（docs/syllabus-scraping-notes.md も参照）：
#   1. 科目名が同じで、先生が1人以上同じ（空白は無視）で、曜日・時限が1つ以上同じ
#      （候補が2件以上なら、クラスでしぼる）
#   2. 1 で決まらなければ、科目名とクラスが同じ（クラスはかっこと空白を無視して比べる）
#   3. 1・2 でつながらなかったものは、先生が1人以上同じで（先生の書き方のちがいは無視。時間割の先生が
#      「○○学科教員」「未定」なら問わない。下の same_teacher_slot）、曜日・時限が1つ以上同じで、
#      名前が「書き方のちがいだけ」のときにつなぐ（ゆるい比べ方。下の loose_name_match）
#        ・空白・かっこ・「・」・全角／半角のちがいは無視する（例：テーピングマッサージ ＝ テーピング・マッサージ）
#        ・シラバスの名前 ＝ 時間割の名前＋クラス（例：プログラミング基礎 (A) ＝ プログラミング基礎＋A）
#        ・シラバスの名前＋クラス ＝ 時間割の名前（例：病態生理学＋含:病理学 ＝ 病態生理学(含:病理学)）
#        ・シラバスのクラスの欄 ＝ 時間割の名前（例：人間発達論〔クラス：生涯発達論〕＝ 生涯発達論）
#   4. それでもつながらない組は、人が確かめて対応表（--aliases、例：data/src/catalog-aliases.json）に書いたものだけつなぐ
#      （ゼミの「専門演習IV」と「専門演習V」のように、先生とコマが同じでも別の授業があるので、自動ではつながない）
#   どれも、候補がちょうど1件のときだけつなぐ（2件以上なら、つながずに別々の科目のままにする）
#   つながらなかった組のうち、先生とコマが同じものは「確かめてほしい組」として最後に出す（対応表に書くかを人が決める）
import argparse
import datetime
import json
import os
import re
import sys
import unicodedata

SEMESTER_LABELS = {"s1": "前期", "s2": "後期"}

# 大学院の科目の授業コードの頭
GRADUATE_PREFIX = "jgy"


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def no_space(text):
    # 空白をすべて除く（先生の名前の「島康貴」と「島 康貴」を同じものとして比べるため）
    return re.sub(r"\s", "", text)


def same_class(a, b):
    # クラスが同じか。かっこと空白は無視して比べる（シラバス「テニスA」と時間割「(テニス)A」を同じとみなす）
    strip = lambda s: re.sub(r"[\s()]", "", s)
    return strip(a) == strip(b)


def slot_set(course):
    return {(s["day"], s["period"]) for s in course["slots"]}


def loose(text):
    # ゆるく比べるための形：全角／半角をそろえ（NFKC）、空白・かっこ・「・」を除く
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"[\s()\[\]・･]", "", text)


# 時間割で、先生の名前の代わりに書いてあるもの（例：「健康情報学科教員」「未定」）
GENERIC_TEACHER = re.compile(r".+学科教員|未定")


def teacher_key(name):
    # 先生の名前をゆるく比べるための形：全角／半角をそろえ、空白と「・」を除く
    return re.sub(r"[\s・･]", "", unicodedata.normalize("NFKC", name))


def is_generic_teacher(tt):
    # 時間割の先生が「○○学科教員」「未定」だけか
    return bool(tt["teachers"]) and all(GENERIC_TEACHER.fullmatch(teacher_key(x)) for x in tt["teachers"])


def same_teacher_slot(syl, tt):
    # 先生が1人以上同じで、曜日・時限が1つ以上同じか（ゆるい比べ方。3 の段階と報告で使う）
    #   ・空白と「・」は無視する（「シンティア ウィッカー」＝「シンティア・ウィッカー」）
    #   ・時間割の先生の欄に、シラバスの先生の名前が含まれていれば同じ（「嘉納英明・山城千秋」に「山城 千秋」）
    #   ・時間割の先生が「○○学科教員」「未定」なら、先生は問わない（コマだけで比べる）
    if not slot_set(syl) & slot_set(tt):
        return False
    if is_generic_teacher(tt):
        return True
    tt_all = "、".join(teacher_key(x) for x in tt["teachers"])
    return any(teacher_key(x) and teacher_key(x) in tt_all for x in syl["teachers"])


def loose_name_match(syl, tt):
    # 名前が「書き方のちがいだけ」か（上の説明の 3）
    s_name, s_class = loose(syl["name"]), loose(syl["class"])
    t_name, t_class = loose(tt["name"]), loose(tt["class"])
    if s_name == t_name and (s_class == t_class or not s_class or not t_class):
        return True
    if t_class and s_name == t_name + t_class:
        return True
    if s_class and not t_class and t_name == s_name + s_class:
        return True
    return bool(s_class) and s_class == t_name and not t_class


def find_match(syl, timetable):
    # シラバスの科目 syl に合う、時間割の科目の番号を返す。決まらなければ None
    #   返す2つ目の値：どの方法で決まったか、または決まらなかった理由
    same_name = [i for i, t in enumerate(timetable) if t["name"] == syl["name"]]
    if not same_name:
        return None, "時間割に同じ科目名がない"

    teachers = {no_space(x) for x in syl["teachers"]}
    by_teacher_slot = [
        i for i in same_name
        if teachers & {no_space(x) for x in timetable[i]["teachers"]}
        and slot_set(syl) & slot_set(timetable[i])
    ]
    if len(by_teacher_slot) == 1:
        # クラスがちがい、科目名・クラス・コマまで同じ行がほかに1件あれば、そちらにする
        # （例：教養演習II（国文5）。先生の1人〔小番 達〕が国文1 の先生でもあり、もう1人の書き方が
        #   シラバス「金 孝珍」と時間割「キム・ヒョジン」でちがうため、国文1 の行とつながってしまう）
        i = by_teacher_slot[0]
        if not same_class(timetable[i]["class"], syl["class"]):
            exact = [j for j in same_name if same_class(timetable[j]["class"], syl["class"])
                     and slot_set(syl) & slot_set(timetable[j])]
            if len(exact) == 1:
                return exact[0], "科目名＋クラス＋コマ"
        return i, "科目名＋先生＋コマ"
    if len(by_teacher_slot) > 1:
        # 候補が2件以上なら、クラスでしぼる（同じ先生・同じコマで、クラスだけちがう授業があるため）
        narrowed = [i for i in by_teacher_slot if same_class(timetable[i]["class"], syl["class"])]
        if len(narrowed) == 1:
            return narrowed[0], "科目名＋先生＋コマ＋クラス"
        return None, f"候補が{len(by_teacher_slot)}件ある（科目名＋先生＋コマ）"

    by_class = [i for i in same_name if same_class(timetable[i]["class"], syl["class"])]
    if len(by_class) == 1:
        return by_class[0], "科目名＋クラス"
    if len(by_class) > 1:
        return None, f"候補が{len(by_class)}件ある（科目名＋クラス）"
    return None, "科目名は同じだが、先生・コマ・クラスが合わない"


def clean_targets(targets):
    # 時間割の「対象」（例：「文化2」「共通1」）をそろえる
    #   「看護2（改行）看護編」のように2行目に補足があるものは、1行目だけにする
    result = []
    for t in targets:
        first = t.split("\n")[0].strip()
        if first and first not in result:
            result.append(first)
    return result


def catalog_entry(syl=None, tt=None):
    # 「授業を探す」の一覧の1件を作る
    #   シラバスと時間割の両方があるとき：名前・先生・開講区分・学年・単位はシラバス、コマと教室は時間割のものを使う
    #   どちらか片方だけのとき：あるほうの情報だけで作る（教室や授業コードは空になる）
    if tt is not None:
        slots = tt["slots"]
        rooms = tt["rooms"]
        intensive = tt["intensive"]
        remote = tt["remote"]
    else:
        slots = [{"day": s["day"], "period": s["period"], "rooms": []} for s in syl["slots"]]
        rooms = []
        # 曜日・時限がない科目（集中講義・実習など）は、集中講義の欄で探せるようにする
        intensive = len(slots) == 0
        remote = False

    base = syl if syl is not None else tt
    if syl is not None:
        types = syl["type"]
    else:
        types = ["集中講義"] if tt["intensive"] else []
    grades = (syl["grades"] if syl is not None and syl["grades"] else None) or (tt["grades"] if tt else [])
    credits = syl["credits"] if syl is not None else tt["credits"]

    return {
        "code": syl["code"] if syl is not None else "",  # 授業コード。時間割にしかない科目は ""
        "name": base["name"],
        "class": base["class"],
        "teachers": base["teachers"],
        "type": types,
        "intensive": intensive,
        "slots": slots,
        "rooms": rooms,
        "grades": grades,
        "credits": credits,
        "remote": remote,
        # 対象の学科・学年（例：["文化2", "観光2"]。「文化2」は国際文化学科の2年以上が取れる）。
        # 時間割にしかない情報なので、シラバスだけの科目は []
        "targets": clean_targets(tt["targets"]) if tt else [],
        # 時間割での名前（シラバスと書き方がちがうときだけ。例：「プログラミング基礎（A）」）。
        # アプリは「授業を探す」のキーワードと、登録済みの科目を探すときに使う
        **({"ttName": tt_name(tt)} if syl is not None and tt is not None and tt_name(tt) != tt_name(syl) else {}),
    }


def tt_name(course):
    # アプリの科目名の形（「名前（クラス）」。js/views/form-parts.js の courseNameText と同じ）
    return f"{course['name']}（{course['class']}）" if course["class"] else course["name"]


# メールアドレスの形（例：xxx@meio-u.ac.jp）。「@1,000円」のような書き方は当てはまらない
EMAIL_PATTERN = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
EMAIL_REPLACEMENT = "［メールアドレス：大学のシラバス照会で確認してください］"


def hide_emails(value):
    # 文字の中のメールアドレスを伏せる（先生が本文やオフィスアワーに書いていることがあるため）
    if isinstance(value, str):
        return EMAIL_PATTERN.sub(EMAIL_REPLACEMENT, value)
    if isinstance(value, dict):
        return {k: hide_emails(v) for k, v in value.items()}
    return value


def detail_file(syl, with_sections, with_email):
    # 「シラバスを見る」で読み込む、1科目の詳細
    detail = dict(syl.get("detail", {}))
    if not with_email:
        detail.pop("email", None)
        detail = hide_emails(detail)
    if not with_sections:
        detail.pop("sections", None)
    return {
        "code": syl["code"],
        "name": syl["name"],
        "class": syl["class"],
        "teachers": syl["teachers"],
        "type": syl["type"],
        "slots": syl["slots"],
        "grades": syl["grades"],
        "credits": syl["credits"],
        "detail": detail,
    }


def write_json(path, data, indent=None):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":"))
        f.write("\n")


def main():
    parser = argparse.ArgumentParser(description="シラバスと時間割を照らし合わせて、アプリで使うファイルを作る")
    parser.add_argument("syllabus", help="シラバスのデータ（例：data/syllabus-2026-s2.json）")
    parser.add_argument("timetable", help="時間割のデータ（例：data/timetable-2026-s2.json）")
    parser.add_argument("--no-sections", action="store_true", help="本文を入れない")
    parser.add_argument("--with-email", action="store_true", help="先生のメールアドレスを入れる")
    parser.add_argument("--with-graduate", action="store_true", help="大学院の科目も入れる")
    parser.add_argument("--aliases", help="人が確かめた、名前のちがう組の対応表（例：data/src/catalog-aliases.json）")
    args = parser.parse_args()

    syllabus = load(args.syllabus)
    timetable = load(args.timetable)
    if (syllabus["year"], syllabus["semester"]) != (timetable["year"], timetable["semester"]):
        sys.exit("シラバスと時間割の年度・学期がちがいます。")
    year, semester = syllabus["year"], syllabus["semester"]
    tt_courses = timetable["courses"]

    syl_courses = [
        c for c in syllabus["courses"]
        if args.with_graduate or not c["code"].startswith(GRADUATE_PREFIX)
    ]
    skipped_graduate = len(syllabus["courses"]) - len(syl_courses)

    # --- 照らし合わせ ---
    match = {}           # シラバスの科目の番号 → 時間割の科目の番号
    counts = {}          # 決まった方法・決まらなかった理由ごとの件数
    reasons = {}         # つながらなかったシラバスの科目の番号 → 理由
    # 1・2：科目名が同じもの
    for k, syl in enumerate(syl_courses):
        index, reason = find_match(syl, tt_courses)
        if index is None:
            reasons[k] = reason
        else:
            match[k] = index
            counts[reason] = counts.get(reason, 0) + 1
    # 3：名前が書き方のちがいだけのもの
    #   時間割の1行に、いくつかの授業がまとめて書いてあることがある（例：健康情報専門演習II の9つのゼミが
    #   「健康情報学科教員」の1行）ので、1・2 と同じく、1つの時間割の科目に2つ以上のシラバスをつないでもよい
    for k in sorted(reasons):
        found = [i for i, t in enumerate(tt_courses)
                 if same_teacher_slot(syl_courses[k], t) and loose_name_match(syl_courses[k], t)]
        if len(found) == 1:
            match[k] = found[0]
            del reasons[k]
            how = ("名前の書き方のちがい＋コマ（時間割の先生が「○○学科教員」など）" if is_generic_teacher(tt_courses[found[0]])
                   else "名前の書き方のちがい＋先生＋コマ")
            counts[how] = counts.get(how, 0) + 1
    # 4：人が確かめた対応表
    aliases = load(args.aliases)["pairs"] if args.aliases else []
    by_code = {s["code"]: k for k, s in enumerate(syl_courses)}
    alias_problems = []
    for pair in aliases:
        k = by_code.get(pair["code"])
        if k is None or k not in reasons:
            alias_problems.append(f"{pair['code']}：シラバスにないか、もうつながっている")
            continue
        # 時間割の1行に、いくつかのクラスがまとめて書いてあることがある（例：教養演習II の「(ス1)~(ス4)」）ので、
        # ほかのシラバスとつながっている行にもつないでよい
        found = [i for i, t in enumerate(tt_courses)
                 if t["name"] == pair["name"] and same_class(t["class"], pair.get("class", ""))
                 and slot_set(syl_courses[k]) & slot_set(t)]
        if len(found) != 1:
            alias_problems.append(f"{pair['code']}：時間割の「{pair['name']}」（{pair.get('class') or 'クラスなし'}）で"
                                  f"コマが同じものが{len(found)}件")
            continue
        match[k] = found[0]
        del reasons[k]
        counts["対応表"] = counts.get("対応表", 0) + 1
    for reason in reasons.values():
        counts[reason] = counts.get(reason, 0) + 1

    entries = []
    used_tt = set(match.values())  # シラバスとつながった時間割の科目の番号
    unmatched = [(syl_courses[k], reasons[k]) for k in sorted(reasons)]  # つながらなかったシラバスの科目（報告用）
    for k, syl in enumerate(syl_courses):
        entries.append(catalog_entry(syl=syl, tt=tt_courses[match[k]]) if k in match else catalog_entry(syl=syl))

    # シラバスとつながらなかった時間割の科目も、「授業を探す」に出す
    tt_only = [t for i, t in enumerate(tt_courses) if i not in used_tt]
    for t in tt_only:
        entries.append(catalog_entry(tt=t))

    # 並べ替え：ふつうの科目（月曜1限から順）→ 集中講義、同じなら科目名順
    def sort_key(c):
        first = min(((s["day"] or 7), s["period"]) for s in c["slots"]) if c["slots"] else (9, 9)
        return (c["intensive"], first, c["name"], c["class"])
    entries.sort(key=sort_key)

    # --- 書き出し ---
    term = f"{year}-{semester}"
    catalog_path = os.path.join("data", f"catalog-{term}.json")
    write_json(catalog_path, {
        "year": year,
        "semester": semester,
        "label": f"{year}年度 {SEMESTER_LABELS[semester]}",
        "builtAt": datetime.date.today().isoformat(),
        "sources": {
            "syllabus": {"collectedAt": syllabus["collectedAt"], "source": syllabus["source"]},
            "timetable": {"sourceUpdatedAt": timetable["sourceUpdatedAt"], "source": timetable["source"]},
        },
        "hasSections": not args.no_sections,
        "courses": entries,
    })

    # 詳細は1科目1ファイル。前に作った古いファイルが残らないように、先に消してから作る
    detail_dir = os.path.join("data", "syllabus", term)
    os.makedirs(detail_dir, exist_ok=True)
    for name in os.listdir(detail_dir):
        if name.endswith(".json"):
            os.remove(os.path.join(detail_dir, name))
    for syl in syl_courses:
        write_json(os.path.join(detail_dir, f"{syl['code']}.json"),
                   detail_file(syl, not args.no_sections, args.with_email))

    # --- 報告 ---
    matched = len(syl_courses) - len(unmatched)
    print(f"書き出しました：{catalog_path}（{len(entries)}件、{os.path.getsize(catalog_path) // 1024}KB）")
    print(f"           ：{detail_dir}/ に {len(syl_courses)}ファイル")
    print(f"  本文：{'なし' if args.no_sections else 'あり'}　メールアドレス：{'あり' if args.with_email else 'なし'}"
          f"　大学院の科目：{'あり' if args.with_graduate else f'なし（{skipped_graduate}件を除いた）'}")
    print(f"照らし合わせ：シラバス {len(syl_courses)}件のうち {matched}件が時間割とつながった")
    for reason, n in sorted(counts.items(), key=lambda x: -x[1]):
        print(f"  - {reason}：{n}件")
    print(f"時間割にしかない科目：{len(tt_only)}件（授業コードなしで一覧に入れた）")
    print("つながらなかったシラバスの科目（理由が「同じ科目名がない」以外）：")
    for syl, reason in unmatched:
        if reason != "時間割に同じ科目名がない":
            print(f"  - {syl['code']} {syl['name']}（{syl['class'] or 'クラスなし'}）／{'、'.join(syl['teachers'])}：{reason}")
    for p in alias_problems:
        print(f"！ 対応表：{p}")
    # 確かめてほしい組：つながらなかったシラバスの科目と、先生・コマが同じで、つながっていない時間割の科目
    print("確かめてほしい組（先生とコマが同じで、名前がちがう。同じ授業なら対応表に書く）：")
    n = 0
    for syl, _ in unmatched:
        for t in tt_only:
            if same_teacher_slot(syl, t):
                n += 1
                print(f"  - {syl['code']} {tt_name(syl)} ⇔ 時間割「{t['name']}」（{t['class'] or 'クラスなし'}）"
                      f"／{'、'.join(syl['teachers'])}")
    print(f"  {n}組")


if __name__ == "__main__":
    main()
