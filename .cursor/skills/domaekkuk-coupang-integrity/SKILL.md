---
name: domaekkuk-coupang-integrity
description: 도매꾹↔쿠팡 필드 매핑 정합성 검증. "정합성", "도매꾹 쿠팡", "매핑 검증", "필드 일치" 요청 시 적용.
---

# 도매꾹↔쿠팡 정합성 검증

도매꾹 수집 데이터가 쿠팡 ApiRequestMessage에 올바르게 반영되었는지 검증한다.

## 워크플로우

1. **MS SQL MCP**로 `scripts/check_domaekkuk_coupang_mapping.sql` 실행
2. 결과에서 상품명·카테고리·가격·원산지·이미지 일치 여부 확인
3. `docs/도매꾹_쿠팡_정합성체크_결과.md` 매핑 규칙과 대조

## 매핑 규칙 (요약)

| 도매꾹 | 쿠팡 |
|--------|------|
| ProductName | sellerProductName, displayProductName, items[].itemName |
| Category | productGroup |
| Price | items[].salePrice, items[].originalPrice |
| Origin | notices[] 제조국/원산지 |
| ImageUrls | images[] |

## 참고 문서

- `docs/도매꾹_쿠팡_정합성체크_결과.md`
- `docs/도매꾹_필드_누락_체크_결과.md`
