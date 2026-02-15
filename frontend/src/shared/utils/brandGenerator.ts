type BrandGeneratorInput = {
  categoryName?: string | null;
  displayCategoryCode?: number | null;
  productGroup?: string | null;
  sellerProductName?: string | null;
};

/** base + suffix 조합 — 한글/영문 모두 명사 (25×25=625가지 이상) */
const BRAND_SUFFIXES = [
  '온', '플러스', '하우스', '랩', '베이스', '스토리', '존', '팩토리', '스튜디오', '클럽',
  '뮤', '코드', '그룹', '메이트', '버드', '비트', '플로우', '웨이', '포인트', '라인',
  '팩', '넷', '맥스', '에이스', '룩', '웨어', '컬렉션', '스타일', '트렌드',
];

/** 키워드 매칭 시 base+suffix 조합 — 한글 base는 명사만 (같은 키워드라도 호출마다 다른 브랜드 반환) */
const CATEGORY_BRAND_RULES: Array<{ keywords: string[]; baseParts: string[] }> = [
  {
    keywords: [
      '의류', '패션', '잡화', '신발', '가방',
      '코트', '트렌치', '점퍼', '자켓', '재킷', '패딩', '조끼', '바지', '스커트', '원피스', '니트', '블라우스', '셔츠', '티셔츠', '아우터', '상의', '하의',
      '여성', '남성', '남녀공용',
    ],
    baseParts: [
      '스타일', '트렌드', '패션', '모던룩', '클래식', '스타', '캐주얼룩', '포멀웨어', '컬렉션',
      '코트', '자켓', '점퍼', '원피스', '니트', '스커트', '바지', '패딩', '아우터',
      '루나', '솔', '비', '에이', '제이', '디', '엠', '케이', '티', '피',
    ],
  },
  {
    keywords: ['뷰티', '화장품', '스킨케어', '메이크업'],
    baseParts: [
      '글로우', '뷰티', '스킨', '메이크업', '코스메', '실크', '토닉', '세럼', '크림',
      '네이처', '오가닉', '퓨어', '실버', '골드', '로즈', '라벤더', '수분', '케어', '로션', '마스크',
    ],
  },
  {
    keywords: ['식품', '건강', '간식', '음료', '식료품'],
    baseParts: [
      '푸드', '헬시', '네이처', '그린', '프레시', '웰빙', '바이오', '오가닉', '프리미엄',
      '델리', '그랜드', '슈퍼푸드', '비타민', '프로틴', '그레인', '영양', '헬스', '자연', '순',
    ],
  },
  {
    keywords: ['주방', '조리', '식기'],
    baseParts: [
      '키친', '쿡', '주방', '쿠킹', '마스터', '프로', '레시피', '테이블', '스파이스',
      '디너', '브런치', '솔트', '키친웨어', '쿡웨어', '팬', '포트',
    ],
  },
  {
    keywords: ['생활', '세제', '청소', '수납'],
    baseParts: [
      '홈', '리빙', '클린', '케어', '홈케어', '리빙스', '에어', '워터', '선샤인',
      '클라우드', '스노우', '오션', '포레스트', '웰', '베스트', '탑', '세제', '청소제', '홈케어',
    ],
  },
  {
    keywords: ['가구', '침구', '인테리어'],
    baseParts: [
      '리빙', '홈', '인테리어', '룸', '스페이스', '디자인', '컴포트', '슬립', '레스트',
      '우드', '모던', '클래식', '뉴', '넥스트', '가구', '침구', '미니멀', '럭셔리',
    ],
  },
  {
    keywords: ['문구', '사무', '학용', '도서'],
    baseParts: [
      '오피스', '스터디', '문구', '페이퍼', '데스크', '스테이션', '노트', '펜', '북',
      '인크', '라인', '그리드', '스퀘어', '라운드', '오피스웨어', '데스크탑',
    ],
  },
  {
    keywords: ['전자', '가전', '모바일', '컴퓨터', '디지털'],
    baseParts: [
      '테크', '디지털', '스마트', '테크노', '넥스트', '퓨처', '클라우드', '넷', '웹', '앱',
      '젠', '넥스', '슈퍼', '하이', '메가', '기가', '나노', '가전', '전자',
    ],
  },
  {
    keywords: ['유아', '키즈', '어린이'],
    baseParts: [
      '키즈', '베이비', '쥬니어', '키즈팩토리', '키즈월드', '베이비룸', '키즈랜드',
      '스타', '문', '선', '별', '꼬마', '토들러', '인팬트', '육아용품', '베베',
    ],
  },
  {
    keywords: ['반려', '펫', '강아지', '고양이'],
    baseParts: [
      '펫', '퍼피', '캣', '애니멀', '펫케어', '도그', '펫스', '캣하우스',
      '펫팩토리', '퍼피랩', '캣베이스', '도그존', '펫스토리', '펫푸드', '펫용품',
    ],
  },
  {
    keywords: ['레저', '캠핑', '스포츠', '아웃도어'],
    baseParts: [
      '액티브', '아웃도어', '캠핑', '스포츠', '캠프', '피트', '런', '워크',
      '클라이밍', '하이킹', '트레킹', '사이클', '마라톤', '스노우', '서프', '다이브',
      '윈드', '선', '문', '스카이', '어스',
    ],
  },
];

