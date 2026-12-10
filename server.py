import json
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

URL = 'https://www.kawaba.co.jp/gelande/'
OUTPUT = Path(__file__).resolve().with_name('kawaba.json')


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def parse(html):
    parser = PageText()
    parser.feed(html)
    text = ' '.join(' '.join(parser.parts).split())

    def extract(pattern):
        match = re.search(pattern, text)
        return match.group(1).strip() if match else None

    updated = extract(r'更新時間\s*(\d{4}/\d{1,2}/\d{1,2}[ /]*\d{1,2}:\d{2})')
    if not updated or '山の気温' not in text:
        raise ValueError('公式情報の形式を確認できません')
    # 営業中と推測せず、明示された休止情報のみ判定する。
    status = '営業一時休止' if '営業を一時休止しております' in text else None
    return {
        'name': '川場スキー場',
        'temperature': extract(r'山の気温\s*(-?\d+(?:\.\d+)?)\s*[℃°]'),
        'wind_speed': extract(r'風速\s*(\d+(?:\.\d+)?)\s*m/s'),
        'snow_quality': extract(r'雪質\s*(.{1,30}?)\s*風速'),
        'snow_depth': extract(r'積雪\s*(\d+(?:\.\d+)?)\s*cm'),
        'status': status,
        'updated_at': updated,
        'fetched_at': datetime.now(timezone.utc).isoformat(),
        'source': URL,
    }


def main():
    request = Request(URL, headers={'User-Agent': 'SnowFinder/0.5'})
    with urlopen(request, timeout=20) as response:
        html = response.read().decode('utf-8')
    data = parse(html)
    temp = OUTPUT.with_suffix('.json.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(OUTPUT)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    print('保存完了: kawaba.json')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print('更新失敗（既存データは保持）:', error)
        raise SystemExit(1)
