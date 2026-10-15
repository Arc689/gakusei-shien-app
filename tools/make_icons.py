# アプリのアイコン（仮のもの）を作るプログラム
# 青い背景に、白い時間割（表）の形を描く。チームでデザインしたアイコンができたら、icons/ の画像を差し替える
#
# 使い方：python tools/make_icons.py
# 必要なもの：Pillow（pip install pillow）
#
# 作るもの（icons/ フォルダ）：
#   icon-192.png / icon-512.png … ふつうのアイコン（角が丸い）
#   icon-maskable-512.png       … スマホが形を切り抜いても欠けないように、余白を大きくとったアイコン
#   apple-touch-icon.png        … iPhone のホーム画面用（180×180。角は iPhone が丸める）
#   favicon-32.png              … ブラウザのタブに出る小さいアイコン
import os

from PIL import Image, ImageDraw

ACCENT = (37, 99, 235)  # アプリのアクセントカラー（css/style.css の --accent と同じ #2563eb）
WHITE = (255, 255, 255)
SCALE = 4  # 大きく描いてから縮めると、線のふちがなめらかになる


def draw_icon(size, *, rounded, content_ratio):
    # size：画像の大きさ、rounded：背景の角を丸めるか、content_ratio：時間割の形の大きさ（画像に対する割合）
    big = size * SCALE
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 背景
    if rounded:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * 0.22), fill=ACCENT)
    else:
        d.rectangle([0, 0, big - 1, big - 1], fill=ACCENT)

    # 時間割の形（白い枠と、縦横の線）
    box = big * content_ratio
    left = (big - box) / 2
    top = (big - box) / 2
    line = max(int(big * 0.035), 2)
    d.rounded_rectangle([left, top, left + box, top + box], radius=int(box * 0.12), outline=WHITE, width=line)
    # 上の見出しの帯（曜日の行）。上の2つの角だけ、枠と同じように丸める
    header = top + box * 0.26
    d.rounded_rectangle([left, top, left + box, header], radius=int(box * 0.12), fill=WHITE,
                        corners=(True, True, False, False))
    # 縦の線2本・横の線2本（表のマス）
    for i in (1, 2):
        x = left + box * i / 3
        d.line([(x, header), (x, top + box)], fill=WHITE, width=line)
        y = header + (top + box - header) * i / 3
        d.line([(left + line / 2, y), (left + box - line / 2, y)], fill=WHITE, width=line)  # 枠からはみ出さない長さ

    return img.resize((size, size), Image.LANCZOS)


def main():
    out = "icons"
    os.makedirs(out, exist_ok=True)
    draw_icon(192, rounded=True, content_ratio=0.56).save(os.path.join(out, "icon-192.png"))
    draw_icon(512, rounded=True, content_ratio=0.56).save(os.path.join(out, "icon-512.png"))
    # 切り抜かれても欠けないように、中身を小さめ（中央の80%の範囲に収まる大きさ）にする
    draw_icon(512, rounded=False, content_ratio=0.46).save(os.path.join(out, "icon-maskable-512.png"))
    draw_icon(180, rounded=False, content_ratio=0.56).convert("RGB").save(os.path.join(out, "apple-touch-icon.png"))
    draw_icon(32, rounded=True, content_ratio=0.62).save(os.path.join(out, "favicon-32.png"))
    print("icons/ にアイコンを作りました")


if __name__ == "__main__":
    main()