/** fallback용 base+suffix 조합 — 명사만 (키워드 미매칭 시) */
const FALLBACK_BASE_PARTS = [
  '자체', '하우스', '오리지널', '베이직', '네이처', '베스트', '프리미엄', '디럭스',
  '스탠다드', '클래식', '넥스트', '퓨처', '모던', '에코', '그린', '클린', '트루',
  '올', '스타일', '트렌드', '퀄리티', '디자인', '컬렉션',
];

const cleanFirstWord = (value: string): string => {
  const word = value.split(/\s+/)[0] || '';
  return word.replace(/[^\w\u3131-\uD7A3]/g, '').slice(0, 10);
};

/** 호출마다 다른 랜덤 브랜드 반환 (동일 키워드라도 매번 다름) */
const pickRandom = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const DEBUG = true; // 디버깅 로그 on/off
const log = (...args: unknown[]) => DEBUG && console.log('[brandGenerator]', ...args);

export const generateBrandByCategory = (input: BrandGeneratorInput): string => {
  const categoryName = input.categoryName?.trim() || '';
  const productGroup = input.productGroup?.trim() || '';
  const sellerProductName = input.sellerProductName?.trim() || '';

  log('입력:', { categoryName, productGroup, sellerProductName: sellerProductName?.slice(0, 50), displayCategoryCode: input.displayCategoryCode });

  const combineBrand = (bases: string[]) =>
    pickRandom(bases) + pickRandom(BRAND_SUFFIXES);

  for (const rule of CATEGORY_BRAND_RULES) {
    if (rule.keywords.some((k) => categoryName.includes(k))) {
      const brand = combineBrand(rule.baseParts);
      log('매칭(카테고리명):', brand, '← 키워드:', rule.keywords.find((k) => categoryName.includes(k)));
      return brand;
    }
  }

  for (const rule of CATEGORY_BRAND_RULES) {
    if (rule.keywords.some((k) => productGroup.includes(k))) {
      const brand = combineBrand(rule.baseParts);
      log('매칭(상품군):', brand, '← 키워드:', rule.keywords.find((k) => productGroup.includes(k)));
      return brand;
    }
  }

  const firstWord = cleanFirstWord(sellerProductName);
  const adjSuffixes = /(한|운|적|린|적인|스러운|답다)$/;
  const isLikelyNoun = firstWord && !adjSuffixes.test(firstWord) && firstWord.length >= 2;
  const result = isLikelyNoun
    ? firstWord + pickRandom(BRAND_SUFFIXES)
    : combineBrand(FALLBACK_BASE_PARTS);
  log('fallback:', result);
  return result;
};

/** 브랜드 + 상품명 조합 시 구분자 (50% 공백 | 50% ", ", "_", " / " 중 하나) */
const pickBrandSeparator = (): string =>
  Math.random() < 0.5 ? ' ' : pickRandom([', ', '_', ' / ']);

/** 상품명에서 이전 브랜드 제거 (앞/뒤, 구분자: 공백, ", ", "_", " / ", "/" 등) — 제거 후 남는 구분자(/)도 정리 */
export const removeBrandFromName = (name: string, brand: string): string => {
  if (!brand || !name) return (name || '').trim();
  const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sep = `(?:\\s|,\\s?|_|\\s?/\\s?)`;
  let out = (name || '')
    .trim()
    .replace(new RegExp(`^${escaped}${sep}?`), '')
    .replace(new RegExp(`${sep}?${escaped}$`), '')
    .trim();
  out = out.replace(/^[\s_,/]+/, '').replace(/[\s_,/]+$/, '').trim();
  return out;
};

export type ApplyBrandToNamesResult = {
  sellerProductName: string;
  displayProductName: string;
  generalProductName: string;
};

/** 브랜드에 포함된 한글이 상품명에 중복되면 제거 (예: Core따뜻한 + "따뜻한, 가을..." → "따뜻한" 제거) */
const removeBrandOverlapFromName = (brandVal: string, baseName: string, sep: string): string => {
  if (!brandVal || !(baseName || '').trim()) return (baseName || '').trim();
  const koreanInBrand = new Set((brandVal.match(/[\uAC00-\uD7A3]+/g) || []));
  if (!koreanInBrand.size) return (baseName || '').trim();
  const tokens = (baseName || '').split(/[\s,_/]+/).map((t) => t.trim()).filter(Boolean);
  const filtered = tokens.filter((t) => !koreanInBrand.has(t));
  return filtered.length ? filtered.join(sep) : (baseName || '').trim();
};

/**
 * 브랜드를 등록상품명·노출상품명·제품명에 적용
 * - 맨앞 또는 맨뒤 (랜덤)
 * - 구분자: 50% 공백 | 50% ", ", "_", " / " 중 하나
 * - 브랜드에 포함된 한글(예: Core따뜻한의 "따뜻한")이 상품명에 있으면 중복 제거
 */
export const applyBrandToProductNames = (
  brand: string,
  sellerProductName: string,
  displayProductName: string,
  generalProductName: string
): ApplyBrandToNamesResult => {
  const sep = pickBrandSeparator();
  const atFront = Math.random() < 0.5;

  const combine = (name: string) => {
    const deduped = removeBrandOverlapFromName(brand, (name || '').trim(), sep);
    if (!deduped) return brand;
    return atFront ? `${brand}${sep}${deduped}` : `${deduped}${sep}${brand}`;
  };

  return {
    sellerProductName: combine(sellerProductName),
    displayProductName: combine(displayProductName),
    generalProductName: combine(generalProductName),
  };
};
