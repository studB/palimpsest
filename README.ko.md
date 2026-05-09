# palimpsest (`pamp`)

[English](./README.md) | **한국어**

소설 텍스트를 구조화된 추상 구문 트리로 파싱하고, HTML-like 평문으로 직렬화하며, 두 버전 간 변화를 추적하는 CLI 도구.

## Install

```sh
bun install
bun run build      # dist/pamp.js (Node 호환 단일 번들)
```

이후 `bunx pamp` (Bun) 또는 `npx pamp` / `node ./dist/pamp.js` (Node ≥ 18)로 실행. `npm link`(또는 `bun link`)로 글로벌 `pamp` 명령으로 등록할 수도 있습니다.

## Usage

```sh
pamp parse <file> [--pretty] [--indent <str>]
pamp restore <file>
pamp diff <old> <new>
pamp --help
```

### parse

소설 텍스트를 HTML-like 구조화 형태로 출력 (stdout):

```sh
pamp parse novel.txt > novel.html
pamp parse novel.txt --pretty            # 들여쓰기·줄바꿈 추가
pamp parse novel.txt --pretty --indent "    "
```

### restore

HTML-like 구조 → 원본 텍스트:

```sh
pamp restore novel.html > novel.restored.txt
diff novel.txt novel.restored.txt        # 빈 출력 = 완전 round-trip
```

### diff

두 버전 비교 (git-diff 스타일 + 하단 요약 통계):

```sh
pamp diff old.txt new.txt
```

```
@@ chapter[0]/paragraph[2]/narration[0] @@
- 안녕하세요.
+ 안녕하십니까.

---
narration: ~1
total: 1 change
```

## Parsing rules

| 규칙 | 노드 |
|---|---|
| 줄 시작이 `# ` (예: `# 제1장`) | `chapter` |
| `***`, `---`, `===` 같은 기호 3개 이상만 있는 줄 | `scene` |
| 빈 줄로 구분된 텍스트 블록 | `paragraph` |
| 한 paragraph 안에서 `「...」` 또는 `"..."` | `conversation` |
| 그 외 텍스트 | `narration` |

## HTML-like format

직렬화 출력은 HTML 비슷한 평문입니다. 압축된 태그명을 사용하고, 모든 content 노드에 `x` 속성으로 content-based hash가 붙습니다.

### 태그

| 태그 | 의미 | 자식 |
|---|---|---|
| `<book>` | document — 최상위 컨테이너 | `s`/`ch`/`sc`/`p` |
| `<ch>` | chapter | `h` (heading) → `s`/`sc`/`p` |
| `<sc>` | scene | `m` (marker) → `s`/`p` |
| `<p>` | paragraph | `s`/`n`/`d` |
| `<n>` | narration (서술) | text |
| `<d>` | conversation (대화) | text |
| `<h>` | chapter heading raw | text |
| `<m>` | scene marker raw | text |
| `<s>` | separator (공백·개행) | text |

### Hash 속성

`x="<8자 hex>"` — 각 content 태그에 부여되는 FNV-1a 32-bit hash (`<s>` 제외). 리프 노드는 raw 텍스트 hash, 컨테이너는 자식 hash + separator를 결합한 structural hash. 결정론적이며 외부 식별·diff 가속에 활용. deserialize 시 `x`는 무시되고 재계산되므로 외부 참고용으로만 신뢰하세요.

### 이스케이프

| 원문자 | 인코딩 |
|---|---|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |

다른 문자(개행·따옴표·한글 등)는 그대로 둡니다.

### 예제 (`--pretty`)

```xml
<book x="3729caaa">
  <s></s>
  <ch x="01a52c7d">
    <h x="3e872f8f"># 제1장
</h>
    <s>
</s>
    <p x="1af30588">
      <s></s>
      <n x="ea4f2395">그가 말했다.</n>
      <s> </s>
      <d x="5bf8f4c4">"안녕."</d>
      <s></s>
    </p>
    <s></s>
  </ch>
  <s></s>
</book>
```

### 제약

- 태그 사이의 추가 공백은 무시되지만, content 태그(`s`/`h`/`m`/`n`/`d`) 안의 모든 문자는 정확히 보존됩니다. 손으로 편집할 때 주의하세요.
- 단일 따옴표(`'...'`) 등 v1에선 인식하지 않습니다.
- backwards-compat 없음 — 포맷 변경 시 마이그레이션이 필요합니다.

## Development

```sh
bun test           # 회귀 + CLI 통합 테스트 (110+ tests)
bunx tsc --noEmit  # 타입 체크
bun run build      # dist/pamp.js 재생성
```
