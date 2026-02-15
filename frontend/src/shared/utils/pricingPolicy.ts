/**
 * 판매가 정책
 *
 * - 배송비 3,000원은 판매자 부담, 가격에 포함. 화면에는 무료배송(0원) 표시.
 * - 배송비 수수료(3.3%) 적용 없음. 카테고리 수수료 15% + 결제 수수료 2.9%, VAT 10%.
 * - 실효 수수료율 r = (0.15 + 0.029) * 1.1 = 19.69%
 *
 * 공식:
 *   P = max(C * m, Pmin)   (이익)
 *   S = (C + A + P) / (1 - r)   (판매가)
 *   라운딩: 100원 올림
 */

export interface PricingPolicyConfig {
  /** 카테고리 수수료(최대) */
  r_cat: number;
  /** 결제 수수료 */
  r_pay: number;
  /** 수수료 VAT (1 + 10% = 1.1) */
  vatMultiplier: number;
  /** 마진율 (0.2 = 20%) */
  marginRate: number;
  /** 최소 이익 (원) */
  minProfit: number;
  /** 기타 부대비용 (원) */
  otherCosts: number;
  /** 배송비(판매자 부담, 가격 포함) (원) */
  shippingCost: number;
  /** 라운딩 단위 (원) */
  roundUnit: number;
}

export interface PricingResult {
  /** 원가 C */
  cost: number;
  /** 이익 P */
  profit: number;
  /** 총 부대비용 A */
  ancillaryCosts: number;
  /** 실효 수수료율 r */
  effectiveFeeRate: number;
  /** (1 - r) */
  netRate: number;
  /** 세전 판매가 (라운딩 전) */
  sellingPriceBeforeRound: number;
  /** 판매가 S (라운딩 적용) */
  sellingPrice: number;
}

const DEFAULT_CONFIG: PricingPolicyConfig = {
  r_cat: 0.15,
  r_pay: 0.029,
  vatMultiplier: 1.1,
  marginRate: 0.2,
  minProfit: 1000,
  otherCosts: 500,
  shippingCost: 3000,
  roundUnit: 100,
};

/**
 * 100원 올림
 */
function roundUp(value: number, unit: number): number {
  return Math.ceil(value / unit) * unit;
}

/**
 * 실효 수수료율 계산
 * r = (r_cat + r_pay) * vatMultiplier
 */
export function effectiveFeeRate(config: Partial<PricingPolicyConfig> = {}): number {
  const c = { ...DEFAULT_CONFIG, ...config };
  const base = c.r_cat + c.r_pay;
  return base * c.vatMultiplier;
}

/**
 * 원가 → 판매가 계산
 */
export function calculateSellingPrice(
  cost: number,
  config: Partial<PricingPolicyConfig> = {}
): PricingResult {
  const c = { ...DEFAULT_CONFIG, ...config };
  const r = (c.r_cat + c.r_pay) * c.vatMultiplier;
  const netRate = 1 - r;
  const A = c.otherCosts + c.shippingCost;
  const P = Math.max(cost * c.marginRate, c.minProfit);
  const numerator = cost + A + P;
  const raw = numerator / netRate;
  const sellingPrice = roundUp(raw, c.roundUnit);

  return {
    cost,
    profit: P,
    ancillaryCosts: A,
    effectiveFeeRate: r,
    netRate,
    sellingPriceBeforeRound: raw,
    sellingPrice,
  };
}

/**
 * config 기본값 (상수로 내보내기)
 */
export const defaultPricingConfig = DEFAULT_CONFIG;

/**
 * 할인 표시용 원가(할인 기준가): 판매가보다 20% 높게, 100원 올림.
 * 원가 > 판매가 로 보이게 해서 할인된 것처럼 표시.
 */
export function displayOriginalPrice(
  salePrice: number,
  roundUnit: number = DEFAULT_CONFIG.roundUnit
): number {
  return Math.ceil((salePrice * 1.2) / roundUnit) * roundUnit;
}
