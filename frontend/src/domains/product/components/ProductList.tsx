/**
 * 상품 목록 컴포넌트 - eqprocess 스타일 UI (무한 스크롤)
 */
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Select, Input, Button, Radio, Spin } from 'antd';
import type { SelectProps } from 'antd';
import {
  SearchOutlined,
  UpOutlined,
  DownOutlined,
  StarOutlined,
  FolderOutlined,
  EllipsisOutlined,
} from '@ant-design/icons';
import { productApi } from '../api/product';
import type { Product } from '../api/product';
import DataTable from '../../../shared/components/base/DataTable';
import type { Column } from '../../../shared/components/base/DataTable';
import {
  SearchTablePageLayout,
  StatusFilterSection,
  ListPageToolbar,
  CollapsibleSearchOptions,
} from '../../../shared/components/layout';
import './ProductList.css';

const PAGE_SIZE = 16;

/** 등록상태 표시값 (탭/컬럼 공통) */
type RegistrationStatusDisplay = '미등록' | '등록대기' | '등록완료' | '스팸처리';

function getRegistrationStatus(record: Product): RegistrationStatusDisplay {
  if (record.is_spam === true) return '스팸처리';
  const value = record.registration_status;
  const approvalStatusName = record.approval_status_name ?? null;
  if (value === 'registered' && approvalStatusName === '승인완료') return '등록완료';
  if (value === 'registered' || value === 'pending' || value === 'failed') return '등록대기';
  return '미등록';
}

/** 디바운스 유틸 */
function useDebouncedCallback<T extends (...args: any[]) => void>(
  fn: T,
  delay: number,
): T {
  const fnRef = useRef(fn);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRef = useRef(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  });

  fnRef.current = fn;

  const debounced = useCallback(
    ((...args: Parameters<T>) => {
      cancelRef.current();
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null;
        fnRef.current(...args);
      }, delay);
    }) as T,
    [delay],
  );

  useEffect(() => {
    return () => cancelRef.current();
  }, []);

  return debounced;
}

/** 검색 옵션 항목 */
interface SearchCategoryItem {
  label: string;
  value: string;
}

