/**
 * 상품 목록 컴포넌트 - react-infinite-scroll-component 사용
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import InfiniteScroll from 'react-infinite-scroll-component';
import { productApi } from '../api/product';
import type { Product } from '../api/product';
import DataTable from '../../../shared/components/base/DataTable';
import type { Column } from '../../../shared/components/base/DataTable';
import Skeleton from '../../../shared/components/base/Skeleton';
import { PageLayout, PageHeader, TableActionBar, TableWrapper, ScrollToTopButton } from '../../../shared/components/layout';
import './ProductList.css';

const PAGE_SIZE = 30;

export default function ProductList() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('CrawledAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  // 옵션 확장 상태 관리 (제품 ID를 키로 사용)
  const [expandedOptions, setExpandedOptions] = useState<Set<number>>(new Set());
  // 중복 제거 활성화 여부
  const [mergeEnabled, setMergeEnabled] = useState(true);
  // 유사 상품 그룹 정보 (product id -> 그룹 번호)
  const [similarityGroups, setSimilarityGroups] = useState<Map<number, number>>(new Map());
  // 스크롤 투 탑을 위한 ref
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  /**
   * 두 상품 간의 유사도를 계산하는 함수 (0~1 사이의 값)
   * 비교 항목: 카테고리, 가격, 사이트명, 최소수량
   */
  const calculateSimilarity = (product1: Product, product2: Product): number => {
    let matchCount = 0;
    let totalCount = 0;

    // 1. 카테고리 비교
    totalCount++;
    if (product1.category && product2.category && product1.category === product2.category) {
      matchCount++;
    }

    // 2. 가격 비교 (10% 오차 허용)
    totalCount++;
    if (product1.price && product2.price) {
      const price1 = typeof product1.price === 'string' ? parseFloat(product1.price) : product1.price;
      const price2 = typeof product2.price === 'string' ? parseFloat(product2.price) : product2.price;
      if (!isNaN(price1) && !isNaN(price2)) {
        const priceDiff = Math.abs(price1 - price2) / Math.max(price1, price2);
        if (priceDiff <= 0.1) { // 10% 이내 차이
          matchCount++;
        }
      }
    }

    // 3. 사이트명 비교
    totalCount++;
    if (product1.site_name && product2.site_name && product1.site_name === product2.site_name) {
      matchCount++;
    }

    // 4. 최소수량 비교
    totalCount++;
    if (product1.purchase_quantity && product2.purchase_quantity) {
      if (product1.purchase_quantity === product2.purchase_quantity) {
        matchCount++;
      }
    } else if (!product1.purchase_quantity && !product2.purchase_quantity) {
      matchCount++;
    }

    return matchCount / totalCount;
  };

  /**
   * 유사 상품 그룹을 분석하는 함수 (병합하지 않고 그룹 정보만 반환)
   * 반환값: Map<product_id, group_number>
   */
  const analyzeSimilarityGroups = (products: Product[]): Map<number, number> => {
    const groupMap = new Map<number, number>();
    let groupNumber = 1;
    
    // 1. 제품명으로 그룹화
    const productGroups = new Map<string, Product[]>();
    
    products.forEach((product) => {
      const productName = product.product_name || '';
      if (!productGroups.has(productName)) {
        productGroups.set(productName, []);
      }
      productGroups.get(productName)!.push(product);
    });
    
    // 2. 각 그룹 내에서 유사도 비교
    productGroups.forEach((group) => {
      if (group.length === 1) {
        // 단일 상품은 그룹 번호 없음
        return;
      }
      
      const used = new Set<number>();
      
      group.forEach((product, index) => {
        if (used.has(index)) return;
        
        // 현재 상품과 유사한 상품들 찾기
        const similarProductIndices = [index];
        used.add(index);
        
        for (let i = index + 1; i < group.length; i++) {
          if (used.has(i)) continue;
          
          const similarity = calculateSimilarity(product, group[i]);
          if (similarity >= 0.7) { // 70% 이상 유사
            similarProductIndices.push(i);
            used.add(i);
          }
        }
        
        // 유사한 상품들에게 같은 그룹 번호 할당
        if (similarProductIndices.length > 1) {
          similarProductIndices.forEach(idx => {
            groupMap.set(group[idx].id, groupNumber);
          });
          groupNumber++;
        }
      });
    });
    
    return groupMap;
  };

  /**
   * 제목이 같은 상품들을 유사도 기준으로 병합하는 함수
   * 유사도 70% 이상인 상품들만 병합
   */
  const mergeSimilarProducts = (products: Product[]): Product[] => {
    // 1. 제품명으로 그룹화
    const productGroups = new Map<string, Product[]>();
    
    products.forEach((product) => {
      const productName = product.product_name || '';
      if (!productGroups.has(productName)) {
        productGroups.set(productName, []);
      }
      productGroups.get(productName)!.push(product);
    });

    const mergedProducts: Product[] = [];

    // 2. 각 그룹 내에서 유사도 비교하여 병합
    productGroups.forEach((group) => {
      if (group.length === 1) {
        // 단일 상품은 그대로 추가
        mergedProducts.push(group[0]);
        return;
      }

      const merged: Product[] = [];
      const used = new Set<number>();

      group.forEach((product, index) => {
        if (used.has(index)) return;

        // 현재 상품과 유사한 상품들 찾기
        const similarProducts = [product];
        used.add(index);

        for (let i = index + 1; i < group.length; i++) {
          if (used.has(i)) continue;

          const similarity = calculateSimilarity(product, group[i]);
          if (similarity >= 0.7) { // 70% 이상 유사
            similarProducts.push(group[i]);
            used.add(i);
          }
        }

        // 유사한 상품들의 옵션 병합
        if (similarProducts.length > 1) {
          const allOptions = similarProducts.flatMap(p => parseOptions(p.option_info));
          const optionMap = new Map<string, { text: string; stock: number; price?: number; additional_price?: number }>();
          
          allOptions.forEach(opt => {
            if (optionMap.has(opt.text)) {
              // 같은 옵션명이면 재고를 합산
              const existing = optionMap.get(opt.text)!;
              existing.stock += opt.stock;
            } else {
              optionMap.set(opt.text, { ...opt });
            }
          });

          const mergedOptionInfo = optionMap.size > 0
            ? JSON.stringify(Array.from(optionMap.values()).map(opt => ({
                text: opt.text,
                stock: opt.stock,
                ...(opt.price !== undefined && { price: opt.price }),
                ...(opt.additional_price !== undefined && { additional_price: opt.additional_price })
              })))
            : null;

          merged.push({
            ...product,
            option_info: mergedOptionInfo,
          });
        } else {
          merged.push(product);
        }
      });

      mergedProducts.push(...merged);
    });

    return mergedProducts;
  };

  /**
   * OptionInfo를 파싱하여 옵션 리스트를 반환하는 함수
   * 재고가 0개인 옵션은 제외
   * AS_CrawledProducts 테이블의 OptionInfo 컬럼 데이터를 파싱
   * OptionInfo 형식: [{"value": "00", "text": "옵션명", "idx": "00", "stock": 99163, "price": 10000, "additional_price": 400}, ...]
   */
  const parseOptions = (optionInfo: string | null | undefined): Array<{ text: string; stock: number; price?: number; additional_price?: number }> => {
    if (!optionInfo) {
      return [];
    }

    try {
      const options = typeof optionInfo === 'string' 
        ? JSON.parse(optionInfo) 
        : optionInfo;
      
      if (!Array.isArray(options) || options.length === 0) {
        return [];
      }

      // 재고가 0개가 아닌 옵션만 필터링
      return options
        .map((option: any) => {
          const optionText = option.text || option.name || option.option_name || option.title || '';
          const optionStock = option.stock !== undefined ? option.stock : option.stock_quantity;
          const optionPrice = option.price !== undefined ? option.price : option.Price;
          const additionalPrice = option.additional_price !== undefined ? option.additional_price : undefined;
          return { 
            text: optionText, 
            stock: optionStock,
            price: optionPrice ? Number(optionPrice) : undefined,
            additional_price: additionalPrice ? Number(additionalPrice) : undefined
          };
        })
        .filter((option: { text: string; stock: number | undefined }) => {
          // 재고가 0개가 아니고, 재고 정보가 있는 옵션만 포함
          return option.stock !== undefined && option.stock > 0;
        });
    } catch (e) {
      console.warn('OptionInfo 파싱 실패:', optionInfo, e);
      return [];
    }
  };

  // 초기 로드 및 검색/정렬/중복제거 변경 시
  useEffect(() => {
    setPage(1);
    setProducts([]);
    setHasMore(true);
    loadProducts(1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, sortBy, sortOrder, mergeEnabled]);

  const loadProducts = async (pageNum: number, isInitial: boolean) => {
    try {
      if (isInitial) {
        setLoading(true);
      }
      setError(null);
      
      // 병합 해제 시 제품명으로 정렬하여 같은 제목끼리 먼저 표시
      const apiSortBy = !mergeEnabled ? 'ProductName' : sortBy;
      const apiSortOrder = !mergeEnabled ? 'asc' : (sortOrder || 'desc');
      
      const response = await productApi.getProducts({
        page: pageNum,
        page_size: PAGE_SIZE,
        search: search || undefined,
        sort_by: apiSortBy,
        sort_order: apiSortOrder,
      });
      
      setTotalCount(response.data.total_count);
      
      if (isInitial) {
        // 초기 로드 시 중복 제거가 활성화되어 있으면 병합 적용
        if (mergeEnabled) {
          const resultProducts = mergeSimilarProducts(response.data.items);
          setProducts(resultProducts);
          setSimilarityGroups(new Map()); // 병합 시 그룹 정보 초기화
        } else {
          // 병합하지 않을 때 유사도 그룹 분석 (DB에서 이미 ProductName으로 정렬됨)
          const groupMap = analyzeSimilarityGroups(response.data.items);
          setProducts(response.data.items);
          setSimilarityGroups(groupMap);
        }
        setHasMore(response.data.items.length === PAGE_SIZE && response.data.items.length < response.data.total_count);
      } else {
        setProducts((prev) => {
          // 기존 상품과 새로운 상품을 합쳐서 병합
          const allProducts = [...prev, ...response.data.items];
          if (mergeEnabled) {
            const resultProducts = mergeSimilarProducts(allProducts);
            setSimilarityGroups(new Map()); // 병합 시 그룹 정보 초기화
            setHasMore(response.data.items.length === PAGE_SIZE && allProducts.length < response.data.total_count);
            return resultProducts;
          } else {
            // 병합하지 않을 때 유사도 그룹 분석 (DB에서 이미 ProductName으로 정렬됨)
            const groupMap = analyzeSimilarityGroups(allProducts);
            setSimilarityGroups(groupMap);
            setHasMore(response.data.items.length === PAGE_SIZE && allProducts.length < response.data.total_count);
            return allProducts;
          }
        });
      }
    } catch (err: any) {
      console.error('[ProductList] 상품 로드 에러:', err);
      setError(err.message || '상품 목록을 불러오는데 실패했습니다.');
      setHasMore(false);
    } finally {
      if (isInitial) {
        setLoading(false);
      }
    }
  };

  // 무한 스크롤 - 다음 페이지 로드
  const fetchMoreData = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    loadProducts(nextPage, false);
  };

  const handleSearch = () => {
    // search 상태만 변경하면 useEffect가 자동으로 처리함
  };

  const scrollToTop = useCallback(() => {
    const scrollContainer = document.getElementById('scrollableDiv');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('ko-KR').format(price) + '원';
  };

  const formatStock = (stock: number) => {
    // 1000 이상도 모두 실제 숫자로 표시
    return new Intl.NumberFormat('ko-KR').format(stock);
  };

  const formatDateOnly = (dateString: string) => {
    if (!dateString) return '-';
    
    const date = new Date(dateString);
    const today = new Date();
    
    // 오늘 날짜인지 확인 (년, 월, 일만 비교)
    const isToday = 
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    
    if (isToday) {
      // 오늘인 경우 시간까지 표시 (HH:MM)
      return date.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } else {
      // 오늘이 아닌 경우 날짜만 표시
      return date.toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    }
  };

  /**
   * 옵션 확장/축소 토글 함수
   * 다른 옵션은 접고 선택한 옵션만 토글
   */
  const toggleOptionExpand = (productId: number) => {
    setExpandedOptions((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(productId)) {
        // 이미 열려있으면 닫기
        newSet.delete(productId);
      } else {
        // 다른 옵션 모두 닫고 선택한 옵션만 열기
        newSet.clear();
        newSet.add(productId);
      }
      return newSet;
    });
  };

  /**
   * 옵션(재고) 컬럼 렌더링 함수
   * AS_CrawledProducts 테이블의 OptionInfo 컬럼 정보를 표시
   * 기본적으로는 옵션 개수만 표시하고, 확장 시 상세 옵션을 보여줌
   * 재고가 0개인 옵션은 표시하지 않음
   */
  const renderOptionStock = (
    optionInfo: string | null | undefined, 
    stockQuantity: number | undefined,
    productId: number,
    basePrice?: number | string,
    purchaseQuantity?: number,
    productUrl?: string
  ) => {
    const options = parseOptions(optionInfo);
    const isExpanded = expandedOptions.has(productId);
    
    // 옵션이 있는 경우 (1개 이상)
    if (options.length > 0) {
      // 옵션 축소 시 금액 계산
      const calculateOptionPrice = (option: { price?: number; additional_price?: number }) => {
        let base = 0;
        if (basePrice !== undefined) {
          if (typeof basePrice === 'string') {
            const parsed = parseFloat(basePrice);
            base = isNaN(parsed) ? 0 : parsed;
          } else {
            base = basePrice;
          }
        }
        const optionPrice = option.price !== undefined ? option.price : 0;
        const additionalPrice = option.additional_price !== undefined ? option.additional_price : 0;
        const minQuantity = purchaseQuantity && purchaseQuantity > 0 ? purchaseQuantity : 1;
        return (base + optionPrice + additionalPrice) * minQuantity;
      };
      
      // 모든 옵션의 가격 계산
      const prices = options.map(opt => calculateOptionPrice(opt)).filter(price => price > 0);
      // 고유한 가격 값들 추출
      const uniquePrices = Array.from(new Set(prices)).sort((a, b) => a - b);
      const minPrice = uniquePrices.length > 0 ? uniquePrices[0] : 0;
      const maxPrice = uniquePrices.length > 0 ? uniquePrices[uniquePrices.length - 1] : 0;
      
      return (
        <div className={isExpanded ? 'product-option-expanded' : ''} style={{ 
          textAlign: 'left', 
          overflow: 'hidden',
          boxSizing: 'border-box',
          minWidth: '350px',
        }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between', 
            gap: '8px', 
            width: '100%',
            minWidth: 0,
          }}>
            <span style={{ fontWeight: 400 }}>
              ㄴ 옵션 {options.length}개
            </span>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '4px',
              flexShrink: 0,
            }}>
              {!isExpanded && uniquePrices.length > 0 && (
                <span style={{ 
                  fontWeight: 500,
                  color: '#ff4d4f',
                  fontSize: '12px',
                  flexShrink: 0,
                }}>
                  {uniquePrices.length === 1 
                    ? formatPrice(minPrice)
                    : `${formatPrice(minPrice)} ~ ${formatPrice(maxPrice)}`
                  }
                </span>
              )}
              {isExpanded && productUrl && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    window.open(productUrl, '_blank');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 4px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: '#1890ff',
                    fontSize: '12px',
                    flexShrink: 0,
                  }}
                  title="상품 링크 보기"
                >
                  링크이동
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleOptionExpand(productId);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '2px 4px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  color: '#1890ff',
                  fontSize: '12px',
                  flexShrink: 0,
                  marginLeft: '10px',
                }}
                title={isExpanded ? '옵션 접기' : '옵션 펼치기'}
              >
                {isExpanded ? '▼' : '▶'}
              </button>
            </div>
          </div>
          {isExpanded && (
            <div style={{ 
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}>
              {options.map((option, index) => (
                <div 
                  key={index} 
                  style={{ 
                    marginBottom: index < options.length - 1 ? '6px' : 0,
                    borderBottom: index < options.length - 1 ? '1px solid #e8e8e8' : 'none',
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '8px',
                    width: '100%',
                    maxWidth: '100%',
                    overflow: 'hidden',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    justifyContent: 'space-between',
                    lineHeight: '40px',
                  }}>
                    <span style={{ 
                      fontWeight: 400,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      flex: '1 1 0',
                      minWidth: 0,
                      maxWidth: '200px',
                    }}>
                      {option.text}
                    </span>
                    <span style={{ 
                      fontWeight: 500,
                      color: '#ff4d4f',
                      flexShrink: 0,
                      fontSize: '12px',
                      width: '80px',
                      textAlign: 'right',
                    }}>
                      {(() => {
                        // basePrice가 문자열인 경우 처리 ("옵션에 따른 금액변동" 등)
                        let base = 0;
                        if (basePrice !== undefined) {
                          if (typeof basePrice === 'string') {
                            // "옵션에 따른 금액변동" 같은 문자열이면 0으로 처리
                            const parsed = parseFloat(basePrice);
                            base = isNaN(parsed) ? 0 : parsed;
                          } else {
                            base = basePrice;
                          }
                        }
                        const optionPrice = option.price !== undefined ? option.price : 0;
                        const additionalPrice = option.additional_price !== undefined ? option.additional_price : 0;
                        const minQuantity = purchaseQuantity && purchaseQuantity > 0 ? purchaseQuantity : 1;
                        const totalPrice = (base + optionPrice + additionalPrice) * minQuantity;
                        return totalPrice > 0 ? formatPrice(totalPrice) : '-';
                      })()}
                    </span>
                    <span style={{ 
                      fontWeight: 400,
                      color: option.stock <= 100 ? '#ff4d4f' : '#666',
                      flexShrink: 0,
                      fontSize: '12px',
                      width: '60px',
                      textAlign: 'right',
                    }}>
                      ({formatStock(option.stock)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }
    
    // 옵션이 없는 경우 (OptionInfo가 null이거나 빈 경우, 또는 모든 옵션이 재고 0개인 경우)
    // basePrice 계산
    let base = 0;
    if (basePrice !== undefined) {
      if (typeof basePrice === 'string') {
        const parsed = parseFloat(basePrice);
        base = isNaN(parsed) ? 0 : parsed;
      } else {
        base = basePrice;
      }
    }
    const minQuantity = purchaseQuantity && purchaseQuantity > 0 ? purchaseQuantity : 1;
    const totalPrice = base * minQuantity;
    
    return (
      <div className={isExpanded ? 'product-option-expanded' : ''} style={{ 
        textAlign: 'left', 
        minWidth: '350px',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          gap: '8px', 
          width: '100%',
          minWidth: 0,
        }}>
          <span style={{ fontWeight: 400 }}>
            ㄴ 옵션 0개
          </span>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '4px',
            flexShrink: 0,
          }}>
            {!isExpanded && totalPrice > 0 && (
              <span style={{ 
                fontWeight: 500,
                color: '#ff4d4f',
                fontSize: '12px',
                flexShrink: 0,
              }}>
                {formatPrice(totalPrice)}
              </span>
            )}
            {isExpanded && productUrl && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(productUrl, '_blank');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '2px 4px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  color: '#1890ff',
                  fontSize: '12px',
                  flexShrink: 0,
                }}
                title="상품 링크 보기"
              >
                링크이동
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleOptionExpand(productId);
              }}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'inline-flex',
                alignItems: 'center',
                color: '#1890ff',
                fontSize: '12px',
                flexShrink: 0,
                marginLeft: '10px',
              }}
              title={isExpanded ? '옵션 접기' : '옵션 펼치기'}
            >
              {isExpanded ? '▼' : '▶'}
            </button>
          </div>
        </div>
        {isExpanded && (
          <div style={{ 
            width: '100%', 
            maxWidth: '100%', 
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}>
            {stockQuantity !== undefined ? (
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '8px',
                width: '100%',
                maxWidth: '100%',
                overflow: 'hidden',
                minWidth: 0,
                boxSizing: 'border-box',
                justifyContent: 'space-between',
                lineHeight: '40px',
              }}>
                <span style={{ 
                  fontWeight: 400,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: '1 1 0',
                  minWidth: 0,
                  maxWidth: '200px',
                }}>
                  기본 재고
                </span>
                <span style={{ 
                  fontWeight: 500,
                  color: '#ff4d4f',
                  flexShrink: 0,
                  fontSize: '12px',
                  width: '80px',
                  textAlign: 'right',
                }}>
                  {totalPrice > 0 ? formatPrice(totalPrice) : '-'}
                </span>
                <span style={{ 
                  fontWeight: 400,
                  color: stockQuantity <= 100 ? '#ff4d4f' : '#666',
                  flexShrink: 0,
                  fontSize: '12px',
                  width: '60px',
                  textAlign: 'right',
                }}>
                  ({formatStock(stockQuantity)})
                </span>
              </div>
            ) : (
              <div style={{ 
                color: '#999',
                fontSize: '12px',
                fontStyle: 'italic',
              }}>
                재고 정보 없음
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    // 컬럼 dataIndex와 API sort_by 필드 매핑
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'product_name': 'ProductName',
      'category': 'Category',
      'crawled_at': 'CrawledAt',
      'created_at': 'CreatedAt',
    };
    
    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };
  
  // API sort_by를 컬럼 dataIndex로 매핑
  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'ProductName': 'product_name',
      'Category': 'category',
      'CrawledAt': 'crawled_at',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const columns: Column<Product>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 80,
      align: 'center',
      fixed: 'left', // 첫 번째 컬럼 고정
      render: (_, __, index) => {
        const rowNumber = index + 1;
        return <span>{rowNumber}</span>;
      },
    },
    {
      key: 'site_name',
      title: '구분',
      dataIndex: 'site_name',
      width: 120,
      align: 'center',
      render: (value) => value || '-',
    },
    {
      key: 'category',
      title: '카테고리',
      dataIndex: 'category',
      width: 150,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'product_name',
      title: '상품명',
      dataIndex: 'product_name',
      width: 300,
      sortable: true,
      render: (value, record) => {
        const groupNumber = similarityGroups.get(record.id);
        if (groupNumber) {
          // 그룹 번호에 따라 색상 지정 (최대 10개 색상 순환)
          const colors = [
            '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
            '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52B788'
          ];
          const color = colors[(groupNumber - 1) % colors.length];
          
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span 
                style={{ 
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: color,
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  flexShrink: 0,
                }}
                title={`유사 상품 그룹 ${groupNumber}`}
              >
                {groupNumber}
              </span>
              <span>{value}</span>
            </div>
          );
        }
        return value;
      },
    },
    {
      key: 'purchase_quantity',
      title: '최소수량',
      dataIndex: 'purchase_quantity',
      width: 90,
      align: 'center',
      render: (value) => value ? `${value}개` : '-',
    },
    {
      key: 'stock_quantity',
      title: '상품 옵션',
      dataIndex: 'stock_quantity',
      width: 350,
      align: 'left',
      // AS_CrawledProducts 테이블의 OptionInfo 컬럼 정보를 표시 (재고 0개 제외)
      render: (value, record) => renderOptionStock(record.option_info, value, record.id, record.price, record.purchase_quantity, record.product_url),
    },
    {
      key: 'crawled_at',
      title: '데이터 수집일',
      dataIndex: 'crawled_at',
      width: 90,  // -50px (140 -> 90)
      align: 'center',
      sortable: true,
      render: (value) => value ? formatDateOnly(value) : '-',
    },
    {
      key: 'created_at',
      title: '등록일',
      dataIndex: 'created_at',
      width: 90,  // -50px (140 -> 90)
      align: 'center',
      sortable: true,
      render: (value) => value ? formatDateOnly(value) : '-',
    },
  ];


  return (
    <PageLayout error={error}>
      <PageHeader />
      
      <TableActionBar>
        {/* 중복 제거 체크박스 */}
        <div className="table-checkbox-wrapper">
          <label style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '8px',
            cursor: 'pointer',
            fontSize: '14px',
            color: 'rgba(0, 0, 0, 0.85)',
            userSelect: 'none',
          }}>
            <input
              type="checkbox"
              checked={mergeEnabled}
              onChange={(e) => setMergeEnabled(e.target.checked)}
              style={{
                width: '16px',
                height: '16px',
                cursor: 'pointer',
              }}
            />
            <span>유사 상품 병합 (유사도 70% 이상)</span>
          </label>
        </div>
        
        {/* 검색 */}
        <div className="table-search-wrapper">
          <input
            type="text"
            placeholder="검색어 입력"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="table-search-input"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                handleSearch();
              }}
              className="table-search-clear"
              aria-label="검색어 지우기"
            >
              ×
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSearch()}
            className="table-search-icon"
            aria-label="검색"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M6.41667 11.0833C8.994 11.0833 11.0833 8.994 11.0833 6.41667C11.0833 3.83934 8.994 1.75 6.41667 1.75C3.83934 1.75 1.75 3.83934 1.75 6.41667C1.75 8.994 3.83934 11.0833 6.41667 11.0833Z"
                stroke="currentColor"
                strokeWidth="1.16667"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12.25 12.25L9.71251 9.71252"
                stroke="currentColor"
                strokeWidth="1.16667"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </TableActionBar>

      {/* 테이블 영역 */}
      <TableWrapper ref={tableWrapperRef} id="scrollableDiv">
        <InfiniteScroll
          dataLength={products.length}
          next={fetchMoreData}
          hasMore={hasMore && !loading}
          scrollableTarget="scrollableDiv"
          loader={
            <div style={{ 
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center', 
              padding: '20px',
              gap: '8px'
            }}>
              <Skeleton width="100%" height="40px" />
            </div>
          }
          endMessage={
            products.length > 0 && (
              <div style={{ 
                textAlign: 'center', 
                padding: '20px',
                color: '#999',
                fontSize: '14px'
              }}>
                총 {products.length.toLocaleString('ko-KR')}개의 상품을 모두 불러왔습니다.
                {mergeEnabled && products.length < totalCount && (
                  <span style={{ color: '#666', fontSize: '12px', display: 'block', marginTop: '4px' }}>
                    (원본 {totalCount.toLocaleString('ko-KR')}개 중 유사도 70% 이상인 상품 병합)
                  </span>
                )}
              </div>
            )
          }
        >
          <DataTable<Product>
            columns={columns}
            dataSource={products}
            rowKey="id"
            loading={loading}
            denseRow={true}
            stickyHeader={true}
            sort={{
              field: getSortField(),
              order: sortOrder,
              onChange: handleSort,
            }}
            onRow={(record, index) => {
              const isExpanded = expandedOptions.has(record.id);
              const groupNumber = similarityGroups.get(record.id);
              
              // 다음 행과 그룹이 다른지 확인 (그룹의 마지막 행)
              let isGroupEnd = false;
              if (groupNumber !== undefined && index !== undefined) {
                const nextRecord = products[index + 1];
                const nextGroupNumber = nextRecord ? similarityGroups.get(nextRecord.id) : undefined;
                isGroupEnd = groupNumber !== nextGroupNumber;
              }
              
              const classNames = [];
              if (isExpanded) classNames.push('expanded-row');
              if (isGroupEnd) classNames.push('group-end-row');
              
              return {
                className: classNames.join(' '),
              };
            }}
          />
        </InfiniteScroll>
      </TableWrapper>
      
      {/* 최상단 이동 버튼 */}
      <ScrollToTopButton 
        onClick={scrollToTop} 
        scrollContainerId="scrollableDiv"
        showAfter={200}
      />
    </PageLayout>
  );
}
