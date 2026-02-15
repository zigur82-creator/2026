/**
 * 상품명 유틸리티
 */

/** 용량/중량 패턴: 180g, 250g, 500ml 등 */
const CAPACITY_REGEX = /\d+\s*(?:g|G|ml|mL|ML|kg|KG|mg|MG|oz|Oz|OZ|L|cc|CC)\b/g;

/** 상품명에서 용량 정보 제거 (180g, 250g, 500ml 등) */
function removeCapacityPatterns(productName: string): string {
  if (!productName?.trim()) return productName;
  const cleaned = productName.replace(CAPACITY_REGEX, '').replace(/[\s,，、/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || productName;
}

/** option_info에서 옵션 텍스트 토큰 추출 (text, itemName, value, option_name 등) */
function extractOptionTokens(optionInfo: string | null | undefined): Set<string> {
  const tokens = new Set<string>();
  if (!optionInfo) return tokens;

  try {
    const options = typeof optionInfo === 'string' ? JSON.parse(optionInfo) : optionInfo;
    if (!Array.isArray(options) || options.length === 0) return tokens;

    for (const opt of options) {
      const text = (opt?.text ?? opt?.itemName ?? opt?.option_name ?? opt?.name ?? opt?.value ?? opt?.title ?? '')
        ?.toString()
        ?.trim();
      if (!text) continue;

      tokens.add(text);
      text.split(/[\s,，、xX×/]+/).forEach((t: string) => {
        const trimmed = t.trim();
        if (trimmed.length >= 1) tokens.add(trimmed);
      });
    }
  } catch {
    // 파싱 실패 시 빈 Set
  }
  return tokens;
}

/**
 * 상품명에서 옵션과 중복된 단어 제거
 * @param productName - 원본 상품명
 * @param optionInfo - option_info JSON 문자열 또는 배열
 * @returns 중복 제거된 상품명
 */
export function removeOptionDuplicateWords(
  productName: string,
  optionInfo: string | null | undefined
): string {
  if (!productName?.trim()) return productName;

  let result = productName;
  const optionTokens = extractOptionTokens(optionInfo);
  if (optionTokens.size > 0) {
    const segments = productName.split(/[\s,，、/]+/);
    const filtered: string[] = [];
    for (const seg of segments) {
      const trimmed = seg.trim();
      if (!trimmed) continue;
      if (optionTokens.has(trimmed)) continue;
      filtered.push(trimmed);
    }
    result = filtered.join(', ').trim() || productName;
  }
  return removeCapacityPatterns(result) || result;
}