export default function ProductList() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [lastLoadedPage, setLastLoadedPage] = useState(0);
  const [pageToLoad, setPageToLoad] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [sortBy, setSortBy] = useState('CrawledAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const sentinelRef = useRef<HTMLDivElement>(null);
  const lastLoadedPageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingRef = useRef(false);
  lastLoadedPageRef.current = lastLoadedPage;
  hasMoreRef.current = hasMore;
  loadingRef.current = loading || loadingMore;
  // 등록상태 라디오: 전체 | 미등록 | 등록대기 | 등록완료 | 스팸처리
  const [statusTab, setStatusTab] = useState<'all' | RegistrationStatusDisplay>('all');
  // 옵션 확장 상태 관리 (제품 ID를 키로 사용)
  const [expandedOptions, setExpandedOptions] = useState<Set<number>>(new Set());
  // 중복 제거 활성화 여부
  const [mergeEnabled, setMergeEnabled] = useState(true);
  // 유사 상품 그룹 정보 (product id -> 그룹 번호)
  const [similarityGroups, setSimilarityGroups] = useState<Map<number, number>>(new Map());
  // 삭제 진행 중인 상품 ID (중복 클릭 방지)
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // 스팸 등록/해제 진행 중인 상품 ID
  const [spamTogglingId, setSpamTogglingId] = useState<number | null>(null);
  // 스팸/삭제 버튼 호버 시 해당 행 강조용
  const [actionHoverRowId, setActionHoverRowId] = useState<number | null>(null);
  // 검색 옵션 열림/닫힘
  const [isOptionOpen, setIsOptionOpen] = useState(false);
  // 검색 카테고리 (등록상태, 구분)
  const [searchCategory, setSearchCategory] = useState<SearchCategoryItem[]>([
    { label: 'registration_status', value: '' },
    { label: 'merge_enabled', value: 'Y' },
  ]);
  // 검색어 입력값 / 적용된 검색어
  const [searchValue, setSearchValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const searchQueryDebounced = useDebouncedCallback((value: string) => {
    setSearchQuery(value);
    setPageToLoad(1);
    setLastLoadedPage(0);
  }, 500);

  useEffect(() => {
    searchQueryDebounced(searchValue);
  }, [searchValue, searchQueryDebounced]);

  /**
   * 두 상품 간의 유사도를 계산하는 함수 (0~1 사이의 값)
   */
  const calculateSimilarity = (product1: Product, product2: Product): number => {
    let matchCount = 0;
    let totalCount = 0;

    totalCount++;
    if (product1.category && product2.category && product1.category === product2.category) {
      matchCount++;
    }

    totalCount++;
    if (product1.price && product2.price) {
      const price1 = typeof product1.price === 'string' ? parseFloat(product1.price) : product1.price;
      const price2 = typeof product2.price === 'string' ? parseFloat(product2.price) : product2.price;
      if (!isNaN(price1) && !isNaN(price2)) {
        const priceDiff = Math.abs(price1 - price2) / Math.max(price1, price2);
        if (priceDiff <= 0.1) matchCount++;
      }
    }

    totalCount++;
    if (product1.site_name && product2.site_name && product1.site_name === product2.site_name) {
      matchCount++;
    }

    totalCount++;
    if (product1.purchase_quantity && product2.purchase_quantity) {
      if (product1.purchase_quantity === product2.purchase_quantity) matchCount++;
    } else if (!product1.purchase_quantity && !product2.purchase_quantity) {
      matchCount++;
    }

    return matchCount / totalCount;
  };

  /**
   * 유사 상품 그룹을 분석하는 함수
   */
  const analyzeSimilarityGroups = (products: Product[]): Map<number, number> => {
    const groupMap = new Map<number, number>();
    let groupNumber = 1;
    const productGroups = new Map<string, Product[]>();
    products.forEach((product) => {
      const productName = product.product_name || '';
      if (!productGroups.has(productName)) productGroups.set(productName, []);
      productGroups.get(productName)!.push(product);
    });
    productGroups.forEach((group) => {
      if (group.length === 1) return;
      const used = new Set<number>();
      group.forEach((product, index) => {
        if (used.has(index)) return;
        const similarProductIndices = [index];
        used.add(index);
        for (let i = index + 1; i < group.length; i++) {
          if (used.has(i)) continue;
          if (calculateSimilarity(product, group[i]) >= 0.7) {
            similarProductIndices.push(i);
            used.add(i);
          }
        }
        if (similarProductIndices.length > 1) {
          similarProductIndices.forEach(idx => groupMap.set(group[idx].id, groupNumber));
          groupNumber++;
        }
      });
    });
    return groupMap;
  };

  /**
   * 유사 상품 병합
   */
  const mergeSimilarProducts = (products: Product[]): Product[] => {
    const productGroups = new Map<string, Product[]>();
    products.forEach((product) => {
      const productName = product.product_name || '';
      if (!productGroups.has(productName)) productGroups.set(productName, []);
      productGroups.get(productName)!.push(product);
    });
    const mergedProducts: Product[] = [];
    productGroups.forEach((group) => {
      if (group.length === 1) { mergedProducts.push(group[0]); return; }
      const merged: Product[] = [];
      const used = new Set<number>();
      group.forEach((product, index) => {
        if (used.has(index)) return;
        const similarProducts = [product];
        used.add(index);
        for (let i = index + 1; i < group.length; i++) {
          if (used.has(i)) continue;
          if (calculateSimilarity(product, group[i]) >= 0.7) {
            similarProducts.push(group[i]);
            used.add(i);
          }
        }
        if (similarProducts.length > 1) {
          const allOptions = similarProducts.flatMap(p => parseOptions(p.option_info));
          const optionMap = new Map<string, { text: string; stock: number; price?: number; additional_price?: number }>();
          allOptions.forEach(opt => {
            if (optionMap.has(opt.text)) {
              const existing = optionMap.get(opt.text)!;
              existing.stock += opt.stock;
            } else {
              optionMap.set(opt.text, { ...opt });
            }
          });
          const mergedOptionInfo = optionMap.size > 0
            ? JSON.stringify(Array.from(optionMap.values()).map(opt => ({
                text: opt.text, stock: opt.stock,
                ...(opt.price !== undefined && { price: opt.price }),
                ...(opt.additional_price !== undefined && { additional_price: opt.additional_price })
              })))
            : null;
          merged.push({ ...product, option_info: mergedOptionInfo });
        } else {
          merged.push(product);
        }
      });
      mergedProducts.push(...merged);
    });
    return mergedProducts;
  };

  /**
   * OptionInfo 파싱
   */
  const parseOptions = (optionInfo: string | null | undefined): Array<{ text: string; stock: number; price?: number; additional_price?: number }> => {
    if (!optionInfo) return [];
    try {
      const options = typeof optionInfo === 'string' ? JSON.parse(optionInfo) : optionInfo;
      if (!Array.isArray(options) || options.length === 0) return [];
      return options
        .map((option: any) => ({
          text: option.text || option.name || option.option_name || option.title || '',
          stock: option.stock !== undefined ? option.stock : option.stock_quantity,
          price: option.price !== undefined ? Number(option.price) : (option.Price !== undefined ? Number(option.Price) : undefined),
          additional_price: option.additional_price !== undefined ? Number(option.additional_price) : undefined,
        }))
        .filter((option: { text: string; stock: number | undefined }) => option.stock !== undefined && option.stock > 0);
    } catch (e) {
      console.warn('OptionInfo 파싱 실패:', optionInfo, e);
      return [];
    }
  };

  // 데이터 로드 (무한 스크롤: pageToLoad 1이면 교체, 2+면 추가)
  useEffect(() => {
    if (pageToLoad < 1) return;
    let cancelled = false;
    const isInitial = pageToLoad === 1;
    if (isInitial) setLoading(true);
    else setLoadingMore(true);
    setError(null);

    const load = async () => {
      try {
        const apiSortBy = !mergeEnabled ? 'ProductName' : sortBy;
        const apiSortOrder = !mergeEnabled ? 'asc' : (sortOrder || 'desc');

        const response = await productApi.getProducts({
          page: pageToLoad,
          page_size: PAGE_SIZE,
          search: searchQuery || undefined,
          sort_by: apiSortBy,
          sort_order: apiSortOrder,
        });

        if (cancelled) return;

        const items = response.data.items;
        const total = response.data.total_count;
        setTotalCount(total);

        if (mergeEnabled) {
          const merged = mergeSimilarProducts(items);
          if (isInitial) {
            setProducts(merged);
            setSimilarityGroups(new Map());
          } else {
            setProducts((prev) => [...prev, ...merged]);
          }
        } else {
          const groupMap = analyzeSimilarityGroups(items);
          if (isInitial) {
            setProducts(items);
            setSimilarityGroups(groupMap);
          } else {
            setProducts((prev) => [...prev, ...items]);
            setSimilarityGroups((prev) => {
              const next = new Map(prev);
              items.forEach((p) => {
                const g = groupMap.get(p.id);
                if (g != null) next.set(p.id, g);
              });
              return next;
            });
          }
        }

        setLastLoadedPage(pageToLoad);
        setHasMore(items.length === PAGE_SIZE && total > pageToLoad * PAGE_SIZE);
      } catch (err: any) {
        if (!cancelled) {
          console.error('[ProductList] 상품 로드 에러:', err);
          setError(err.message || '상품 목록을 불러오는데 실패했습니다.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
          setPageToLoad(0);
        }
      }
    };
    load();
    return () => { cancelled = true; };
  }, [pageToLoad, sortBy, sortOrder, mergeEnabled, searchQuery]);

  const loadProductsRef = useRef<() => void>(() => {});
  loadProductsRef.current = () => {
    setPageToLoad(1);
    setLastLoadedPage(0);
  };

  // 쿠팡 등록/재등록 성공 시 /products 상태 갱신
  useEffect(() => {
    const handler = () => loadProductsRef.current();
    window.addEventListener('products:invalidate', handler);
    return () => window.removeEventListener('products:invalidate', handler);
  }, []);

  // 무한 스크롤: 센티넬이 보이면 다음 페이지 로드
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || !hasMoreRef.current || loadingRef.current) return;
        const next = lastLoadedPageRef.current + 1;
        setPageToLoad((p) => (p >= 1 ? p : next));
      },
      { root: null, rootMargin: '200px', threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /** 상품 삭제 */
  const handleDelete = useCallback(async (productId: number, productName?: string) => {
    const name = (productName || '').slice(0, 50);
    if (!window.confirm(`다음 상품을 삭제할까요?\n${name}${(productName?.length ?? 0) > 50 ? '...' : ''}\n\n연결된 스토어 등록 이력도 함께 삭제됩니다.`)) {
      return;
    }
    setDeletingId(productId);
    try {
      await productApi.deleteProduct(productId);
      loadProductsRef.current();
      window.dispatchEvent(new CustomEvent('products:invalidate'));
    } catch (err) {
      const message = err instanceof Error ? err.message : '삭제에 실패했습니다.';
      window.alert(message);
    } finally {
      setDeletingId(null);
    }
  }, []);

  /** 스팸 등록/해제 */
  const handleSpamToggle = useCallback(async (record: Product) => {
    const productId = record.id;
    const isSpam = record.is_spam === true;
    setSpamTogglingId(productId);
    try {
      if (isSpam) {
        await productApi.removeSpam(productId);
        setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, is_spam: false } : p)));
      } else {
        await productApi.addSpam(productId);
        setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, is_spam: true } : p)));
      }
      window.dispatchEvent(new CustomEvent('products:invalidate'));
    } catch (err) {
      const message = err instanceof Error ? err.message : '스팸 처리에 실패했습니다.';
      window.alert(message);
    } finally {
      setSpamTogglingId(null);
    }
  }, []);

  const formatPrice = (price: number) => new Intl.NumberFormat('ko-KR').format(price) + '원';
  const formatStock = (stock: number) => new Intl.NumberFormat('ko-KR').format(stock);

  const formatDateOnly = (dateString: string) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    const today = new Date();
    const isToday =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    if (isToday) {
      return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    return date.toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' });
  };

  const toggleOptionExpand = (productId: number) => {
    setExpandedOptions((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(productId)) {
        newSet.delete(productId);
      } else {
        newSet.clear();
        newSet.add(productId);
      }
      return newSet;
    });
  };

  /**
   * 옵션(재고) 컬럼 렌더링 함수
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

    const calculateOptionPrice = (option: { price?: number; additional_price?: number }) => {
      let base = 0;
      if (basePrice !== undefined) {
        base = typeof basePrice === 'string' ? (parseFloat(basePrice) || 0) : basePrice;
      }
      const optionPrice = option.price ?? 0;
      const additionalPrice = option.additional_price ?? 0;
      const minQuantity = purchaseQuantity && purchaseQuantity > 0 ? purchaseQuantity : 1;
      return (base + optionPrice + additionalPrice) * minQuantity;
    };

    if (options.length > 0) {
      const prices = options.map(opt => calculateOptionPrice(opt)).filter(p => p > 0);
      const uniquePrices = Array.from(new Set(prices)).sort((a, b) => a - b);
      const minPrice = uniquePrices[0] ?? 0;
      const maxPrice = uniquePrices[uniquePrices.length - 1] ?? 0;

      return (
        <div className={isExpanded ? 'product-option-expanded' : ''} style={{ textAlign: 'left', overflow: 'hidden', boxSizing: 'border-box', minWidth: '350px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', minWidth: 0 }}>
            <span style={{ fontWeight: 400 }}>ㄴ 옵션 {options.length}개</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              {!isExpanded && uniquePrices.length > 0 && (
                <span style={{ fontWeight: 500, color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0 }}>
                  {uniquePrices.length === 1 ? formatPrice(minPrice) : `${formatPrice(minPrice)} ~ ${formatPrice(maxPrice)}`}
                </span>
              )}
              {isExpanded && productUrl && (
                <button onClick={(e) => { e.stopPropagation(); window.open(productUrl, '_blank'); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', display: 'inline-flex', alignItems: 'center', color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0 }}
                  title="상품 링크 보기">링크이동</button>
              )}
              <button onClick={(e) => { e.stopPropagation(); toggleOptionExpand(productId); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', display: 'inline-flex', alignItems: 'center', color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0, marginLeft: '10px' }}
                title={isExpanded ? '옵션 접기' : '옵션 펼치기'}>{isExpanded ? '▼' : '▶'}</button>
            </div>
          </div>
          {isExpanded && (
            <div style={{ overflow: 'hidden', boxSizing: 'border-box' }}>
              {options.map((option, index) => (
                <div key={index} style={{ marginBottom: index < options.length - 1 ? '6px' : 0, borderBottom: index < options.length - 1 ? '1px solid #e8e8e8' : 'none', overflow: 'hidden', boxSizing: 'border-box' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', maxWidth: '100%', overflow: 'hidden', minWidth: 0, boxSizing: 'border-box', justifyContent: 'space-between', lineHeight: '40px' }}>
                    <span style={{ fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: '1 1 0', minWidth: 0, maxWidth: '200px' }}>{option.text}</span>
                    <span style={{ fontWeight: 500, color: 'rgba(0,0,0,0.88)', flexShrink: 0, fontSize: '12px', width: '80px', textAlign: 'right' }}>
                      {(() => { const total = calculateOptionPrice(option); return total > 0 ? formatPrice(total) : '-'; })()}
                    </span>
                    <span style={{ fontWeight: 400, color: 'rgba(0,0,0,0.88)', flexShrink: 0, fontSize: '12px', width: '60px', textAlign: 'right' }}>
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

    // 옵션 없는 경우
    let base = 0;
    if (basePrice !== undefined) {
      base = typeof basePrice === 'string' ? (parseFloat(basePrice) || 0) : basePrice;
    }
    const minQuantity = purchaseQuantity && purchaseQuantity > 0 ? purchaseQuantity : 1;
    const totalPrice = base * minQuantity;

    return (
      <div className={isExpanded ? 'product-option-expanded' : ''} style={{ textAlign: 'left', minWidth: '350px', overflow: 'hidden', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', minWidth: 0 }}>
          <span style={{ fontWeight: 400 }}>ㄴ 옵션 0개</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            {!isExpanded && totalPrice > 0 && (
              <span style={{ fontWeight: 500, color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0 }}>{formatPrice(totalPrice)}</span>
            )}
            {isExpanded && productUrl && (
              <button onClick={(e) => { e.stopPropagation(); window.open(productUrl, '_blank'); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', display: 'inline-flex', alignItems: 'center', color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0 }}
                title="상품 링크 보기">링크이동</button>
            )}
            <button onClick={(e) => { e.stopPropagation(); toggleOptionExpand(productId); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', display: 'inline-flex', alignItems: 'center', color: 'rgba(0,0,0,0.88)', fontSize: '12px', flexShrink: 0, marginLeft: '10px' }}
              title={isExpanded ? '옵션 접기' : '옵션 펼치기'}>{isExpanded ? '▼' : '▶'}</button>
          </div>
        </div>
        {isExpanded && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box' }}>
            {stockQuantity !== undefined ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', maxWidth: '100%', overflow: 'hidden', minWidth: 0, boxSizing: 'border-box', justifyContent: 'space-between', lineHeight: '40px' }}>
                <span style={{ fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: '1 1 0', minWidth: 0, maxWidth: '200px' }}>기본 재고</span>
                <span style={{ fontWeight: 500, color: 'rgba(0,0,0,0.88)', flexShrink: 0, fontSize: '12px', width: '80px', textAlign: 'right' }}>{totalPrice > 0 ? formatPrice(totalPrice) : '-'}</span>
                <span style={{ fontWeight: 400, color: 'rgba(0,0,0,0.88)', flexShrink: 0, fontSize: '12px', width: '60px', textAlign: 'right' }}>({formatStock(stockQuantity)})</span>
              </div>
            ) : (
              <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: '12px', fontStyle: 'italic' }}>재고 정보 없음</div>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'id': 'Id', 'product_name': 'ProductName', 'category': 'Category',
      'crawled_at': 'CrawledAt', 'created_at': 'CreatedAt',
    };
    setSortBy(fieldMap[field] || field);
    setSortOrder(order);
    setPageToLoad(1);
    setLastLoadedPage(0);
  };

  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id', 'ProductName': 'product_name', 'Category': 'category',
      'CrawledAt': 'crawled_at', 'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  /** 등록상태 탭에 따라 필터링된 목록 (클라이언트 필터) */
  const filteredProducts = useMemo(() => {
    if (statusTab === 'all') return products;
    return products.filter((p) => getRegistrationStatus(p) === statusTab);
  }, [products, statusTab]);

  const onOptionSelect = (label: string, value: string) => {
    setSearchCategory((prev) => [
      ...prev.filter((c) => c.label !== label),
      { label, value },
    ]);
    if (label === 'merge_enabled') {
      setMergeEnabled(value === 'Y');
    }
    setPageToLoad(1);
    setLastLoadedPage(0);
  };

  const dropdownMenu = [
    { key: 'merge_enabled', label: '유사상품 병합' },
  ];

  const dropdownOptions: Record<string, SelectProps['options']> = {
    '유사상품 병합': [
      { label: '예 (70% 이상)', value: 'Y' },
      { label: '아니오', value: 'N' },
    ],
  };

  const STATUS_OPTIONS = [
    { label: '전체', value: 'all' as const },
    { label: '미등록', value: '미등록' as const },
    { label: '등록대기', value: '등록대기' as const },
    { label: '등록완료', value: '등록완료' as const },
    { label: '스팸처리', value: '스팸처리' as const },
  ];

  const columns: Column<Product>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 60,
      align: 'center',
      fixed: 'left',
      render: (_, __, index) => <span>{index + 1}</span>,
    },
    {
      key: 'site_name',
      title: '구분',
      dataIndex: 'site_name',
      width: 100,
      align: 'center',
      render: (value) => value || '-',
    },
    {
      key: 'category',
      title: '카테고리',
      dataIndex: 'category',
      width: 140,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'product_name',
      title: '상품명',
      dataIndex: 'product_name',
      width: 300,
      align: 'left',
      sortable: true,
      render: (value, record) => {
        const displayName = (value ?? '').replace(/_/g, ' ');
        const nameNode = record.product_url ? (
          <a href={record.product_url} target="_blank" rel="noopener noreferrer" title="원본 사이트에서 보기" className="product-list-product-name" style={{ color: 'rgba(0,0,0,0.88)' }}>{displayName}</a>
        ) : (<span className="product-list-product-name" style={{ cursor: 'pointer' }}>{displayName}</span>);
        const groupNumber = similarityGroups.get(record.id);
        if (groupNumber) {
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#8c8c8c', color: '#fff', fontSize: '12px', fontWeight: 'bold', flexShrink: 0 }} title={`유사 상품 그룹 ${groupNumber}`}>{groupNumber}</span>
              {nameNode}
            </div>
          );
        }
        return nameNode;
      },
    },
    {
      key: 'purchase_quantity',
      title: '최소수량',
      dataIndex: 'purchase_quantity',
      width: 80,
      align: 'center',
      render: (value) => value ? `${value}개` : '-',
    },
    {
      key: 'crawled_at',
      title: '수집일',
      dataIndex: 'crawled_at',
      width: 90,
      align: 'center',
      sortable: true,
      render: (value) => value ? formatDateOnly(value) : '-',
    },
    {
      key: 'created_at',
      title: '등록일',
      dataIndex: 'created_at',
      width: 90,
      align: 'center',
      sortable: true,
      render: (value) => value ? formatDateOnly(value) : '-',
    },
    {
      key: 'registration_status',
      title: '등록상태',
      dataIndex: 'registration_status',
      width: 80,
      align: 'center',
      render: (_: unknown, record: Product) => {
        const status = getRegistrationStatus(record);
        if (status === '스팸처리') return <span style={{ color: 'rgba(0,0,0,0.88)' }}>스팸처리</span>;
        if (status === '등록완료') return <span style={{ color: 'rgba(0,0,0,0.88)' }}>등록완료</span>;
        if (status === '등록대기') return <span style={{ color: 'rgba(0,0,0,0.88)' }}>등록대기</span>;
        return <span style={{ color: 'rgba(0,0,0,0.88)' }}>미등록</span>;
      },
    },
    {
      key: 'is_spam',
      title: '스팸',
      width: 90,
      align: 'center',
      render: (_: unknown, record: Product) => {
        const isSpam = record.is_spam === true;
        const isToggling = spamTogglingId === record.id;
        return (
          <button type="button" className="product-list-btn-spam" data-spam={isSpam ? 'true' : 'false'}
            onMouseEnter={() => setActionHoverRowId(record.id)}
            onMouseLeave={() => setActionHoverRowId(null)}
            onClick={(e) => { e.stopPropagation(); handleSpamToggle(record); }}
            disabled={isToggling}
            title={isSpam ? '스팸 해제 (자동등록 대상에 다시 포함)' : '스팸 등록 (마켓 상품 자동등록 대상에서 제외)'}
            style={{ padding: '5px 10px', fontSize: '12px', minHeight: '28px', boxSizing: 'border-box', color: isToggling ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.88)', background: 'none', border: `1px solid ${isToggling ? '#d9d9d9' : '#595959'}`, borderRadius: '4px', cursor: isToggling ? 'not-allowed' : 'pointer' }}>
            {isToggling ? '처리 중' : isSpam ? '스팸 해제' : '스팸 등록'}
          </button>
        );
      },
    },
    {
      key: 'actions',
      title: '삭제',
      width: 70,
      align: 'center',
      fixed: 'right',
      render: (_: unknown, record: Product) => {
        const isDeleting = deletingId === record.id;
        return (
          <button type="button" className="product-list-btn-delete"
            onMouseEnter={() => setActionHoverRowId(record.id)}
            onMouseLeave={() => setActionHoverRowId(null)}
            onClick={(e) => { e.stopPropagation(); handleDelete(record.id, record.product_name); }}
            disabled={isDeleting} title="상품 삭제"
            style={{ padding: '5px 10px', fontSize: '12px', minHeight: '28px', boxSizing: 'border-box', color: isDeleting ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.88)', background: 'none', border: '1px solid ' + (isDeleting ? '#d9d9d9' : '#595959'), borderRadius: '4px', cursor: isDeleting ? 'not-allowed' : 'pointer' }}>
            {isDeleting ? '삭제 중' : '삭제'}
          </button>
        );
      },
    },
  ];

  return (
    <SearchTablePageLayout
      className="product-list-page"
      error={error}
      headerRightContent={
        <div className="product-list-header-actions">
          <StarOutlined className="product-list-header-icon" />
          <FolderOutlined className="product-list-header-icon" />
          <EllipsisOutlined className="product-list-header-icon" />
        </div>
      }
      statusFilterSection={
        <StatusFilterSection
          label="등록상태"
          rightContent={
            <Button
              type="primary"
              ghost
              className="product-list-btn-search-option"
              onClick={() => setIsOptionOpen((o) => !o)}
            >
              검색 옵션 설정
              {isOptionOpen ? <UpOutlined /> : <DownOutlined />}
            </Button>
          }
        >
          <Radio.Group
            className="product-list-status-radio"
            value={statusTab}
            onChange={(e) => setStatusTab(e.target.value)}
            options={STATUS_OPTIONS}
          />
        </StatusFilterSection>
      }
      toolbar={<ListPageToolbar title="상품 목록" />}
      collapsibleOptions={
        <CollapsibleSearchOptions isOpen={isOptionOpen}>
          {dropdownMenu.map((item) => (
            <div key={item.key} className="option-row">
              <div className="option-group">
                <span className="search-field-label">{item.label}</span>
                <Select
                  value={searchCategory.find((c) => c.label === item.key)?.value ?? ''}
                  options={dropdownOptions[item.label]}
                  onChange={(value) => onOptionSelect(item.key, value as string)}
                  style={{ minWidth: 190 }}
                />
              </div>
            </div>
          ))}
          <div className="search-divider" />
          <div className="search-filter-group">
            <span className="search-filter-label">검색필터</span>
            <Input
              placeholder="상품명, 카테고리, 구분 검색"
              allowClear
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onPressEnter={() => {
                setSearchQuery(searchValue);
                setPageToLoad(1);
                setLastLoadedPage(0);
              }}
              style={{ width: 300 }}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            />
          </div>
        </CollapsibleSearchOptions>
      }
    >
      <div className="product-list-infinite-wrapper">
          <DataTable<Product>
            className="product-list-data-table"
            columns={columns}
            dataSource={filteredProducts}
            rowKey="id"
            loading={loading}
            sort={{
              field: getSortField(),
              order: sortOrder,
              onChange: handleSort,
            }}
            onRow={(record, index) => {
              const isExpanded = expandedOptions.has(record.id);
              const groupNumber = similarityGroups.get(record.id);
              let isGroupEnd = false;
              if (groupNumber !== undefined && index !== undefined) {
                const nextRecord = filteredProducts[index + 1];
                const nextGroupNumber = nextRecord ? similarityGroups.get(nextRecord.id) : undefined;
                isGroupEnd = groupNumber !== nextGroupNumber;
              }
              const classNames: string[] = [];
              if (isExpanded) classNames.push('expanded-row');
              if (isGroupEnd) classNames.push('group-end-row');
              if (actionHoverRowId === record.id) classNames.push('product-list-row-action-hover');
              return { className: classNames.join(' ') };
            }}
          />
          <div ref={sentinelRef} className="product-list-sentinel" aria-hidden="true" />
          {loadingMore && (
            <div className="product-list-load-more">
              <Spin size="small" /> <span>더 불러오는 중...</span>
            </div>
          )}
      </div>
    </SearchTablePageLayout>
  );
}
