/**
 * 스토어별 상품등록 관리 컴포넌트
 */
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'react';
import { storeProductRegistrationApi } from '../api/storeProductRegistration';
import type { RegisteredProduct } from '../api/storeProductRegistration';
import { marketplaceSettingApi } from '../api/marketplaceSetting';
import type { MarketplaceSetting } from '../api/marketplaceSetting';
import { productApi } from '../../product/api/product';
import type { Product } from '../../product/api/product';
import InfiniteScroll from 'react-infinite-scroll-component';
import { DataTable, TableSelect } from '../../../shared/components/base';
import type { Column, TableSelectOption } from '../../../shared/components/base';
import Skeleton from '../../../shared/components/base/Skeleton';
import { PageLayout, PageHeader, TableActionBar, TableWrapper, ScrollToTopButton } from '../../../shared/components/layout';
import { Typography, Tooltip, Modal, Button, message, Spin, Descriptions, Tag, Collapse, InputNumber, Select, Input, Form, Tabs, Card, Divider, DatePicker, Table, Radio } from 'antd';
import { QuestionCircleOutlined, EyeOutlined, ThunderboltOutlined, CheckCircleOutlined, CalculatorOutlined, PlusOutlined, LinkOutlined, DownOutlined, UpOutlined, ReloadOutlined, DeleteOutlined, ShoppingCartOutlined, SettingOutlined, CopyOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { calculateSellingPrice, displayOriginalPrice, defaultPricingConfig } from '../../../shared/utils/pricingPolicy';
import type { PricingPolicyConfig } from '../../../shared/utils/pricingPolicy';
import { generateBrandByCategory, applyBrandToProductNames, removeBrandFromName } from '../../../shared/utils/brandGenerator';
import { removeOptionDuplicateWords } from '../../../shared/utils/productNameUtils';
import { deliveryCompanies } from '../../../shared/utils/deliveryCompany';
import dayjs from 'dayjs';
import './StoreProductRegistration.css';

const { Text } = Typography;

const PAGE_SIZE = 30;

/** 고시정보 Input 컴포넌트 (값 강제 동기화) */
function NoticeInput({ 
  inputKey, 
  value, 
  detailName, 
  noticeCategoryName, 
  nIdx, 
  dIdx, 
  formData, 
  setFormData, 
  setEditedApiRequestMessage, 
  confirming, 
  placeholder 
}: { 
  inputKey: string; 
  value: string; 
  detailName: string; 
  noticeCategoryName: string; 
  nIdx: number; 
  dIdx: number; 
  formData: any; 
  setFormData: (data: any) => void; 
  setEditedApiRequestMessage: (msg: string) => void; 
  confirming: boolean; 
  placeholder: string; 
}) {
  const inputRef = useRef<any>(null);
  const displayValue = value ?? '';

  const syncInputValue = useCallback((val: string) => {
    if (!inputRef.current) return;
    let el: HTMLInputElement | null = null;
    if (inputRef.current.input && inputRef.current.input instanceof HTMLInputElement) {
      el = inputRef.current.input;
    } else if (inputRef.current instanceof HTMLInputElement) {
      el = inputRef.current;
    } else if (inputRef.current.querySelector) {
      el = inputRef.current.querySelector('input');
    }
    if (el && el.value !== val) {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        el.value = val;
      }
    }
  }, []);

  useLayoutEffect(() => {
    syncInputValue(displayValue);
  }, [displayValue, syncInputValue]);

  // Ant Design Input ref가 첫 페인트 후에 붙는 경우를 위해 한 프레임 뒤 동기화
  useEffect(() => {
    const t = requestAnimationFrame(() => {
      syncInputValue(displayValue);
    });
    return () => cancelAnimationFrame(t);
  }, [displayValue, syncInputValue]);

  return (
    <Input
      ref={inputRef}
      value={displayValue}
      onFocus={(e) => {
        const target = e.target as HTMLInputElement;
        if (displayValue && target.value !== displayValue) {
          syncInputValue(displayValue);
        }
      }}
      onChange={(e) => {
        const newData = JSON.parse(JSON.stringify(formData));
        if (!newData.notices) newData.notices = [];
        
        // 기존 항목 찾기
        const existingIndex = newData.notices.findIndex((n: any) => 
          n.noticeCategoryName === noticeCategoryName && 
          n.noticeCategoryDetailName === detailName
        );
        
        if (existingIndex >= 0) {
          newData.notices[existingIndex].content = e.target.value;
        } else {
          newData.notices.push({
            noticeCategoryName: noticeCategoryName,
            noticeCategoryDetailName: detailName,
            content: e.target.value
          });
        }
        // 고시정보 수정 시 모든 옵션(items)에 동기화
        if (newData.items && Array.isArray(newData.items)) {
          for (const it of newData.items) {
            it.notices = newData.notices;
          }
        }
        setFormData(newData);
        setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
      }}
      placeholder={placeholder}
      disabled={confirming}
      size="small"
      style={{ marginTop: 4 }}
    />
  );
}

/** 말줄임(...) 시 가운데 정렬, '-'일 경우 가운데 정렬, 아니면 좌측 정렬 */
function EllipsisCell({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  const display = text || '-';
  const isDash = !text || text === '-';
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setTruncated(el.scrollWidth > el.clientWidth);
  }, [text]);
  return (
    <Tooltip title={display}>
      <span
        ref={ref}
        style={{
          display: 'block',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          textAlign: isDash ? 'center' : (truncated ? 'center' : 'left'),
        }}
      >
        {display}
      </span>
    </Tooltip>
  );
}

const DIFF_COL_STYLE = { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: 24, alignItems: 'stretch' } as const;
/** 확인 모달 탭 내 A/B 영역 100% 높이용 */
const DIFF_COL_STYLE_FULL = { ...DIFF_COL_STYLE, height: '100%', minHeight: 0 } as const;
const DIFF_HEADER_A = { fontWeight: 600, marginBottom: 12, color: '#1890ff', fontSize: 14 } as const;
const DIFF_HEADER_B = { fontWeight: 600, marginBottom: 12, color: '#52c41a', fontSize: 14 } as const;
const DIFF_BORDER = { borderRight: '1px solid #e8e8e8', paddingRight: 24, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 } as const;
const DIFF_B_COL = { minWidth: 0, overflow: 'auto' } as const;

/** AS_Products 등 객체 내 JSON 문자열 필드를 파싱해 자식 객체/배열로 확장 (표시용) */
function expandJsonStringFields(obj: any, fields: string[] = ['option_info', 'delivery_info', 'product_info', 'image_urls']): any {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj };
  for (const key of fields) {
    const val = out[key];
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        out[key] = parsed;
      } catch {
        // 파싱 실패 시 원본 유지
      }
    }
  }
  return out;
}

export default function StoreProductRegistration() {
  const [registeredProducts, setRegisteredProducts] = useState<RegisteredProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [marketplaceSettingId, setMarketplaceSettingId] = useState<number | undefined>(undefined);
  const [marketplaceSettings, setMarketplaceSettings] = useState<MarketplaceSetting[]>([]);
  const [sortBy, setSortBy] = useState('CreatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [statusFilter, setStatusFilter] = useState<'registered' | 'pending' | 'failed' | undefined>(undefined);
  const [overallCounts, setOverallCounts] = useState<{ total: number; registered: number; pending: number; pending_registerable?: number; failed: number }>({ total: 0, registered: 0, pending: 0, failed: 0 });
  /** 등록가능 상품 수 (상품 목록 기준, 미등록·스팸 제외) */
  const [registrableCount, setRegistrableCount] = useState<number | null>(null);
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [productDetail, setProductDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [autoRegisterModalVisible, setAutoRegisterModalVisible] = useState(false);
  const [autoRegisterAvailableCount, setAutoRegisterAvailableCount] = useState<number | null>(null);
  const [noItemsAlertVisible, setNoItemsAlertVisible] = useState(false);
  const [selectedMarketplaceId, setSelectedMarketplaceId] = useState<number | undefined>(undefined);
  const [registerQuantity, setRegisterQuantity] = useState<number>(1);
  const [autoRegistering, setAutoRegistering] = useState(false);
  const [bulkRegistering, setBulkRegistering] = useState(false);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [confirmModalIsReregister, setConfirmModalIsReregister] = useState(false);
  const [confirmModalErrorRecord, setConfirmModalErrorRecord] = useState<RegisteredProduct | null>(null);
  const [pendingRegistrationId, setPendingRegistrationId] = useState<number | null>(null);
  const [apiRequestMessage, setApiRequestMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [editedApiRequestMessage, setEditedApiRequestMessage] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [reregistering, setReregistering] = useState(false);
  /** 등록 확인(1회/일괄) 요청 중인 상품 ID 집합 — 해당 행에 로딩 표시 */
  const [registeringIds, setRegisteringIds] = useState<Set<number>>(new Set());
  const [deletingId, setDeletingId] = useState<number | null>(null);
  /** 삭제 확인 모달: 열려 있을 때만 표시 (Modal.confirm 대신 사용, React 19 호환) */
  const [deleteConfirmRecord, setDeleteConfirmRecord] = useState<RegisteredProduct | null>(null);
  /** 실패 사유만 표시하는 모달 (api_request_message 없을 때) */
  const [failureOnlyModal, setFailureOnlyModal] = useState<{ productName: string; errorMessage: string; record?: RegisteredProduct } | null>(null);
  /** 도매꾹 구매 자동화 */
  const [purchasingId, setPurchasingId] = useState<number | null>(null);
  const [domeggookCredential, setDomeggookCredential] = useState<{ username: string; has_password: boolean } | null>(null);
  const [credentialModalVisible, setCredentialModalVisible] = useState(false);
  const [purchaseLogModalVisible, setPurchaseLogModalVisible] = useState(false);
  const [purchaseLogs, setPurchaseLogs] = useState<string[]>([]);
  const [purchaseLogSuccess, setPurchaseLogSuccess] = useState(false);
  const [credentialForm, setCredentialForm] = useState({ username: '', password: '' });
  const [logModalVisible, setLogModalVisible] = useState(false);
  const [logModalRecord, setLogModalRecord] = useState<RegisteredProduct | null>(null);
  const [logModalDetail, setLogModalDetail] = useState<(RegisteredProduct & { api_response_message?: string | null }) | null>(null);
  const [logModalLoading, setLogModalLoading] = useState(false);
  const [originalFormData, setOriginalFormData] = useState<any>(null);
  /** 왼쪽 A(원본)에 표시할 값 — AS_Products 테이블 정보만 (쿠팡 API 호출/가공 없음) */
  const [productOriginFromDb, setProductOriginFromDb] = useState<any>(null);
  const [showJsonMode, setShowJsonMode] = useState(false);
  const [categoryMeta, setCategoryMeta] = useState<any>(null);
  const [loadingCategoryMeta, setLoadingCategoryMeta] = useState(false);
  /** 필수항목 탭 내 고시정보 카테고리 선택 인덱스 (선택한 탭에 대해서만 입력) */
  const [selectedNoticeCategoryIndex, setSelectedNoticeCategoryIndex] = useState<number>(0);
  const [currentMarketplaceSettingId, setCurrentMarketplaceSettingId] = useState<number | null>(null);
  const [sourceProductId, setSourceProductId] = useState<string | null>(null);
  /** 판매가 정책 모달 (로직 수정 후 적용) */
  const [pricingPolicyModalVisible, setPricingPolicyModalVisible] = useState(false);
  const [pricingPolicyConfig, setPricingPolicyConfig] = useState<PricingPolicyConfig>({ ...defaultPricingConfig });
  const [pendingPolicyAction, setPendingPolicyAction] = useState<'item' | 'all' | null>(null);
  const [pendingPolicyItemIndex, setPendingPolicyItemIndex] = useState<number>(-1);
  /** 배송정보 탭 - 출고지(배송지) CRUD */
  const [outboundShippingCenters, setOutboundShippingCenters] = useState<any[]>([]);
  const [outboundLoading, setOutboundLoading] = useState(false);
  const [outboundModalVisible, setOutboundModalVisible] = useState(false);
  const [outboundModalMode, setOutboundModalMode] = useState<'add' | 'edit'>('add');
  const [outboundEditItem, setOutboundEditItem] = useState<any>(null);
  const [outboundForm, setOutboundForm] = useState<{
    place_name: string;
    place_addresses: Array<{ zipCode?: string; address: string; addressDetail?: string }>;
    phone_number1: string;
    phone_number2: string;
    country_type: 'DOMESTIC' | 'OVERSEAS';
    remote_area_deliverable: 'Y' | 'N';
  }>({
    place_name: '',
    place_addresses: [{ zipCode: '', address: '', addressDetail: '' }],
    phone_number1: '',
    phone_number2: '',
    country_type: 'DOMESTIC',
    remote_area_deliverable: 'N',
  });
  const [outboundManageExpanded, setOutboundManageExpanded] = useState(false);
  const [outboundSubmitting, setOutboundSubmitting] = useState(false);
  const [confirmTabKey, setConfirmTabKey] = useState<string>('basic');
  /** 기본 정보 탭 - 반품지 관리 (출고지 관리와 동일 패턴) */
  const [returnShippingCenters, setReturnShippingCenters] = useState<any[]>([]);
  const [returnLoading, setReturnLoading] = useState(false);
  const [returnManageExpanded, setReturnManageExpanded] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [returnModalMode, setReturnModalMode] = useState<'add' | 'edit'>('edit');
  const [returnEditItem, setReturnEditItem] = useState<any>(null);
  const [returnForm, setReturnForm] = useState<{
    shipping_place_name: string;
    place_addresses: Array<{ zipCode?: string; address: string; addressDetail?: string }>;
    phone_number1: string;
    phone_number2: string;
    usable: boolean;
    return_charge: number;
  }>({ shipping_place_name: '', place_addresses: [{ zipCode: '', address: '', addressDetail: '' }], phone_number1: '', phone_number2: '', usable: true, return_charge: 2500 });
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [postcodeLayerVisible, setPostcodeLayerVisible] = useState(false);
  const postcodeWrapRef = useRef<HTMLDivElement>(null);
  /** 판매/승인상태 (registered + Coupang 상품만, statusName, 승인반려 시 comment) */
  const [approvalStatusMap, setApprovalStatusMap] = useState<Record<number, { statusName: string | null; loading?: boolean; comment?: string | null }>>({});
  /** 승인반려 사유 모달: 표시할 comment + DB 상품정보 */
  const [approvalRejectModal, setApprovalRejectModal] = useState<{
    productName: string;
    comment: string | null;
    product: Pick<RegisteredProduct, 'id' | 'product_id' | 'product_name' | 'product_url' | 'price' | 'marketplace_name' | 'marketplace_product_id' | 'registered_at' | 'created_at'>;
  } | null>(null);

  const applyDaumPostcodeResult = useCallback((data: {
    zonecode: string;
    userSelectedType: 'R' | 'J';
    roadAddress: string;
    jibunAddress: string;
    bname?: string;
    buildingName?: string;
    apartment?: string;
  }) => {
    let addr = data.userSelectedType === 'R' ? data.roadAddress : data.jibunAddress;
    if (data.userSelectedType === 'R') {
      let extraAddr = '';
      if (data.bname && /(동|로|가)$/.test(data.bname)) extraAddr += data.bname;
      if (data.buildingName && data.apartment === 'Y') extraAddr += (extraAddr ? ', ' : '') + data.buildingName;
      if (extraAddr) addr += ' (' + extraAddr + ')';
    }
    setOutboundForm((f) => ({
      ...f,
      place_addresses: f.place_addresses.map((a, i) =>
        i === 0 ? { ...a, zipCode: data.zonecode || a.zipCode, address: addr || a.address } : a
      ),
    }));
  }, []);

  /** Daum 우편번호 서비스 — 레이어 모드(주소창 없음, 타이틀 없음) */
  const openDaumPostcode = useCallback(() => {
    setPostcodeLayerVisible(true);
  }, []);

  useEffect(() => {
    if (!postcodeLayerVisible) return;
    const w = window as Window & { daum?: { Postcode: new (opts: { oncomplete: (data: any) => void }) => { embed: (el: HTMLElement) => void } } };
    const run = () => {
      const el = postcodeWrapRef.current;
      if (!el) return;
      if (!w.daum?.Postcode) {
        message.error('우편번호 서비스를 불러올 수 없습니다.');
        setPostcodeLayerVisible(false);
        return;
      }
      new w.daum.Postcode({
        oncomplete(data: {
          zonecode: string;
          userSelectedType: 'R' | 'J';
          roadAddress: string;
          jibunAddress: string;
          bname?: string;
          buildingName?: string;
          apartment?: string;
        }) {
          applyDaumPostcodeResult(data);
          setPostcodeLayerVisible(false);
        },
      }).embed(el);
    };
    const scheduleRun = () => requestAnimationFrame(() => {
      if (postcodeWrapRef.current) run();
    });
    if (w.daum?.Postcode) {
      scheduleRun();
    } else {
      const script = document.createElement('script');
      script.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
      script.async = true;
      script.onload = scheduleRun;
      script.onerror = () => {
        message.error('우편번호 서비스 스크립트를 불러오지 못했습니다.');
        setPostcodeLayerVisible(false);
      };
      document.body.appendChild(script);
    }
  }, [postcodeLayerVisible, applyDaumPostcodeResult]);

  // 마켓플레이스 설정 목록 로드
  useEffect(() => {
    loadMarketplaceSettings();
  }, []);

  // 검색/필터/정렬 변경 시 1페이지로 리셋
  useEffect(() => {
    setPage(1);
    setHasMore(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, marketplaceSettingId, sortBy, sortOrder, statusFilter]);

  // 등록된 상품 목록 로드 (페이지·필터 변경 시)
  useEffect(() => {
    loadRegisteredProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, marketplaceSettingId, sortBy, sortOrder, statusFilter]);

  /** 도매꾹 로그인 계정 조회 */
  useEffect(() => {
    storeProductRegistrationApi.getDomeggookCredentials().then((res) => {
      if (res.success && res.data) {
        setDomeggookCredential({ username: res.data.username, has_password: res.data.has_password });
      }
    });
  }, []);

  // 등록가능 상품 수 조회 (페이지 진입 시 + products:invalidate 시)
  const fetchRegistrableCount = useCallback(async () => {
    try {
      const res = await productApi.getProducts({
        page: 1,
        page_size: 1,
        exclude_registered: true,
      });
      if (res?.data?.total_count != null) {
        setRegistrableCount(res.data.total_count);
      } else {
        setRegistrableCount(0);
      }
    } catch {
      setRegistrableCount(null);
    }
  }, []);

  useEffect(() => {
    fetchRegistrableCount();
    const handler = () => { fetchRegistrableCount(); };
    window.addEventListener('products:invalidate', handler);
    return () => window.removeEventListener('products:invalidate', handler);
  }, [fetchRegistrableCount]);

  // 자동등록 모달 열릴 때 등록가능한 수량 조회 (exclude_registered 기준)
  useEffect(() => {
    if (!autoRegisterModalVisible) {
      setAutoRegisterAvailableCount(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await productApi.getProducts({
          page: 1,
          page_size: 1,
          exclude_registered: true,
        });
        if (!cancelled && res?.data?.total_count != null) {
          setAutoRegisterAvailableCount(res.data.total_count);
        }
      } catch {
        if (!cancelled) setAutoRegisterAvailableCount(0);
      }
    })();
    return () => { cancelled = true; };
  }, [autoRegisterModalVisible]);

  // 등록가능 수량이 정해지면 등록할 수량을 그 이하로 보정
  useEffect(() => {
    if (autoRegisterAvailableCount == null || autoRegisterAvailableCount < 1) return;
    setRegisterQuantity((q) => (q > autoRegisterAvailableCount ? autoRegisterAvailableCount : q));
  }, [autoRegisterAvailableCount]);

  // 등록성공(registered) 쿠팡 상품의 판매/승인상태 1회만 조회 (승인완료 등 최종 상태 아닐 때만)
  const fetchApprovalStatus = useCallback(async (id: number) => {
    setApprovalStatusMap((m) => ({ ...m, [id]: { ...m[id], loading: true } }));
    try {
      const res = await storeProductRegistrationApi.getApprovalStatus(id);
      if (res.success && res.data) {
        const comment =
          res.data.comment ??
          (Array.isArray(res.data.histories) && res.data.histories[0]
            ? (res.data.histories[0] as { comment?: string }).comment ?? null
            : null);
        setApprovalStatusMap((m) => ({
          ...m,
          [id]: {
            statusName: res.data!.statusName ?? null,
            loading: false,
            comment: comment ?? undefined,
          },
        }));
      }
    } catch {
      setApprovalStatusMap((m) => ({ ...m, [id]: { statusName: null, loading: false } }));
    }
  }, []);

  const APPROVAL_STATUS_FINAL = ['승인완료', '승인반려', '상품삭제', '부분승인완료'];

  // 상품당 승인상태 API 1회만 호출하기 위해 이미 요청한 id 추적
  const fetchedApprovalIdsRef = useRef<Set<number>>(new Set());

  /** 쿠팡 등록 직후: 1분간 10초 간격으로 판매/승인 상태 폴링 (상태값 생길 때까지) */
  const startApprovalStatusPolling = useCallback((registeredProductId: number) => {
    fetchedApprovalIdsRef.current.add(registeredProductId);
    const maxAttempts = 6;
    const intervalMs = 10_000;
    const run = async () => {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const stillPolling = attempt < maxAttempts;
        try {
          const res = await storeProductRegistrationApi.getApprovalStatus(registeredProductId);
          if (res.success && res.data) {
            const statusName = res.data.statusName ?? null;
            const comment =
              res.data.comment ??
              (Array.isArray(res.data.histories) && res.data.histories[0]
                ? (res.data.histories[0] as { comment?: string }).comment ?? null
                : null);
            setApprovalStatusMap((m) => ({
              ...m,
              [registeredProductId]: {
                statusName,
                loading: stillPolling && !statusName,
                comment: comment ?? undefined,
              },
            }));
            if (statusName) return;
          }
        } catch {
          setApprovalStatusMap((m) => ({ ...m, [registeredProductId]: { statusName: null, loading: stillPolling } }));
        }
        if (stillPolling) await new Promise((r) => setTimeout(r, intervalMs));
      }
      setApprovalStatusMap((m) => ({ ...m, [registeredProductId]: { ...m[registeredProductId], loading: false } }));
    };
    run();
  }, []);

  const registeredProductIdList = useMemo(
    () => registeredProducts.map((p) => p.id).sort((a, b) => a - b).join(','),
    [registeredProducts]
  );
  useEffect(() => {
    fetchedApprovalIdsRef.current = new Set();
  }, [registeredProductIdList]);

  useEffect(() => {
    const targets = registeredProducts.filter(
      (p) =>
        p.status === 'registered' &&
        p.marketplace_type === 'Coupang' &&
        p.marketplace_product_id
    );
    if (targets.length === 0) return;

    const toFetch = targets.filter((p) => {
      if (fetchedApprovalIdsRef.current.has(p.id)) return false;
      const current = approvalStatusMap[p.id]?.statusName;
      return !current || !APPROVAL_STATUS_FINAL.includes(current);
    });
    if (toFetch.length === 0) return;

    toFetch.forEach((p) => {
      fetchedApprovalIdsRef.current.add(p.id);
      fetchApprovalStatus(p.id);
    });
  }, [registeredProducts, approvalStatusMap, fetchApprovalStatus]);

  // 기본정보 탭 디버깅: A(원본), B(입력창) — 모달 열려 있을 때만 로그 (레이아웃 영향 없음)
  useEffect(() => {
    if (!confirmModalVisible) return;
    console.log('[기본정보] A (원본 · AS_Products)', {
      hasOrigin: !!productOriginFromDb,
      origin: productOriginFromDb ? {
        id: productOriginFromDb.id,
        source_product_id: productOriginFromDb.source_product_id,
        product_name: productOriginFromDb.product_name,
        category: productOriginFromDb.category,
        category_code: productOriginFromDb.category_code,
        price: productOriginFromDb.price,
        product_url: productOriginFromDb.product_url,
        stock_quantity: productOriginFromDb.stock_quantity,
        origin: productOriginFromDb.origin,
        crawled_at: productOriginFromDb.crawled_at,
      } : null,
    });
    console.log('[기본정보] B (데이터 생성 · 입력창)', {
      sellerProductName: formData?.sellerProductName,
      displayProductName: formData?.displayProductName,
      brand: formData?.brand,
      generalProductName: formData?.generalProductName,
      productGroup: formData?.productGroup,
      displayCategoryCode: formData?.displayCategoryCode,
      saleStartedAt: formData?.saleStartedAt,
      saleEndedAt: formData?.saleEndedAt,
      vendorId: formData?.vendorId,
      vendorUserId: formData?.vendorUserId,
      requested: formData?.requested,
    });
  }, [confirmModalVisible, productOriginFromDb, formData]);

  // 카테고리 메타 변경 시 고시정보 선택 탭 인덱스 초기화
  useEffect(() => {
    if (categoryMeta?.noticeCategories?.length) {
      setSelectedNoticeCategoryIndex((prev) =>
        prev >= categoryMeta.noticeCategories.length ? 0 : prev
      );
    }
  }, [categoryMeta?.noticeCategories]);

  // 로그 모달 열렸을 때 상세(api_response_message) 조회
  useEffect(() => {
    if (!logModalVisible || !logModalRecord) {
      setLogModalDetail(null);
      return;
    }
    let cancelled = false;
    setLogModalLoading(true);
    setLogModalDetail(null);
    storeProductRegistrationApi.getRegisteredProduct(logModalRecord.id).then((res) => {
      if (!cancelled && res.success && res.data) {
        setLogModalDetail(res.data as RegisteredProduct & { api_response_message?: string | null });
      }
    }).catch(() => {
      if (!cancelled) setLogModalDetail(logModalRecord);
    }).finally(() => {
      if (!cancelled) setLogModalLoading(false);
    });
    return () => { cancelled = true; };
  }, [logModalVisible, logModalRecord?.id]);

  // 배송정보 탭 활성 시 출고지 목록 로드
  const loadOutboundShippingCenters = useCallback(async () => {
    if (!currentMarketplaceSettingId) return;
    setOutboundLoading(true);
    try {
      const res = await storeProductRegistrationApi.getOutboundShippingCenters(currentMarketplaceSettingId);
      const raw = res?.data;
      const list = Array.isArray(raw) ? raw : (raw?.content ? raw.content : raw?.data ? (Array.isArray(raw.data) ? raw.data : []) : []);
      setOutboundShippingCenters(Array.isArray(list) ? list : []);
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      const msg = typeof detail === 'string' ? detail : (e?.message || '출고지 목록 조회 실패');
      message.error(msg);
      setOutboundShippingCenters([]);
    } finally {
      setOutboundLoading(false);
    }
  }, [currentMarketplaceSettingId]);

  useEffect(() => {
    if (confirmTabKey === 'delivery' && currentMarketplaceSettingId) {
      loadOutboundShippingCenters();
    }
  }, [confirmTabKey, currentMarketplaceSettingId, loadOutboundShippingCenters]);

  // 사용자 선택 이력 없으면 출고지 목록 0번째 자동 선택 (하드코딩 74010 등 목록에 없는 값은 선택이력 없는 것으로 간주)
  useEffect(() => {
    if (!formData || outboundShippingCenters.length === 0 || outboundLoading) return;
    const current = formData.outboundShippingPlaceCode;
    const isEmpty = current == null || current === '' || current === '__none__';
    const currentNum = current != null && current !== '' ? Number(current) : null;
    const isInList = currentNum != null && outboundShippingCenters.some((c: any) => {
      const code = c.outboundShippingPlaceCode ?? c.outbound_shipping_place_code ?? c.code;
      return code != null && Number(code) === currentNum;
    });
    if (!isEmpty && isInList) return;
    const first = outboundShippingCenters[0];
    const code = first?.outboundShippingPlaceCode ?? first?.outbound_shipping_place_code ?? first?.code;
    if (code != null && code !== '') {
      updateFormField(['outboundShippingPlaceCode'], typeof code === 'number' ? code : Number(code));
    }
  }, [formData, outboundShippingCenters, outboundLoading]);

  const loadReturnShippingCenters = useCallback(async () => {
    if (!currentMarketplaceSettingId) return;
    setReturnLoading(true);
    try {
      const res = await storeProductRegistrationApi.getReturnShippingCenters(currentMarketplaceSettingId);
      const raw = res?.data;
      const list = Array.isArray(raw) ? raw : (raw?.content ? raw.content : raw?.data?.content ?? (raw?.data && Array.isArray(raw.data) ? raw.data : []));
      setReturnShippingCenters(Array.isArray(list) ? list : []);
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      const msg = typeof detail === 'string' ? detail : (e?.message || '반품지 목록 조회 실패');
      message.error(msg);
      setReturnShippingCenters([]);
    } finally {
      setReturnLoading(false);
    }
  }, [currentMarketplaceSettingId]);

  useEffect(() => {
    if (confirmTabKey === 'return' && currentMarketplaceSettingId) {
      loadReturnShippingCenters();
    }
  }, [confirmTabKey, currentMarketplaceSettingId, loadReturnShippingCenters]);

  // 사용자 선택 이력 없으면 반품지 목록 0번째 자동 선택 (목록에 없는 값은 선택이력 없는 것으로 간주)
  useEffect(() => {
    if (!formData || returnShippingCenters.length === 0 || returnLoading) return;
    const current = formData.returnCenterCode;
    const isEmpty = current == null || current === '' || current === '__none__';
    const isInList = !isEmpty && returnShippingCenters.some((c: any) => {
      const code = String(c.returnCenterCode ?? c.return_center_code ?? c.code ?? '');
      return code && code === String(current);
    });
    if (!isEmpty && isInList) return;
    const first = returnShippingCenters[0];
    const code = first ? String(first.returnCenterCode ?? first.return_center_code ?? first.code ?? '') : '';
    if (!code) return;
    const addrs = first?.placeAddresses ?? first?.place_addresses ?? [];
    const firstAddr = addrs[0];
    setFormData((prev: any) => ({
      ...prev,
      returnCenterCode: code,
      returnChargeName: prev?.returnChargeName || (first?.shippingPlaceName ?? first?.shipping_place_name ?? first?.name ?? ''),
      companyContactNumber: prev?.companyContactNumber || (firstAddr?.companyContactNumber ?? firstAddr?.company_contact_number ?? ''),
      returnZipCode: prev?.returnZipCode || (firstAddr?.returnZipCode ?? firstAddr?.zipCode ?? ''),
      returnAddress: prev?.returnAddress || (firstAddr?.returnAddress ?? firstAddr?.address ?? ''),
      returnAddressDetail: prev?.returnAddressDetail || (firstAddr?.returnAddressDetail ?? firstAddr?.addressDetail ?? ''),
    }));
    setEditedApiRequestMessage((prev) => {
      try {
        const obj = prev ? JSON.parse(prev) : {};
        obj.returnCenterCode = code;
        obj.returnChargeName = obj.returnChargeName || (first?.shippingPlaceName ?? first?.shipping_place_name ?? first?.name ?? '');
        obj.companyContactNumber = obj.companyContactNumber || (firstAddr?.companyContactNumber ?? firstAddr?.company_contact_number ?? '');
        obj.returnZipCode = obj.returnZipCode || (firstAddr?.returnZipCode ?? firstAddr?.zipCode ?? '');
        obj.returnAddress = obj.returnAddress || (firstAddr?.returnAddress ?? firstAddr?.address ?? '');
        obj.returnAddressDetail = obj.returnAddressDetail || (firstAddr?.returnAddressDetail ?? firstAddr?.addressDetail ?? '');
        return JSON.stringify(obj, null, 2);
      } catch { return prev; }
    });
  }, [formData, returnShippingCenters, returnLoading]);

  // formData.notices의 해시를 계산하여 key에 사용
  const noticesHash = useMemo(() => {
    if (!formData?.notices || !Array.isArray(formData.notices)) {
      return '0';
    }
    const hash = formData.notices.length + (formData.notices[0]?.content?.length || 0);
    return String(hash);
  }, [formData?.notices]);

  /** formData vs categoryMeta 기준 데이터 정합성 체크 - 선택한 고시정보 카테고리만 검사 */
  const formDataConsistency = useMemo(() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const summary: { notices: { required: number; filled: number }; basic: string[] } = {
      notices: { required: 0, filled: 0 },
      basic: [],
    };

    if (!formData) {
      return { valid: false, errors: ['formData가 없습니다.'], warnings, summary };
    }

    // 기본 필수
    if (!formData.sellerProductName?.trim()) errors.push('등록상품명(sellerProductName)이 비어 있습니다.');
    if (formData.displayCategoryCode === undefined || formData.displayCategoryCode === null || Number(formData.displayCategoryCode) === 0) {
      errors.push('카테고리 코드(displayCategoryCode)가 없거나 0입니다.');
    }
    if (!formData.items?.length) errors.push('옵션/가격(items)이 비어 있습니다.');
    summary.basic = errors.filter((e) => e.includes('sellerProductName') || e.includes('displayCategoryCode') || e.includes('items'));

    if (categoryMeta) {
      // 선택한 고시정보 카테고리의 필수 항목만 검사 (고시정보 선택에 따라 항목 갯수가 다름)
      const noticeCats = categoryMeta.noticeCategories ?? [];
      const nc = noticeCats[selectedNoticeCategoryIndex];
      if (nc) {
        const details = nc.noticeCategoryDetailNames?.filter((d: any) => d.required === 'MANDATORY' || d.required === true) ?? [];
        for (const d of details) {
          summary.notices.required++;
          const found = formData.notices?.find(
            (n: any) => n.noticeCategoryName === nc.noticeCategoryName && n.noticeCategoryDetailName === d.noticeCategoryDetailName
          );
          if (found && (found.content ?? '').toString().trim()) summary.notices.filled++;
          else errors.push(`고시 [${nc.noticeCategoryName}] ${d.noticeCategoryDetailName} 값이 비어 있습니다.`);
        }
      }

    } else {
      if (formData.displayCategoryCode && formData.displayCategoryCode !== 0) {
        warnings.push('카테고리 메타가 없어 고시 정합성은 검사하지 않습니다.');
      }
    }

    const result = {
      valid: errors.length === 0,
      errors,
      warnings,
      summary,
    };

    // [필수정보누락] 디버깅 로그
    if (!result.valid) {
      console.debug('[필수정보누락] ========== 정합성 검사 실패 ==========');
      console.debug('[필수정보누락] errors:', result.errors);
      console.debug('[필수정보누락] warnings:', result.warnings);
      console.debug('[필수정보누락] summary:', JSON.stringify(result.summary));
      console.debug('[필수정보누락] formData.notices 개수:', formData?.notices?.length ?? 0);
      console.debug('[필수정보누락] formData.notices:', formData?.notices?.map((n: any) => ({
        cat: n.noticeCategoryName,
        detail: n.noticeCategoryDetailName,
        contentLen: (n.content ?? '').toString().length,
        contentPreview: (n.content ?? '').toString().slice(0, 30),
      })));
      console.debug('[필수정보누락] categoryMeta.noticeCategories 개수:', categoryMeta?.noticeCategories?.length ?? 0);
      if (categoryMeta?.noticeCategories) {
        for (const nc of categoryMeta.noticeCategories) {
          const mandatory = (nc.noticeCategoryDetailNames ?? []).filter((d: any) => d.required === 'MANDATORY' || d.required === true);
          console.debug(`[필수정보누락]   [${nc.noticeCategoryName}] 필수항목:`, mandatory.map((d: any) => d.noticeCategoryDetailName));
        }
      }
      console.debug('[필수정보누락] sellerProductName:', formData?.sellerProductName ? '있음' : '비어있음');
      console.debug('[필수정보누락] displayCategoryCode:', formData?.displayCategoryCode);
      console.debug('[필수정보누락] items 개수:', formData?.items?.length ?? 0);
    }

    return result;
  }, [formData, categoryMeta, selectedNoticeCategoryIndex]);

  const loadMarketplaceSettings = async () => {
    try {
      const response = await marketplaceSettingApi.getSettings();
      setMarketplaceSettings(response.data);
    } catch (err: any) {
      console.error('[StoreProductRegistration] 마켓플레이스 설정 목록 로드 실패:', err);
    }
  };

  const loadRegisteredProducts = async (overrides?: { page?: number; statusFilter?: 'registered' | 'pending' | 'failed' | undefined }) => {
    const effectivePage = overrides?.page ?? page;
    const effectiveStatusFilter = overrides?.statusFilter !== undefined ? overrides.statusFilter : statusFilter;
    const isInitialPage = effectivePage === 1;

    try {
      if (isInitialPage) {
        setLoading(true);
      }
      setError(null);

      const params: any = {
        page: effectivePage,
        page_size: PAGE_SIZE,
        sort_by: sortBy,
        sort_order: sortOrder || 'desc',
      };

      if (search) {
        params.search = search;
      }

      if (marketplaceSettingId) {
        params.marketplace_setting_id = marketplaceSettingId;
      }

      if (effectiveStatusFilter) {
        params.status = effectiveStatusFilter;
      }

      const response = await storeProductRegistrationApi.getRegisteredProducts(params);
      const items = response.data.items;

      if (isInitialPage) {
        setRegisteredProducts(items);
      } else {
        setRegisteredProducts((prev) => [...prev, ...items]);
      }
      setTotalPages(response.data.total_pages);
      setTotalCount(response.data.total_count);
      setHasMore(items.length === PAGE_SIZE && effectivePage * PAGE_SIZE < response.data.total_count);
      if (response.data.overall_counts) {
        setOverallCounts(response.data.overall_counts);
      }
    } catch (err: any) {
      console.error('[StoreProductRegistration] ========== 등록된 상품 목록 조회 실패 ==========');
      console.error('[StoreProductRegistration] 에러 상세:', {
        message: err.message,
        response: err.response?.data,
        status: err.response?.status,
      });
      setError(err.message || '등록된 상품 목록을 불러오는데 실패했습니다.');
      setHasMore(false);
    } finally {
      if (isInitialPage) {
        setLoading(false);
      }
    }
  };

  const handleSearch = () => {
    setPage(1);
    setHasMore(true);
  };

  /** 무한 스크롤: 다음 페이지 로드 */
  const fetchMoreData = () => {
    if (!hasMore || loading) return;
    setPage((prev) => prev + 1);
  };

  const scrollToTop = useCallback(() => {
    if (tableWrapperRef.current) {
      tableWrapperRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('ko-KR').format(price) + '원';
  };

  const formatStatus = (status: string | null | undefined) => {
    if (!status) return '-';
    const statusMap: Record<string, { text: string; color: string }> = {
      pending: { text: '대기중', color: '#faad14' },
      registered: { text: '등록완료', color: '#52c41a' },
      failed: { text: '실패', color: '#ff4d4f' },
      updating: { text: '업데이트중', color: '#1890ff' },
    };
    const statusInfo = statusMap[status] || { text: status, color: '#666' };
    return (
      <span style={{ color: statusInfo.color, fontWeight: 500 }}>
        {statusInfo.text}
      </span>
    );
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'product_name': 'ProductName',
      'marketplace_name': 'MarketplaceName',
      'status': 'Status',
      'registered_at': 'RegisteredAt',
      'created_at': 'CreatedAt',
    };

    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };

  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'ProductName': 'product_name',
      'MarketplaceName': 'marketplace_name',
      'Status': 'status',
      'RegisteredAt': 'registered_at',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const parseApiRequestMessage = (jsonStr: string) => {
    try {
      return JSON.parse(jsonStr);
    } catch {
      return null;
    }
  };

  /** 옵션/가격에 판매가 정책 일괄 적용. 기준가 = AS_Products.price + 옵션별 additional_price. 할인표시 원가=판매가+20% */
  const applyPricingPolicyToFormData = (data: any, productOrigin?: any): any => {
    if (!data?.items?.length) return data;
    const base = productOrigin?.price;
    const basePrice = base != null && base !== '' ? Number(base) || 0 : 0;
    const raw = productOrigin?.option_info;
    const opts = typeof raw === 'string' ? (() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } })() : (Array.isArray(raw) ? raw : []);
    const next = JSON.parse(JSON.stringify(data));
    for (let i = 0; i < next.items.length; i++) {
      const cost = basePrice > 0
        ? basePrice + (opts[i]?.additional_price != null ? Number(opts[i].additional_price) || 0 : 0)
        : Number(next.items[i].originalPrice) || 0;
      if (cost > 0) {
        const res = calculateSellingPrice(cost);
        next.items[i].salePrice = res.sellingPrice;
        next.items[i].originalPrice = displayOriginalPrice(res.sellingPrice);
      }
    }
    return next;
  };

  const handleConfirmRegistration = async (record: RegisteredProduct) => {
    const isHold = record.status === 'pending' && isHoldReason(record.error_message);
    const showErrorLog = record.status === 'failed' || isHold;
    setConfirmModalIsReregister(showErrorLog);
    setConfirmModalErrorRecord(showErrorLog ? record : null);

    // 카테고리 메타 정보 조회
    const loadCategoryMeta = async (categoryCode: number, marketplaceSettingId: number, productName?: string): Promise<{ newCategoryCode: number | null, metaData: any }> => {
      // 카테고리 코드가 0이거나 유효하지 않은 경우에도 상품명이 있으면 API 호출 (백엔드에서 카테고리 추천 API 호출)
      setLoadingCategoryMeta(true);
      try {
        const response = await storeProductRegistrationApi.getCategoryMeta(categoryCode, marketplaceSettingId, productName);
        if (response.success && response.data) {
          const metaData = response.data;
          setCategoryMeta(metaData);
          const newCategoryCodeRaw = (response as any).displayCategoryCode || response.data?.displayCategoryCode;
          const newCategoryCode = newCategoryCodeRaw ? Number(newCategoryCodeRaw) : null;
          if (newCategoryCode && newCategoryCode !== categoryCode) {
            return { newCategoryCode, metaData };
          }
          return { newCategoryCode: categoryCode, metaData };
        } else {
          setCategoryMeta(null);
          return { newCategoryCode: null, metaData: null };
        }
      } catch (error: any) {
        console.error('[카테고리메타] 조회 실패:', error);
        setCategoryMeta(null);
        return { newCategoryCode: null, metaData: null };
      } finally {
        setLoadingCategoryMeta(false);
      }
    };
    
    const openModal = async (apiRequestMessage: string, marketplaceSettingId: number, srcProductId?: string | null, productOrigin?: any, isReregister?: boolean) => {
      setSourceProductId(srcProductId ?? null);
      setProductOriginFromDb(productOrigin ?? null);

      const parsed = parseApiRequestMessage(apiRequestMessage);
      const initial = parsed ? JSON.parse(JSON.stringify(parsed)) : null;

      // 카테고리 메타 정보 조회 (먼저 수행하여 새로운 카테고리 코드 확인)
      const categoryCode = parsed?.displayCategoryCode;
      const productName = parsed?.sellerProductName;
      let finalCategoryCode = categoryCode;
      
      let categoryMetaData: any = null;
      if (marketplaceSettingId) {
        const categoryMetaResult = await loadCategoryMeta(categoryCode || 0, marketplaceSettingId, productName);
        const newCategoryCode = categoryMetaResult.newCategoryCode;
        categoryMetaData = categoryMetaResult.metaData;
        if (newCategoryCode && newCategoryCode !== categoryCode) {
          finalCategoryCode = newCategoryCode;
          if (parsed) parsed.displayCategoryCode = newCategoryCode;
          if (initial) initial.displayCategoryCode = newCategoryCode;
          const reCategoryMetaResult = await loadCategoryMeta(newCategoryCode, marketplaceSettingId, productName);
          categoryMetaData = reCategoryMetaResult.metaData;
        }
        // 모달에서 고시/속성 UI가 올바른 카테고리 메타를 쓰도록 state 반영
        setCategoryMeta(categoryMetaData);
      } else {
        setCategoryMeta(null);
      }
      
      const withPolicy = initial ? applyPricingPolicyToFormData(initial, productOrigin) : null;
      let finalFormDataForState = withPolicy ?? parsed;

      if (!finalFormDataForState?.notices || (Array.isArray(finalFormDataForState.notices) && finalFormDataForState.notices.length === 0)) {
        const metaDataToUse = categoryMetaData || categoryMeta;
        if (metaDataToUse && metaDataToUse.noticeCategories && metaDataToUse.noticeCategories.length > 0) {
          const productName = finalFormDataForState?.sellerProductName || parsed?.sellerProductName || productOrigin?.product_name || '';
          const brand = finalFormDataForState?.brand || parsed?.brand || productOrigin?.product_info?.제조사 || '자체브랜드';
          const origin = productOrigin?.origin || '대한민국';

          // productOrigin에서 product_info, product_notice 파싱 (도매꾹 크롤링 데이터)
          const productInfo = typeof productOrigin?.product_info === 'string'
            ? (() => { try { return JSON.parse(productOrigin.product_info); } catch { return {}; } })()
            : (productOrigin?.product_info ?? {});
          const productNotice = typeof productOrigin?.product_notice === 'string'
            ? (() => { try { return JSON.parse(productOrigin.product_notice); } catch { return {}; } })()
            : (productOrigin?.product_notice ?? {});

          const getCertContentFromProduct = (): string | null => {
            const certKey = '법에 의한 인증·허가 등을 받았음을 확인할 수 있는 경우 그에 대한 사항';
            const fromNotice = productNotice[certKey] || productNotice['인증'] || productNotice['허가'];
            if (fromNotice && typeof fromNotice === 'string' && fromNotice.trim() && fromNotice !== '상세정보 별도표기') return fromNotice.trim();
            const details = productInfo?.safety_cert_details;
            if (Array.isArray(details) && details.length > 0) {
              const parts = details.map((d: any) => {
                const certNum = d?.certNum || d?.인증번호 || '';
                const certType = d?.인증구분 || d?.제품분류코드 || '';
                return certType && certNum ? `${certType}: ${certNum}` : certNum;
              }).filter(Boolean);
              if (parts.length) return parts.join(' / ');
            }
            const certStr = productInfo?.인증정보;
            if (certStr && typeof certStr === 'string') {
              const s = certStr.replace(/자세히보기/g, '').replace(/>/g, '').trim();
              if (s && s !== '상세정보 별도표기') return s.slice(0, 500);
            }
            return null;
          };

          const getNoticeContent = (detailName: string): string => {
            if (detailName.includes('품명') || detailName.includes('모델명')) {
              const fromNotice = productNotice['품명 및 모델명'] || productNotice['품명'] || productNotice['모델명'];
              if (fromNotice && fromNotice !== '상세정보 별도표기') return fromNotice;
              return productName || productInfo?.모델명 || '상세페이지 참조';
            }
            if (detailName.includes('제조국') || detailName.includes('원산지')) {
              const fromNotice = productNotice['제조국 또는 원산지'] || productNotice['제조국'] || productNotice['원산지'];
              if (fromNotice && fromNotice !== '상세정보 별도표기') return fromNotice;
              return origin;
            }
            if (detailName.includes('제조자') || detailName.includes('수입자')) {
              const fromNotice = productNotice['제조자 및 수입자'] || productNotice['제조자'] || productNotice['수입자'] || productNotice['제조사'];
              if (fromNotice && fromNotice !== '상세정보 별도표기') return fromNotice;
              return brand;
            }
            if (detailName.includes('전화번호') || detailName.includes('연락처') || detailName.includes('상담')) return productNotice['A/S 책임자와 전화번호 또는 소비자상담 관련 전화번호'] || productNotice['A/S 책임자와 전화번호'] || '쿠팡고객센터 1577-7011';
            if (detailName.includes('색상')) return '상세페이지 참조';
            if (detailName.includes('크기') || detailName.includes('사이즈')) return '상세페이지 참조';
            if (detailName.includes('재질') || detailName.includes('소재')) return '상세페이지 참조';
            if (detailName.includes('구성품')) return '상세페이지 참조';
            if (detailName.includes('인증') || detailName.includes('허가') || detailName.includes('KC')) return getCertContentFromProduct() || '해당없음';
            return '상세페이지 참조';
          };

          const notices: any[] = [];
          for (const noticeCat of metaDataToUse.noticeCategories) {
            const noticeCategoryName = noticeCat.noticeCategoryName;
            const detailNames = noticeCat.noticeCategoryDetailNames || [];
            for (const detail of detailNames) {
              if (detail.required === 'MANDATORY') {
                const detailName = detail.noticeCategoryDetailName || '';
                notices.push({
                  noticeCategoryName: noticeCategoryName,
                  noticeCategoryDetailName: detailName,
                  content: getNoticeContent(detailName)
                });
              }
            }
          }

          if (notices.length > 0) {
            finalFormDataForState = JSON.parse(JSON.stringify(finalFormDataForState));
            finalFormDataForState.notices = notices;
          }
        }
        // item-level notices가 있으면 form-level으로 보정 (필수항목 탭 표시용)
        if ((!finalFormDataForState?.notices || finalFormDataForState.notices.length === 0) && finalFormDataForState?.items?.[0]?.notices?.length) {
          finalFormDataForState = finalFormDataForState || {};
          finalFormDataForState.notices = finalFormDataForState.items[0].notices;
        }
      }

      // productOrigin으로 기존 notices 보강 (백엔드가 이미 notices를 넣었어도 빈값/해당없음/상세정보 별도표기인 항목은 product_info·product_notice로 채움)
      if (productOrigin && finalFormDataForState?.notices?.length) {
        const productInfo = typeof productOrigin.product_info === 'string'
          ? (() => { try { return JSON.parse(productOrigin.product_info); } catch { return {}; } })()
          : (productOrigin.product_info ?? {});
        const productNotice = typeof productOrigin.product_notice === 'string'
          ? (() => { try { return JSON.parse(productOrigin.product_notice); } catch { return {}; } })()
          : (productOrigin.product_notice ?? {});
        const productName = finalFormDataForState?.sellerProductName || parsed?.sellerProductName || productOrigin?.product_name || '';
        const brand = finalFormDataForState?.brand || parsed?.brand || productInfo?.제조사 || '자체브랜드';
        const origin = productOrigin?.origin || '대한민국';
        const placeholderValues = ['', '해당없음', '상세정보 별도표기'];

        const getBetterContent = (detailName: string, currentContent: string): string | null => {
          const cur = (currentContent || '').trim();
          const isEmpty = !cur || placeholderValues.includes(cur);
          const looksLikeOrigin = /수입산|원산지|_아시아_|_유럽_/i.test(cur);

          if (detailName.includes('품명') || detailName.includes('모델명')) {
            if (!isEmpty && !looksLikeOrigin) return null;
            const v = productNotice['품명 및 모델명'] || productNotice['품명'] || productNotice['모델명'];
            if (v && v !== '상세정보 별도표기') return v;
            return productName || productInfo?.모델명 || null;
          }
          if (detailName.includes('제조국') || detailName.includes('원산지')) {
            if (!isEmpty) return null;
            const v = productNotice['제조국 또는 원산지'] || productNotice['제조국'] || productNotice['원산지'];
            if (v && v !== '상세정보 별도표기') return v;
            return origin;
          }
          if (detailName.includes('제조자') || detailName.includes('수입자')) {
            if (!isEmpty) return null;
            const v = productNotice['제조자 및 수입자'] || productNotice['제조자'] || productNotice['수입자'] || productNotice['제조사'];
            if (v && v !== '상세정보 별도표기') return v;
            return brand;
          }
          if (detailName.includes('전화번호') || detailName.includes('연락처') || detailName.includes('상담')) {
            if (!isEmpty) return null;
            const v = productNotice['A/S 책임자와 전화번호 또는 소비자상담 관련 전화번호'] || productNotice['A/S 책임자와 전화번호'] || productNotice['소비자상담 관련 전화번호'];
            if (v && v !== '상세정보 별도표기') return v;
            return '쿠팡고객센터 1577-7011';
          }
          if ((detailName.includes('인증') || detailName.includes('허가') || detailName.includes('KC'))) {
            if (!isEmpty) return null;
            const certKey = '법에 의한 인증·허가 등을 받았음을 확인할 수 있는 경우 그에 대한 사항';
            const fromNotice = productNotice[certKey] || productNotice['인증'] || productNotice['허가'];
            if (fromNotice && fromNotice !== '상세정보 별도표기') return fromNotice;
            const details = productInfo?.safety_cert_details;
            if (Array.isArray(details) && details.length > 0) {
              const parts = details.map((d: any) => {
                const certNum = d?.certNum || d?.인증번호 || '';
                const certType = d?.인증구분 || d?.제품분류코드 || '';
                return certType && certNum ? `${certType}: ${certNum}` : certNum;
              }).filter(Boolean);
              if (parts.length) return parts.join(' / ');
            }
            const certStr = productInfo?.인증정보;
            if (certStr && typeof certStr === 'string') {
              const s = certStr.replace(/자세히보기/g, '').replace(/>/g, '').trim();
              if (s && s !== '상세정보 별도표기') return s.slice(0, 500);
            }
            return null;
          }
          return null;
        };

        const enriched = JSON.parse(JSON.stringify(finalFormDataForState.notices));
        let changed = false;
        for (let i = 0; i < enriched.length; i++) {
          const n = enriched[i];
          const dn = n?.noticeCategoryDetailName || '';
          const better = getBetterContent(dn, n?.content || '');
          if (better) {
            enriched[i] = { ...n, content: better };
            changed = true;
          }
        }
        if (changed) {
          finalFormDataForState = { ...finalFormDataForState, notices: enriched };
        }
      }

      // formData.attributes 초기화 및 상품정보/카테고리 메타로 필수 속성 값 채우기
      const metaForForm = categoryMetaData || categoryMeta;
      if (finalFormDataForState) {
        const existingAttrs = Array.isArray(finalFormDataForState.attributes) ? [...finalFormDataForState.attributes] : [];
        const productNameForAttr = finalFormDataForState?.sellerProductName || parsed?.sellerProductName || '';

        if (metaForForm?.attributes?.length) {
          const requiredAttrs = metaForForm.attributes.filter((a: any) => a.required === 'MANDATORY' || a.required === true);
          for (const attr of requiredAttrs) {
            const name = attr.attributeTypeName;
            const existing = existingAttrs.find((a: any) => a.attributeTypeName === name);
            if (existing?.attributeValueName) continue;
            let value = '';
            if (attr.attributeValueList?.length > 0) {
              value = attr.attributeValueList[0].attributeValueName ?? '';
            } else {
              if (name && (name.includes('색상') || name.includes('색상계열'))) value = '상세페이지 참조';
              else if (name && (name.includes('사이즈') || name.includes('치수') || name.includes('크기'))) value = '상세페이지 참조';
              else if (name && (name.includes('소재') || name.includes('재질'))) value = '상세페이지 참조';
              else value = productNameForAttr ? '상세페이지 참조' : '';
            }
            if (value) existingAttrs.push({ attributeTypeName: name, attributeValueName: value });
          }
          finalFormDataForState = { ...finalFormDataForState, attributes: existingAttrs };
        } else if (!finalFormDataForState.attributes || !Array.isArray(finalFormDataForState.attributes)) {
          finalFormDataForState = { ...finalFormDataForState, attributes: [] };
        }

        // 인증정보(requiredDocuments) 초기화 - UI에 표시되는 모든 required 인증 항목 채우기
        // 주의: vendorDocumentPath에 '해당없음' 등 placeholder 사용 시 쿠팡 구비서류 다운로드 실패.
        // 실제 http(s) URL만 전송되도록 빈 값으로 두고, 사용자가 유효한 URL을 입력하도록 함.
        const requiredCerts = metaForForm?.certifications?.filter((c: any) => c.required === 'MANDATORY' || c.required === true || c.required) ?? [];
        if (requiredCerts.length > 0) {
          const existingDocs = Array.isArray(finalFormDataForState.requiredDocuments) ? [...finalFormDataForState.requiredDocuments] : [];
          for (const cert of requiredCerts) {
            const typeName = cert.certificationType ?? cert.certificationTypeName ?? '';
            if (!typeName) continue;
            const existing = existingDocs.find((d: any) => d.templateName === typeName || d.templateName === cert.certificationType || d.templateName === cert.certificationTypeName);
            if (!existing) {
              existingDocs.push({ templateName: typeName, vendorDocumentPath: '' });
            } else if (!existing.vendorDocumentPath || existing.vendorDocumentPath === '해당없음') {
              existing.vendorDocumentPath = '';
            }
          }
          finalFormDataForState = { ...finalFormDataForState, requiredDocuments: existingDocs };
        }
        // 브랜드가 있으나 상품명에 포함되지 않은 경우 자동 적용 (백엔드 응답 불일치 보정)
        const currentBrand = (finalFormDataForState.brand || '').toString().trim();
        if (currentBrand) {
          const sn = (finalFormDataForState.sellerProductName || '').trim();
          const dn = (finalFormDataForState.displayProductName || '').trim();
          const gn = (finalFormDataForState.generalProductName || '').trim();
          const hasBrand = (s: string) => s.startsWith(currentBrand) || s.endsWith(currentBrand) || s.includes(currentBrand + ' ') || s.includes(' ' + currentBrand);
          if (!hasBrand(sn) || !hasBrand(dn) || !hasBrand(gn)) {
            const applied = applyBrandToProductNames(
              currentBrand,
              removeBrandFromName(sn || currentBrand, currentBrand) || sn,
              removeBrandFromName(dn || currentBrand, currentBrand) || dn,
              removeBrandFromName(gn || currentBrand, currentBrand) || gn
            );
            finalFormDataForState = { ...finalFormDataForState, sellerProductName: applied.sellerProductName, displayProductName: applied.displayProductName, generalProductName: applied.generalProductName };
          }
        }
        // 적용된 브랜드(백엔드에서 내려준 brand)가 있으면 유지, 없을 때만 카테고리 기반 생성
        if (!finalFormDataForState.brand || !String(finalFormDataForState.brand).trim()) {
          const generatedBrand = generateBrandByCategory({
            categoryName: metaForForm?.name,
            displayCategoryCode: finalFormDataForState?.displayCategoryCode,
            productGroup: finalFormDataForState?.productGroup,
            sellerProductName: finalFormDataForState?.sellerProductName,
          });
          console.log('[StoreProductRegistration] 브랜드 기본값 생성(모달오픈):', { categoryName: metaForForm?.name, productGroup: finalFormDataForState?.productGroup, generatedBrand });
          finalFormDataForState = { ...finalFormDataForState, brand: generatedBrand };
        }
      }

      setPendingRegistrationId(record.id);
      setFormData(finalFormDataForState);
      setOriginalFormData(initial);
      
      // 업데이트된 formData로 apiRequestMessage 생성 (notices 포함된 finalFormDataForState 사용)
      const updatedApiRequestMessage = finalFormDataForState ? JSON.stringify(finalFormDataForState, null, 2) : apiRequestMessage;
      setApiRequestMessage(updatedApiRequestMessage);
      setEditedApiRequestMessage(updatedApiRequestMessage);
      setShowJsonMode(false);
      setConfirmTabKey(isReregister ? 'errorlog' : 'basic');
      setCurrentMarketplaceSettingId(marketplaceSettingId);
      setConfirmModalVisible(true);
    };
    
    // API 요청 메시지가 이미 있는 경우 카테고리 코드 확인
    if (record.api_request_message) {
      // 카테고리 코드가 0인지 확인
      const parsed = parseApiRequestMessage(record.api_request_message);
      const categoryCode = parsed?.displayCategoryCode;

      if (!categoryCode || categoryCode === 0) {
        message.loading('카테고리 정보 조회 중...', 0);
        try {
          const response = await storeProductRegistrationApi.getRegisteredProduct(record.id);
          message.destroy();
          if (response.success && response.data) {
            const apiRequestMessage = (response.data as any).api_request_message;
            const srcId = (response.data as any).source_product_id ?? record.source_product_id;
            const productOrigin = (response.data as any).product_origin;
            if (apiRequestMessage) {
              await openModal(apiRequestMessage, record.marketplace_setting_id, srcId, productOrigin, record.status === 'failed');
            } else {
              await openModal(record.api_request_message, record.marketplace_setting_id, srcId, productOrigin, record.status === 'failed');
            }
          } else {
            const productOrigin = (response.data as any).product_origin;
            await openModal(record.api_request_message, record.marketplace_setting_id, record.source_product_id, productOrigin, record.status === 'failed');
          }
        } catch (error: any) {
          message.destroy();
          console.error('[확인버튼] 재조회 실패, 기존 메시지 사용:', error);
          await openModal(record.api_request_message, record.marketplace_setting_id, record.source_product_id, undefined, record.status === 'failed');
        }
        return;
      }

      // categoryCode가 있더라도 A(원본) 표시를 위해 상세 조회로 product_origin 획득
      try {
        const response = await storeProductRegistrationApi.getRegisteredProduct(record.id);
        const productOrigin = response.success && response.data ? (response.data as any).product_origin : undefined;
        await openModal(record.api_request_message, record.marketplace_setting_id, record.source_product_id, productOrigin, record.status === 'failed');
      } catch (error: any) {
        await openModal(record.api_request_message, record.marketplace_setting_id, record.source_product_id, undefined, record.status === 'failed');
      }
      return;
    }

    try {
      const response = await storeProductRegistrationApi.getRegisteredProduct(record.id);
      if (response.success && response.data) {
        const apiRequestMessage = (response.data as any).api_request_message;
        const srcId = (response.data as any).source_product_id ?? record.source_product_id;
        const productOrigin = (response.data as any).product_origin;
        if (apiRequestMessage) {
          await openModal(apiRequestMessage, record.marketplace_setting_id, srcId, productOrigin, record.status === 'failed');
        } else {
          const errMsg = (response.data as any).error_message || record.error_message || 'API 요청 메시지를 찾을 수 없습니다.';
          setFailureOnlyModal({
            productName: record.product_name || `상품 #${record.id}`,
            errorMessage: errMsg,
            record,
          });
        }
      } else {
        message.warning('상품 정보를 불러오는데 실패했습니다.');
      }
    } catch (error: any) {
      console.error('[확인버튼] 상품 정보 조회 실패:', error);
      message.error('상품 정보를 불러오는데 실패했습니다.');
    }
  };

  const updateFormField = (path: string[], value: any) => {
    if (!formData) return;
    
    const newData = JSON.parse(JSON.stringify(formData));
    let current = newData;
    for (let i = 0; i < path.length - 1; i++) {
      current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
    
    setFormData(newData);
    setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
  };

  const updateItemField = (itemIndex: number, field: string, value: any) => {
    if (!formData || !formData.items) return;
    
    const newData = JSON.parse(JSON.stringify(formData));
    newData.items[itemIndex][field] = value;
    
    setFormData(newData);
    setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
  };

  /** AS_Products.price + 옵션별 additional_price → 정책 적용 기준가(공급가) */
  const getCostForItemByOrigin = (itemIndex: number): number | null => {
    const base = productOriginFromDb?.price;
    if (base == null || base === '') return null;
    const basePrice = Number(base) || 0;
    if (basePrice <= 0) return null;
    const raw = productOriginFromDb?.option_info;
    const opts = typeof raw === 'string' ? (() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } })() : (Array.isArray(raw) ? raw : []);
    const addPrice = opts[itemIndex]?.additional_price != null ? Number(opts[itemIndex].additional_price) || 0 : 0;
    return basePrice + addPrice;
  };

  /** 정책 적용 클릭 시 모달 오픈 (옵션 1개) */
  const openPricingPolicyModalForItem = (itemIndex: number) => {
    if (!formData?.items?.[itemIndex]) return;
    const cost = getCostForItemByOrigin(itemIndex);
    if (cost == null || cost <= 0) {
      message.warning('AS_Products 원본 금액(price)이 없습니다. 원본 데이터를 확인하세요.');
      return;
    }
    setPendingPolicyAction('item');
    setPendingPolicyItemIndex(itemIndex);
    setPricingPolicyConfig({ ...defaultPricingConfig });
    setPricingPolicyModalVisible(true);
  };

  /** 정책 적용 클릭 시 모달 오픈 (전체 옵션) */
  const openPricingPolicyModalForAll = () => {
    if (!formData?.items?.length) return;
    const base = productOriginFromDb?.price;
    if (base == null || base === '') {
      message.warning('AS_Products 원본 금액(price)이 없습니다. 원본 데이터를 확인하세요.');
      return;
    }
    const basePrice = Number(base) || 0;
    if (basePrice <= 0) {
      message.warning('AS_Products 원본 금액(price)이 유효하지 않습니다.');
      return;
    }
    setPendingPolicyAction('all');
    setPendingPolicyItemIndex(-1);
    setPricingPolicyConfig({ ...defaultPricingConfig });
    setPricingPolicyModalVisible(true);
  };

  /** 모달에서 확인 시 정책 적용 (config 사용) */
  const confirmPricingPolicyApply = () => {
    const config = pricingPolicyConfig;
    if (pendingPolicyAction === 'item' && pendingPolicyItemIndex >= 0) {
      const cost = getCostForItemByOrigin(pendingPolicyItemIndex);
      if (cost == null || cost <= 0) return;
      const res = calculateSellingPrice(cost, config);
      const displayOrig = displayOriginalPrice(res.sellingPrice, config.roundUnit);
      const newData = JSON.parse(JSON.stringify(formData));
      newData.items[pendingPolicyItemIndex].salePrice = res.sellingPrice;
      newData.items[pendingPolicyItemIndex].originalPrice = displayOrig;
      setFormData(newData);
      setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
      message.success(
        `공급가 ${cost.toLocaleString()}원 → 판매가 ${res.sellingPrice.toLocaleString()}원, 할인표시 원가 ${displayOrig.toLocaleString()}원 (이익 ${res.profit.toLocaleString()}원, 부대비용 ${res.ancillaryCosts.toLocaleString()}원)`,
        4
      );
    } else if (pendingPolicyAction === 'all') {
      const base = productOriginFromDb?.price;
      const basePrice = base != null && base !== '' ? Number(base) || 0 : 0;
      const raw = productOriginFromDb?.option_info;
      const opts = typeof raw === 'string' ? (() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } })() : (Array.isArray(raw) ? raw : []);
      const newData = JSON.parse(JSON.stringify(formData));
      let applied = 0;
      for (let i = 0; i < newData.items.length; i++) {
        const addPrice = opts[i]?.additional_price != null ? Number(opts[i].additional_price) || 0 : 0;
        const cost = basePrice + addPrice;
        if (cost > 0) {
          const res = calculateSellingPrice(cost, config);
          newData.items[i].salePrice = res.sellingPrice;
          newData.items[i].originalPrice = displayOriginalPrice(res.sellingPrice, config.roundUnit);
          applied++;
        }
      }
      setFormData(newData);
      setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
      message.success(`${applied}개 옵션에 판매가 정책 적용 완료.`);
    }
    setPricingPolicyModalVisible(false);
    setPendingPolicyAction(null);
    setPendingPolicyItemIndex(-1);
  };

  /** 쿠팡 API 전송용: 선택된 고시정보 카테고리만 각 item.notices에 넣어 반환 (선택 없으면 0번째). */
  const buildPayloadWithSelectedNoticeCategory = (rawMessage: string | null): string | undefined => {
    if (!rawMessage || !rawMessage.trim()) return undefined;
    let payload: any;
    try {
      payload = JSON.parse(rawMessage);
    } catch {
      return rawMessage;
    }
    const noticeCats = categoryMeta?.noticeCategories ?? [];
    const selectedIdx =
      noticeCats.length === 0 ? 0 : Math.max(0, Math.min(selectedNoticeCategoryIndex, noticeCats.length - 1));
    let selectedCategoryName: string | null = noticeCats[selectedIdx]?.noticeCategoryName ?? null;
    if (selectedCategoryName == null && payload.items?.[0]?.notices?.[0]?.noticeCategoryName) {
      selectedCategoryName = payload.items[0].notices[0].noticeCategoryName;
    }

    if (!payload.items || !Array.isArray(payload.items)) return rawMessage;
    if (selectedCategoryName == null) return rawMessage;

    for (const item of payload.items) {
      const current = item.notices ?? [];
      const filtered = current.filter(
        (n: any) => n && String(n.noticeCategoryName || '') === String(selectedCategoryName)
      );
      item.notices = filtered;
    }
    return JSON.stringify(payload, null, 2);
  };

  const handleConfirmAndRegister = async () => {
    if (!pendingRegistrationId) return;

    setConfirming(true);
    setRegisteringIds((prev) => new Set(prev).add(pendingRegistrationId));
    try {
      const payloadToSend = buildPayloadWithSelectedNoticeCategory(editedApiRequestMessage ?? null);
      const response = await storeProductRegistrationApi.confirmAndRegisterProduct(
        pendingRegistrationId,
        payloadToSend ?? editedApiRequestMessage ?? undefined
      );

      if (response.success) {
        const status = response.data?.status;
        if (status === 'registered') {
          const registeredId = response.data?.id ?? pendingRegistrationId;
          message.success('상품이 성공적으로 쿠팡에 등록되었습니다.');
          window.dispatchEvent(new CustomEvent('products:invalidate'));
          setConfirmModalVisible(false);
          setPendingRegistrationId(null);
          setSourceProductId(null);
          setApiRequestMessage(null);
          setEditedApiRequestMessage(null);
          setFormData(null);
          setOriginalFormData(null);
          setProductOriginFromDb(null);
          setShowJsonMode(false);
          setCategoryMeta(null);
          setCurrentMarketplaceSettingId(null);
          setStatusFilter(undefined);
          setPage(1);
          await loadRegisteredProducts({ page: 1, statusFilter: undefined });
          if (registeredId) startApprovalStatusPolling(registeredId);
        } else if (status === 'failed') {
          message.error(response.data?.error_message || '상품 등록에 실패했습니다.');
          setConfirmModalVisible(false);
          setPendingRegistrationId(null);
          setStatusFilter(undefined);
          setPage(1);
          await loadRegisteredProducts({ page: 1, statusFilter: undefined });
        } else {
          message.warning('등록 처리 중입니다.');
          await loadRegisteredProducts({ page: 1, statusFilter: undefined });
        }
      } else {
        message.error(response.data?.error_message || '상품 등록에 실패했습니다.');
        await loadRegisteredProducts({ page: 1, statusFilter: undefined });
      }
    } catch (error: any) {
      console.error('[상품등록확인] 쿠팡 API 호출 실패:', error);
      message.error(`상품 등록 실패: ${error?.response?.data?.detail || error.message}`);
      await loadRegisteredProducts({ page: 1, statusFilter: undefined });
    } finally {
      setConfirming(false);
      setRegisteringIds((prev) => {
        const next = new Set(prev);
        next.delete(pendingRegistrationId!);
        return next;
      });
    }
  };

  const handleViewDetail = async (record: RegisteredProduct) => {
    if (!record.marketplace_product_id || record.marketplace_type !== 'Coupang') {
      message.warning('쿠팡 상품만 상세 정보를 조회할 수 있습니다.');
      return;
    }

    setSelectedProductId(record.id);
    setDetailModalVisible(true);
    setProductDetail(null);
    setLoadingDetail(true);

    try {
      const response = await storeProductRegistrationApi.getCoupangProductDetail(record.id);
      if (response.success) {
        setProductDetail(response.data);
      } else {
        message.error('상품 상세 정보를 불러오는데 실패했습니다.');
      }
    } catch (error: any) {
      console.error('상품 상세 조회 실패:', error);
      message.error(error?.response?.data?.detail || '상품 상세 정보를 불러오는데 실패했습니다.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAutoRegister = async () => {
    console.log('[자동등록] handleAutoRegister 시작', { selectedMarketplaceId, registerQuantity });
    if (!selectedMarketplaceId || registerQuantity < 1) {
      message.warning('마켓플레이스와 수량을 선택해주세요.');
      return;
    }

    const selectedMarketplace = marketplaceSettings.find(s => s.id === selectedMarketplaceId);
    setAutoRegistering(true);
    const successCount = { count: 0 };
    const failCount = { count: 0 };

    try {
      let allProducts: Product[] = [];
      let currentPage = 1;
      const pageSize = 100;

      while (true) {
        console.log('[자동등록] 상품 목록 요청', { currentPage, pageSize, exclude_registered: true });
        const response = await productApi.getProducts({
          page: currentPage,
          page_size: pageSize,
          exclude_registered: true,
        });
        const itemCount = response?.data?.items?.length ?? 0;
        const totalCount = response?.data?.total_count ?? 0;
        console.log('[자동등록] 상품 목록 응답', {
          success: response?.success,
          itemCount,
          totalCount,
          page: response?.data?.page,
        });

        if (response.success && response.data.items.length > 0) {
          allProducts = [...allProducts, ...response.data.items];
          if (response.data.items.length < pageSize || allProducts.length >= response.data.total_count) {
            console.log('[자동등록] 페이지 종료 조건 충족', { allProductsLength: allProducts.length, totalCount: response.data.total_count });
            break;
          }
          currentPage++;
        } else {
          console.log('[자동등록] 빈 페이지 또는 실패로 루프 종료', { success: response?.success, itemCount });
          break;
        }
      }

      console.log('[자동등록] 수집 결과', { allProductsLength: allProducts.length });
      if (allProducts.length === 0) {
        const msg = '등록가능한 아이템이 없습니다. 수집데이터를 확인하세요.';
        console.warn('[자동등록]', msg);
        setAutoRegistering(false);
        setNoItemsAlertVisible(true);
        return;
      }

      const selectedProducts: Product[] = [];
      const shuffled = [...allProducts].sort(() => 0.5 - Math.random());
      selectedProducts.push(...shuffled.slice(0, Math.min(registerQuantity, allProducts.length)));

      message.info(`${selectedProducts.length}개의 상품을 선택했습니다. 등록을 시작합니다...`);

      for (let i = 0; i < selectedProducts.length; i++) {
        const product = selectedProducts[i];

        try {
          const productDetailResponse = await productApi.getProduct(product.id);

          if (!productDetailResponse.success || !productDetailResponse.data) {
            failCount.count++;
            continue;
          }

          const productDetail = productDetailResponse.data;
          const rawProductName = productDetail.product_name || product.product_name;
          const productName = removeOptionDuplicateWords(rawProductName, productDetail.option_info ?? product.option_info);

          // 가격정책 적용: 원가(공급가) → 판매가 계산
          const basePrice = Number(productDetail.price ?? product.price) || 10000;
          const rawOpts = productDetail.option_info ?? product.option_info;
          const opts = (() => {
            try {
              const v = typeof rawOpts === 'string' ? JSON.parse(rawOpts || '[]') : rawOpts;
              return Array.isArray(v) ? v : [];
            } catch {
              return [];
            }
          })();
          let salePrice: number;
          let originalPrice: number;
          let pricingItems: Array<{ salePrice: number; originalPrice: number }> | undefined;
          if (opts.length === 0) {
            const res = calculateSellingPrice(basePrice, defaultPricingConfig);
            salePrice = res.sellingPrice;
            originalPrice = displayOriginalPrice(res.sellingPrice, defaultPricingConfig.roundUnit);
          } else {
            pricingItems = opts.map((opt: { additional_price?: number | string }) => {
              const addPrice = opt?.additional_price != null ? Number(opt.additional_price) || 0 : 0;
              const cost = basePrice + addPrice;
              const res = calculateSellingPrice(cost, defaultPricingConfig);
              return {
                salePrice: res.sellingPrice,
                originalPrice: displayOriginalPrice(res.sellingPrice, defaultPricingConfig.roundUnit),
              };
            });
            salePrice = pricingItems[0]!.salePrice;
            originalPrice = pricingItems[0]!.originalPrice;
          }

          // 1. 제목으로 쿠팡 상품 카테고리 추천 호출 (상호명 제거 포함)
          let displayCategoryCode = 0;
          try {
            const categoryResponse = await storeProductRegistrationApi.getCategoryMeta(
              0, // 카테고리 코드 0으로 시작하면 자동으로 카테고리 추천 호출
              selectedMarketplaceId,
              productName
            );
            
            if (categoryResponse.success && categoryResponse.data?.data) {
              // 추천된 카테고리 코드 추출
              const categoryData = categoryResponse.data.data;
              if (categoryData.predictedCategoryId) {
                displayCategoryCode = parseInt(categoryData.predictedCategoryId);
                message.info(`[${i + 1}/${selectedProducts.length}] 카테고리 추천 완료: ${displayCategoryCode}`);
              }
            }
          } catch (catError: any) {
            console.warn(`카테고리 추천 실패:`, catError);
            // 카테고리 추천 실패해도 계속 진행
          }
          
          // 2. 추천된 카테고리 코드로 메타정보 조회
          let categoryMeta = null;
          if (displayCategoryCode && displayCategoryCode !== 0) {
            try {
              const metaResponse = await storeProductRegistrationApi.getCategoryMeta(
                displayCategoryCode,
                selectedMarketplaceId
              );
              
              if (metaResponse.success && metaResponse.data?.data) {
                categoryMeta = metaResponse.data.data;
                message.info(`[${i + 1}/${selectedProducts.length}] 메타정보 조회 완료`);
              }
            } catch (metaError: any) {
              console.warn(`메타정보 조회 실패:`, metaError);
              // 메타정보 조회 실패해도 계속 진행
            }
          }

          const uploadOptions: Record<string, unknown> = {
            auto_generate: true,
            product_name: productName,
            price: basePrice,
            salePrice,
            originalPrice,
            category: productDetail.category || product.category || '기타',
            image_urls: productDetail.image_urls || productDetail.product_image_url || '',
            display_category_code: displayCategoryCode,
            category_meta: categoryMeta,
          };
          if (pricingItems != null && pricingItems.length > 0) {
            uploadOptions.pricing_items = pricingItems;
          }

          const registerResponse = await storeProductRegistrationApi.registerProduct({
            product_id: product.id,
            marketplace_setting_id: selectedMarketplaceId,
            upload_options: uploadOptions,
          });

          if (registerResponse.data?.api_request_message) {
            message.info(`[${i + 1}/${selectedProducts.length}] ${product.product_name} 등록 대기 중 (확인 필요)`);
          } else {
            successCount.count++;
            message.success(`[${i + 1}/${selectedProducts.length}] ${product.product_name} 등록 완료`);
          }
        } catch (error: any) {
          failCount.count++;
          message.error(`[${i + 1}/${selectedProducts.length}] ${product.product_name} 등록 실패: ${error?.response?.data?.detail || error.message}`);
        }

        if (i < selectedProducts.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }

      message.success(
        `자동등록 완료: 성공 ${successCount.count}개, 실패 ${failCount.count}개`,
        5
      );

      if (successCount.count > 0) window.dispatchEvent(new CustomEvent('products:invalidate'));
      await loadRegisteredProducts();
      setAutoRegisterModalVisible(false);
      setSelectedMarketplaceId(undefined);
      setRegisterQuantity(1);
    } catch (error: any) {
      console.error('[자동등록] 예외 발생', error);
      message.error(`자동등록 실패: ${error?.response?.data?.detail || error.message}`);
    } finally {
      console.log('[자동등록] handleAutoRegister 종료 (finally)');
      setAutoRegistering(false);
    }
  };

  /** 대기(pending) 상태 상품 일괄 쿠팡등록 */
  const handleBulkConfirmRegister = async () => {
    setBulkRegistering(true);
    const successCount = { count: 0 };
    const failCount = { count: 0 };
    try {
      const pendingItems: RegisteredProduct[] = [];
      let currentPage = 1;
      const pageSize = 100;
      while (true) {
        const res = await storeProductRegistrationApi.getRegisteredProducts({
          page: currentPage,
          page_size: pageSize,
          status: 'pending',
          sort_by: sortBy,
          sort_order: sortOrder || 'desc',
        });
        if (res.data.items.length > 0) {
          pendingItems.push(...res.data.items);
        }
        if (res.data.items.length < pageSize || pendingItems.length >= res.data.total_count) {
          break;
        }
        currentPage++;
      }
      const registerableItems = pendingItems.filter((item) => !isHoldReason(item.error_message));
      if (registerableItems.length === 0) {
        message.info('보류를 제외한 등록 가능한 대기 상품이 없습니다.');
        return;
      }
      message.info(`대기 상품 ${registerableItems.length}건 쿠팡 등록 중...`);
      for (let i = 0; i < registerableItems.length; i++) {
        const item = registerableItems[i];
        setRegisteringIds((prev) => new Set(prev).add(item.id));
        try {
          const response = await storeProductRegistrationApi.confirmAndRegisterProduct(item.id);
          successCount.count++;
          startApprovalStatusPolling(item.id);
          // 항목별 완료 즉시 해당 행 상태 반영 (등록중 → 성공/실패)
          const data = response?.data;
          if (data) {
            setRegisteredProducts((prev) =>
              prev.map((p) =>
                p.id === item.id
                  ? {
                      ...p,
                      status: data.status ?? p.status,
                      error_message: data.error_message ?? p.error_message,
                      marketplace_product_id: data.marketplace_product_id ?? p.marketplace_product_id,
                      registered_at: data.registered_at ?? p.registered_at,
                    }
                  : p
              )
            );
          }
        } catch (err: any) {
          failCount.count++;
          const errMsg = err?.response?.data?.detail || err.message || '등록 실패';
          message.error(`[${i + 1}/${registerableItems.length}] ${item.product_name} 등록 실패: ${errMsg}`);
          // 항목별 실패 즉시 해당 행 상태 반영 (등록중 → 실패)
          setRegisteredProducts((prev) =>
            prev.map((p) =>
              p.id === item.id ? { ...p, status: 'failed' as const, error_message: errMsg } : p
            )
          );
        } finally {
          setRegisteringIds((prev) => {
            const next = new Set(prev);
            next.delete(item.id);
            return next;
          });
        }
        if (i < registerableItems.length - 1) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }
      message.success(`일괄 쿠팡등록 완료: 성공 ${successCount.count}건, 실패 ${failCount.count}건`, 5);
      if (successCount.count > 0) window.dispatchEvent(new CustomEvent('products:invalidate'));
      await loadRegisteredProducts();
    } catch (err: any) {
      message.error(`일괄 쿠팡등록 실패: ${err?.response?.data?.detail || err.message}`);
    } finally {
      setBulkRegistering(false);
    }
  };

  /** 삭제 확인 모달에서 "삭제" 클릭 시 실행 (state 기반 Modal용) */
  const runDeleteProduct = async (record: RegisteredProduct) => {
    console.log('[삭제버튼] runDeleteProduct 시작', { registeredProductId: record.id });
    setDeletingId(record.id);
    try {
      console.log('[삭제버튼] deleteRegisteredProduct API 호출', { registeredProductId: record.id });
      const res = await storeProductRegistrationApi.deleteRegisteredProduct(record.id);
      console.log('[삭제버튼] API 응답', { registeredProductId: record.id, res });
      if (res.success) {
        message.success(res.message ?? '등록 상품이 삭제되었습니다.');
        console.log('[삭제버튼] 삭제 성공, 목록 갱신');
        setDeleteConfirmRecord(null);
        await loadRegisteredProducts();
      } else {
        console.warn('[삭제버튼] res.success === false', { res });
        message.error(res.message ?? '삭제에 실패했습니다.');
      }
    } catch (err: any) {
      console.error('[삭제버튼] API 오류', { registeredProductId: record.id, err, response: err?.response?.data });
      const detail = err?.response?.data?.detail ?? err?.message ?? '삭제 중 오류가 발생했습니다.';
      message.error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    } finally {
      setDeletingId(null);
      console.log('[삭제버튼] runDeleteProduct 종료');
    }
  };

  const columns: Column<RegisteredProduct>[] = [
    {
      key: 'no',
      title: 'NO',
      width: '5%',
      align: 'center',
      render: (_, __, index) => {
        return <span>{index + 1}</span>;
      },
    },
    {
      key: 'marketplace_name',
      title: '스토어',
      dataIndex: 'marketplace_name',
      width: '12%',
      align: 'center',
      sortable: true,
      render: (value, record) => {
        const text = `${value || ''}${record.marketplace_type ? ` (${record.marketplace_type})` : ''}`;
        return <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text || '-'}</div>;
      },
    },
    {
      key: 'product_name',
      title: '상품명',
      dataIndex: 'product_name',
      width: '40%',
      align: 'center',
      sortable: true,
      render: (value, record) => {
        const display = value || '-';
        const url = record.product_url;
        const content = url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontWeight: 500, textDecoration: 'underline', color: '#1890ff' }}
            onClick={(e) => e.stopPropagation()}
          >
            {display}
          </a>
        ) : (
          <span style={{ fontWeight: 500, textDecoration: 'underline' }}>{display}</span>
        );
        return (
          <Tooltip title={display}>
            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'center' }}>
              {content}
            </div>
          </Tooltip>
        );
      },
    },
    {
      key: 'price',
      title: '가격',
      dataIndex: 'price',
      width: '8%',
      align: 'center',
      render: (value) => (
        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {value != null ? formatPrice(value) : '-'}
        </div>
      ),
    },
    {
      key: 'sale_price',
      title: '판매가',
      dataIndex: 'sale_price',
      width: '8%',
      align: 'center',
      render: (value: number | null | undefined) => (
        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {value != null ? formatPrice(value) : '-'}
        </div>
      ),
    },
    {
      key: 'status',
      title: '상태',
      dataIndex: 'status',
      width: '8%',
      align: 'center',
      sortable: true,
      render: (value, record) => {
        const isRegistering = registeringIds.has(record.id);
        if (isRegistering) {
          return (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
              <Spin size="small" />
              <span style={{ color: '#1890ff', fontWeight: 500 }}>등록 중...</span>
            </div>
          );
        }
        const isHold = value === 'pending' && isHoldReason(record.error_message);
        const statusLabel = isHold
          ? '보류'
          : value === 'pending'
            ? '대기'
            : value === 'registered'
              ? '성공'
              : value === 'failed'
                ? '실패'
                : '업데이트중';
        const isClickable = value === 'pending' || value === 'registered' || value === 'failed';
        const color = isHold
          ? '#8c8c8c'
          : value === 'pending'
            ? '#faad14'
            : value === 'registered'
              ? '#52c41a'
              : value === 'failed'
                ? '#ff4d4f'
                : '#1890ff';
        const handleClick = () => {
          if (value === 'pending' && record.marketplace_type === 'Coupang') {
            handleConfirmRegistration(record);
          } else if (value === 'failed' && record.marketplace_type === 'Coupang') {
            handleConfirmRegistration(record);
          } else if (value === 'registered') {
            setLogModalRecord(record);
            setLogModalVisible(true);
          }
        };
        const statusContent = isClickable ? (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              handleClick();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                handleClick();
              }
            }}
            style={{
              color,
              fontWeight: 500,
              cursor: 'pointer',
              textDecoration: 'underline',
              textUnderlineOffset: 2,
            }}
          >
            {statusLabel}
          </span>
        ) : (
          <span style={{ color, fontWeight: 500 }}>{statusLabel}</span>
        );
        const showRejectionTooltip = value === 'failed' && record.error_message;
        const showHoldTooltip = isHold && record.error_message;
        return (
          <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} onClick={(e) => e.stopPropagation()}>
            {showRejectionTooltip ? (
              <Tooltip
                trigger={['hover']}
                title={
                  <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: 360, display: 'inline-block' }}>
                    반려 사유: {record.error_message}
                  </span>
                }
                overlayStyle={{ maxWidth: 400 }}
              >
                {statusContent}
              </Tooltip>
            ) : showHoldTooltip ? (
              <Tooltip
                trigger={['hover']}
                title={
                  <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: 360, display: 'inline-block' }}>
                    {record.error_message}
                  </span>
                }
                overlayStyle={{ maxWidth: 400 }}
              >
                {statusContent}
              </Tooltip>
            ) : (
              statusContent
            )}
          </div>
        );
      },
    },
    {
      key: 'approval_status',
      title: '판매/승인상태',
      width: '10%',
      align: 'center',
      render: (_: unknown, record: RegisteredProduct) => {
        if (record.status !== 'registered' || record.marketplace_type !== 'Coupang') {
          return <span style={{ color: '#999' }}>-</span>;
        }
        const a = approvalStatusMap[record.id];
        if (a?.loading) {
          return <Spin size="small" />;
        }
        const statusName = a?.statusName;
        const isRejected = statusName === '승인반려' || statusName === 'DENIED';
        const color =
          statusName === '승인완료'
            ? '#52c41a'
            : isRejected
              ? '#ff4d4f'
              : statusName
                ? '#faad14'
                : '#999';
        const comment = a?.comment;
        const clickable = isRejected; // 클릭 시 반려 사유 표시 (사유 없어도 클릭 가능)
        const handleClick = () => {
          if (!clickable) return;
          setApprovalRejectModal({
            productName: record.product_name ?? `상품 #${record.id}`,
            comment: comment ?? null,
            product: {
              id: record.id,
              product_id: record.product_id,
              product_name: record.product_name,
              product_url: record.product_url,
              price: record.price,
              marketplace_name: record.marketplace_name,
              marketplace_product_id: record.marketplace_product_id,
              registered_at: record.registered_at,
              created_at: record.created_at,
            },
          });
        };
        return (
          <span
            style={{
              color,
              fontWeight: 500,
              fontSize: 13,
              cursor: clickable ? 'pointer' : 'default',
              textDecoration: clickable ? 'underline' : 'none',
            }}
            onClick={handleClick}
            role={clickable ? 'button' : undefined}
            onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } } : undefined}
          >
            {statusName ?? '-'}
          </span>
        );
      },
    },
    {
      key: 'registered_at',
      title: '등록일시',
      dataIndex: 'registered_at',
      width: '14%',
      align: 'center',
      sortable: true,
      render: (value) => (
        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {formatDate(value)}
        </div>
      ),
    },
    {
      key: 'created_at',
      title: '생성일시',
      dataIndex: 'created_at',
      width: '12%',
      align: 'center',
      sortable: true,
      render: (value) => (
        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {formatDate(value)}
        </div>
      ),
    },
    {
      key: 'domeggook_purchase',
      title: '도매꾹',
      width: '7%',
      align: 'center',
      render: (_: unknown, record: RegisteredProduct) => {
        const url = record.product_url || '';
        const isDomeggook = url.toLowerCase().includes('domeggook');
        const isPurchasing = purchasingId === record.id;
        if (!isDomeggook) return <span style={{ color: '#999' }}>-</span>;
        return (
          <Tooltip title={domeggookCredential?.has_password ? '도매꾹 구매하기 (결제 페이지 이동)' : '도매꾹 로그인 계정 설정 필요'}>
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                if (!isPurchasing) handlePurchaseDomeggook(record);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (!isPurchasing) handlePurchaseDomeggook(record);
                }
              }}
              style={{
                cursor: isPurchasing ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                color: isPurchasing ? '#ccc' : '#1890ff',
              }}
            >
              {isPurchasing ? <Spin size="small" /> : <ShoppingCartOutlined />}
            </span>
          </Tooltip>
        );
      },
    },
    {
      key: 'actions',
      title: '삭제',
      width: '8%',
      align: 'center',
      render: (_: unknown, record: RegisteredProduct) => {
        const isDeleting = deletingId === record.id;
        const handleDeleteClick = () => {
          console.log('[삭제버튼] handleDeleteClick 호출 (삭제 확인 모달 열기)', { registeredProductId: record.id, product_name: record.product_name });
          setDeleteConfirmRecord(record);
        };
        return (
          <div
            role="button"
            tabIndex={0}
            className="store-delete-product-btn"
            onClick={(e) => {
              console.log('[삭제버튼] div onClick', { registeredProductId: record.id, isDeleting, eventPhase: e.eventPhase });
              e.stopPropagation();
              e.preventDefault();
              if (!isDeleting) handleDeleteClick();
              else console.log('[삭제버튼] 삭제 중이라 무시');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                console.log('[삭제버튼] div onKeyDown', { key: e.key, registeredProductId: record.id, isDeleting });
                if (!isDeleting) handleDeleteClick();
              }
            }}
            style={{ cursor: isDeleting ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Tooltip title="등록 상품 삭제 (쿠팡: 승인대기 아님·옵션 판매중지 시 가능)">
              <span style={{ display: 'inline-flex', color: isDeleting ? '#ccc' : 'var(--ant-color-error)' }}>
                {isDeleting ? <Spin size="small" /> : <DeleteOutlined />}
              </span>
            </Tooltip>
          </div>
        );
      },
    },
  ];

  // 카드용 전체 통계 (API overall_counts, 필터와 무관하게 고정)
  const stats = overallCounts;

  /** 도매꾹 구매 실행 */
  const handlePurchaseDomeggook = async (record: RegisteredProduct) => {
    const url = record.product_url || '';
    if (!url || !url.toLowerCase().includes('domeggook')) {
      message.warning('도매꾹 상품만 구매할 수 있습니다.');
      return;
    }
    if (!domeggookCredential?.has_password) {
      message.warning('도매꾹 로그인 계정을 먼저 설정해주세요.');
      setCredentialModalVisible(true);
      return;
    }
    setPurchasingId(record.id);
    try {
      const res = await storeProductRegistrationApi.purchaseDomeggook(record.id, { quantity: 1, headless: false });
      setPurchaseLogs(res.logs ?? []);
      setPurchaseLogSuccess(res.success ?? false);
      setPurchaseLogModalVisible(true);
      if (res.success) {
        message.success(res.message || '구매/결제 페이지로 이동합니다.');
        if (res.cart_url) {
          window.open(res.cart_url, '_blank');
        }
      } else {
        message.error(res.error || res.message || '구매 실행 실패');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || e?.message || '구매 요청 중 오류가 발생했습니다.');
      setPurchaseLogs([]);
      setPurchaseLogModalVisible(false);
    } finally {
      setPurchasingId(null);
    }
  };

  /** 도매꾹 로그인 계정 저장 */
  const handleSaveCredential = async () => {
    if (!credentialForm.username.trim() || !credentialForm.password.trim()) {
      message.warning('아이디와 비밀번호를 입력해주세요.');
      return;
    }
    try {
      const res = await storeProductRegistrationApi.updateDomeggookCredentials(credentialForm);
      if (res.success) {
        message.success(res.message);
        setDomeggookCredential({ username: credentialForm.username, has_password: true });
        setCredentialModalVisible(false);
        setCredentialForm({ username: '', password: '' });
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || e?.message || '저장 실패');
    }
  };

  const handleReregisterOne = async (record: RegisteredProduct) => {
    setReregistering(true);
    setRegisteringIds((prev) => new Set(prev).add(record.id));
    try {
      const response = await storeProductRegistrationApi.confirmAndRegisterProduct(record.id);
      if (response.success && response.data?.status === 'registered') {
        message.success('상품이 성공적으로 쿠팡에 등록되었습니다.');
        window.dispatchEvent(new CustomEvent('products:invalidate'));
        setLogModalVisible(false);
        setLogModalRecord(null);
        setLogModalDetail(null);
        setStatusFilter(undefined);
        setPage(1);
        await loadRegisteredProducts({ page: 1, statusFilter: undefined });
        startApprovalStatusPolling(record.id);
      } else if (response.data?.status === 'failed' && response.data?.error_message) {
        message.error(response.data.error_message);
        setLogModalRecord({ ...record, ...response.data });
        setLogModalDetail(null);
        setLogModalLoading(true);
        await loadRegisteredProducts();
        storeProductRegistrationApi.getRegisteredProduct(record.id).then((res) => {
          if (res.success && res.data) {
            setLogModalDetail(res.data as RegisteredProduct & { api_response_message?: string | null });
          }
        }).finally(() => setLogModalLoading(false));
      } else {
        message.warning('등록 결과를 확인해 주세요.');
        setLogModalRecord(response.data ? { ...record, ...response.data } : record);
        setLogModalDetail(null);
        await loadRegisteredProducts();
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || e?.message || '재등록 요청 중 오류가 발생했습니다.');
    } finally {
      setReregistering(false);
      setRegisteringIds((prev) => {
        const next = new Set(prev);
        next.delete(record.id);
        return next;
      });
    }
  };

  /** pending 상태에서 이미지 접근 불가·localhost 등으로 요청이 보류된 경우 */
  const isHoldReason = (errorMessage: string | null | undefined): boolean => {
    if (!errorMessage) return false;
    return (
      errorMessage.includes('보류') ||
      errorMessage.includes('PUBLIC_API_BASE_URL') ||
      errorMessage.includes('접근할 수 없습니다') ||
      errorMessage.includes('접근 불가')
    );
  };

  return (
    <PageLayout error={error} header={<PageHeader />}>
      <div className="store-product-registration-container">
        {/* 상단 통계 요약 카드 */}
        <div className="summary-section">
          <div className="summary-header">
            <Text strong style={{ fontSize: '16px' }}>등록 현황</Text>
            {statusFilter && (
              <Text type="secondary" style={{ fontSize: '13px' }}>
                {statusFilter === 'registered' ? '등록완료' : statusFilter === 'pending' ? '대기중' : '실패'} 필터 적용 중
              </Text>
            )}
          </div>
          <div className="summary-cards">
            <div
              className={`summary-card summary-card-clickable ${statusFilter === undefined ? 'summary-card-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => { setStatusFilter(undefined); setPage(1); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStatusFilter(undefined); setPage(1); } }}
            >
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>전체 등록</Text>
                <Tooltip title="클릭하면 전체 상품만 표시합니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value">{stats.total.toLocaleString('ko-KR')}개</div>
            </div>
            <div
              className={`summary-card summary-card-clickable ${statusFilter === 'registered' ? 'summary-card-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => { setStatusFilter('registered'); setPage(1); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStatusFilter('registered'); setPage(1); } }}
            >
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>등록완료</Text>
                <Tooltip title="클릭하면 등록완료 상품만 표시합니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#52c41a' }}>{stats.registered.toLocaleString('ko-KR')}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>등록가능</Text>
                <Tooltip title="상품 목록(/products) 기준, 아직 스토어에 등록되지 않은 상품 수 (스팸 제외, 자동등록 대상)">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#1890ff' }}>
                {registrableCount === null ? '-' : registrableCount.toLocaleString('ko-KR')}개
              </div>
            </div>
            <div
              className={`summary-card summary-card-clickable ${statusFilter === 'pending' ? 'summary-card-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => { setStatusFilter('pending'); setPage(1); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStatusFilter('pending'); setPage(1); } }}
            >
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>대기중</Text>
                <Tooltip title="클릭하면 대기중 상품만 표시합니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#faad14' }}>{stats.pending.toLocaleString('ko-KR')}개</div>
            </div>
            <div
              className={`summary-card summary-card-clickable ${statusFilter === 'failed' ? 'summary-card-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => { setStatusFilter('failed'); setPage(1); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStatusFilter('failed'); setPage(1); } }}
            >
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>실패</Text>
                <Tooltip title="클릭하면 실패 상품만 표시합니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#ff4d4f' }}>{stats.failed.toLocaleString('ko-KR')}개</div>
            </div>
          </div>
        </div>

        {/* 상품등록 목록 테이블 */}
        <TableActionBar>
        {/* 좌측: 스토어 필터 */}
        <div style={{ display: 'flex', gap: '8px', marginRight: 'auto', alignItems: 'center' }}>
          <TableSelect
            value={marketplaceSettingId?.toString() || ''}
            onChange={(value) => {
              setMarketplaceSettingId(value ? parseInt(value, 10) : undefined);
              setPage(1);
            }}
            options={marketplaceSettings.map((setting): TableSelectOption => ({
              value: setting.id,
              label: `${setting.marketplace_name} (${setting.marketplace_type})`
            }))}
            placeholder="전체 스토어"
          />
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

        {/* 우측: 도매꾹 설정 / 상품 자동등록 / 대기 상품 일괄 쿠팡등록 */}
        <Tooltip title={domeggookCredential?.has_password ? `도매꾹 로그인: ${domeggookCredential.username}` : '도매꾹 구매 자동화를 위한 로그인 계정 설정'}>
          <Button
            icon={<SettingOutlined />}
            onClick={() => setCredentialModalVisible(true)}
          >
            도매꾹 설정
          </Button>
        </Tooltip>
        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          onClick={() => {
            const firstId = marketplaceSettings[0]?.id;
            setSelectedMarketplaceId(firstId ?? undefined);
            setAutoRegisterModalVisible(true);
          }}
        >
          상품 자동등록
        </Button>
        <Button
          icon={<CheckCircleOutlined />}
          loading={bulkRegistering}
          disabled={bulkRegistering || (overallCounts.pending_registerable ?? overallCounts.pending ?? 0) < 1}
          onClick={handleBulkConfirmRegister}
        >
          대기 상품 일괄 쿠팡등록
          {(overallCounts.pending_registerable ?? overallCounts.pending) != null && (overallCounts.pending_registerable ?? overallCounts.pending) > 0 && (
            <span style={{ marginLeft: 4 }}>({overallCounts.pending_registerable ?? overallCounts.pending})</span>
          )}
        </Button>
        </TableActionBar>

        {/* 테이블 영역 - 무한 스크롤 */}
        <TableWrapper ref={tableWrapperRef} id="scrollableDiv">
          <InfiniteScroll
            dataLength={registeredProducts.length}
            next={fetchMoreData}
            hasMore={hasMore && !loading}
            scrollableTarget="scrollableDiv"
            loader={
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 20, gap: 8 }}>
                <Skeleton width="100%" height="40px" />
              </div>
            }
            endMessage={
              registeredProducts.length > 0 ? (
                <div style={{ textAlign: 'center', padding: 20, color: '#999', fontSize: 14 }}>
                  총 {registeredProducts.length.toLocaleString('ko-KR')}건을 모두 불러왔습니다.
                </div>
              ) : null
            }
          >
            <DataTable<RegisteredProduct>
              className="store-registered-products-grid"
              columns={columns}
              dataSource={registeredProducts}
              rowKey="id"
              loading={loading}
              denseRow={true}
              sort={{
                field: getSortField(),
                order: sortOrder,
                onChange: handleSort,
              }}
            />
          </InfiniteScroll>
        </TableWrapper>

        {/* 최상단 이동 버튼 */}
        <ScrollToTopButton onClick={scrollToTop} scrollContainerId="scrollableDiv" showAfter={200} />

        {/* 삭제 확인 모달 (state 기반, React 19 호환) */}
        <Modal
          title="상품 삭제"
          open={!!deleteConfirmRecord}
          onCancel={() => {
            console.log('[삭제버튼] 삭제 확인 모달 취소');
            setDeleteConfirmRecord(null);
          }}
          okText="삭제"
          okType="danger"
          cancelText="취소"
          confirmLoading={deletingId === deleteConfirmRecord?.id}
          onOk={() => {
            if (!deleteConfirmRecord) return;
            console.log('[삭제버튼] 삭제 확인 모달 onOk', { registeredProductId: deleteConfirmRecord.id });
            return runDeleteProduct(deleteConfirmRecord);
          }}
          centered
          width={480}
        >
          {deleteConfirmRecord && (
            <Typography.Paragraph style={{ marginBottom: 0 }}>
              &quot;{(deleteConfirmRecord.product_name || '').slice(0, 60)}{(deleteConfirmRecord.product_name?.length ?? 0) > 60 ? '…' : ''}&quot; 상품을 삭제하시겠습니까? 쿠팡 상품은 승인대기 상태가 아니고 옵션이 모두 판매중지된 경우에만 삭제 가능합니다.
            </Typography.Paragraph>
          )}
        </Modal>

        {/* 실패 사유만 표시 (api_request_message 없을 때) */}
        <Modal
          title="등록 실패 사유"
          open={!!failureOnlyModal}
          onCancel={() => setFailureOnlyModal(null)}
          footer={[
            <Button
              key="copy"
              icon={<CopyOutlined />}
              onClick={() => {
                if (!failureOnlyModal) return;
                const text = `[상품명]\n${failureOnlyModal.productName}\n\n[실패 사유]\n${failureOnlyModal.errorMessage}`;
                navigator.clipboard.writeText(text).then(
                  () => message.success('클립보드에 복사되었습니다.'),
                  () => message.error('복사에 실패했습니다.')
                );
              }}
            >
              복사
            </Button>,
            failureOnlyModal?.record && (
              <Button
                key="reregister"
                type="primary"
                icon={<ReloadOutlined />}
                loading={reregistering}
                onClick={async () => {
                  if (failureOnlyModal?.record) {
                    await handleReregisterOne(failureOnlyModal.record);
                    setFailureOnlyModal(null);
                  }
                }}
              >
                재등록
              </Button>
            ),
            <Button key="close" type="primary" onClick={() => setFailureOnlyModal(null)}>
              확인
            </Button>,
          ].filter(Boolean)}
          centered
          width={520}
        >
          {failureOnlyModal && (
            <>
              <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
                {failureOnlyModal.productName}
              </Typography.Text>
              <Typography.Paragraph
                style={{
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  marginBottom: 0,
                  color: 'rgba(0,0,0,0.85)',
                }}
              >
                {failureOnlyModal.errorMessage}
              </Typography.Paragraph>
            </>
          )}
        </Modal>

        {/* 도매꾹 로그인 계정 설정 모달 */}
        <Modal
          title="도매꾹 로그인 계정"
          open={credentialModalVisible}
          onCancel={() => {
            setCredentialModalVisible(false);
            setCredentialForm({ username: '', password: '' });
          }}
          onOk={handleSaveCredential}
          okText="저장"
          centered
          width={400}
          afterOpenChange={(open) => {
            if (open && domeggookCredential?.username) {
              setCredentialForm((p) => ({ ...p, username: domeggookCredential.username }));
            }
          }}
        >
          <p style={{ marginBottom: 12, color: '#666', fontSize: 13 }}>
            도매꾹 구매 자동화(구매하기)를 위해 로그인 계정을 설정해주세요.
          </p>
          <Form layout="vertical">
            <Form.Item label="아이디" required>
              <Input
                placeholder="도매꾹 아이디"
                value={credentialForm.username}
                onChange={(e) => setCredentialForm((p) => ({ ...p, username: e.target.value }))}
              />
            </Form.Item>
            <Form.Item label="비밀번호" required>
              <Input.Password
                placeholder="도매꾹 비밀번호"
                value={credentialForm.password}
                onChange={(e) => setCredentialForm((p) => ({ ...p, password: e.target.value }))}
              />
            </Form.Item>
          </Form>
        </Modal>

        {/* 구매 진행 로그 모달 */}
        <Modal
          title={purchaseLogSuccess ? '구매 진행 로그 (완료)' : '구매 진행 로그 (오류)'}
          open={purchaseLogModalVisible}
          onCancel={() => setPurchaseLogModalVisible(false)}
          footer={<Button type="primary" onClick={() => setPurchaseLogModalVisible(false)}>확인</Button>}
          centered
          width={480}
        >
          {purchaseLogs.length > 0 ? (
            <pre
              style={{
                margin: 0,
                padding: 12,
                background: '#f5f5f5',
                borderRadius: 6,
                fontSize: 13,
                maxHeight: 300,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {purchaseLogs.join('\n')}
            </pre>
          ) : (
            <Typography.Text type="secondary">로그 없음</Typography.Text>
          )}
        </Modal>

        {/* 승인반려 사유 모달 (판매/승인상태 '승인반려' 클릭 시) */}
        <Modal
          title="승인반려 사유"
          open={!!approvalRejectModal}
          onCancel={() => setApprovalRejectModal(null)}
          centered
          width={560}
          footer={
            approvalRejectModal
              ? [
                  <Button
                    key="copy"
                    onClick={() => {
                      const p = approvalRejectModal.product;
                      const lines = [
                        '[상품정보 (DB)]',
                        `등록상품 ID: ${p.id}`,
                        `원본 상품 ID: ${p.product_id}`,
                        `상품명: ${p.product_name ?? '-'}`,
                        `상품 URL: ${p.product_url ?? '-'}`,
                        `가격: ${p.price != null ? Number(p.price).toLocaleString() : '-'}`,
                        `마켓플레이스: ${p.marketplace_name ?? '-'}`,
                        `판매자 상품 ID: ${p.marketplace_product_id ?? '-'}`,
                        `등록일시: ${p.registered_at ? formatDate(p.registered_at) : '-'}`,
                        `생성일시: ${formatDate(p.created_at)}`,
                        '',
                        '[반려 사유]',
                        approvalRejectModal.comment || '반려 사유가 등록되지 않았습니다.',
                      ];
                      const text = lines.join('\n');
                      navigator.clipboard.writeText(text).then(
                        () => message.success('클립보드에 복사되었습니다.'),
                        () => message.error('복사에 실패했습니다.')
                      );
                    }}
                  >
                    내용 복사
                  </Button>,
                  <Button key="close" type="primary" onClick={() => setApprovalRejectModal(null)}>
                    닫기
                  </Button>,
                ]
              : undefined
          }
        >
          {approvalRejectModal && (
            <>
              <Descriptions
                size="small"
                column={1}
                bordered
                style={{ marginTop: 16, marginBottom: 16 }}
                labelStyle={{ width: 140, background: '#fafafa' }}
              >
                <Descriptions.Item label="등록상품 ID">{approvalRejectModal.product.id}</Descriptions.Item>
                <Descriptions.Item label="원본 상품 ID">{approvalRejectModal.product.product_id}</Descriptions.Item>
                <Descriptions.Item label="상품명">{approvalRejectModal.product.product_name ?? '-'}</Descriptions.Item>
                <Descriptions.Item label="상품 URL">
                  {approvalRejectModal.product.product_url ? (
                    <a href={approvalRejectModal.product.product_url} target="_blank" rel="noopener noreferrer" style={{ wordBreak: 'break-all' }}>
                      {approvalRejectModal.product.product_url}
                    </a>
                  ) : (
                    '-'
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="가격">{approvalRejectModal.product.price != null ? Number(approvalRejectModal.product.price).toLocaleString() : '-'}</Descriptions.Item>
                <Descriptions.Item label="마켓플레이스">{approvalRejectModal.product.marketplace_name ?? '-'}</Descriptions.Item>
                <Descriptions.Item label="판매자 상품 ID">{approvalRejectModal.product.marketplace_product_id ?? '-'}</Descriptions.Item>
                <Descriptions.Item label="등록일시">{approvalRejectModal.product.registered_at ? formatDate(approvalRejectModal.product.registered_at) : '-'}</Descriptions.Item>
                <Descriptions.Item label="생성일시">{formatDate(approvalRejectModal.product.created_at)}</Descriptions.Item>
              </Descriptions>
              <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>반려 사유</Typography.Text>
              <div
                style={{
                  padding: 12,
                  background: '#fafafa',
                  borderRadius: 8,
                  userSelect: 'text',
                  cursor: 'text',
                  minHeight: 60,
                }}
              >
                {approvalRejectModal.comment ? (
                  <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                    {approvalRejectModal.comment}
                  </Typography.Paragraph>
                ) : (
                  <Typography.Text type="secondary">반려 사유가 등록되지 않았습니다.</Typography.Text>
                )}
              </div>
            </>
          )}
        </Modal>

        {/* 등록 로그 모달 (성공/실패 클릭 시) */}
        <Modal
          title="등록 로그"
          open={logModalVisible}
          onCancel={() => {
            setLogModalVisible(false);
            setLogModalRecord(null);
            setLogModalDetail(null);
          }}
          footer={[
            <Button
              key="close"
              onClick={() => {
                setLogModalVisible(false);
                setLogModalRecord(null);
                setLogModalDetail(null);
              }}
            >
              닫기
            </Button>,
            (logModalRecord?.status === 'failed' || (logModalRecord?.status === 'pending' && logModalRecord && isHoldReason(logModalRecord.error_message))) && (
              <Button
                key="copy"
                icon={<CopyOutlined />}
                onClick={() => {
                  if (!logModalRecord) return;
                  const errMsg = logModalDetail?.error_message ?? logModalRecord.error_message ?? '';
                  const label = isHoldReason(logModalRecord.error_message) ? '보류 사유' : '반려 사유';
                  const text = `[상품명]\n${logModalRecord.product_name ?? '-'}\n\n[${label}]\n${errMsg || '(없음)'}`;
                  navigator.clipboard.writeText(text).then(
                    () => message.success('클립보드에 복사되었습니다.'),
                    () => message.error('복사에 실패했습니다.')
                  );
                }}
              >
                복사
              </Button>
            ),
            logModalRecord?.status === 'failed' && (
              <Button
                key="reregister"
                type="primary"
                icon={<ReloadOutlined />}
                loading={reregistering}
                onClick={() => logModalRecord && handleReregisterOne(logModalRecord)}
              >
                재등록
              </Button>
            ),
          ].filter(Boolean)}
          width={640}
          centered
        >
          {logModalRecord && (
            <>
              <div style={{ marginBottom: 12 }}>
                <Text type="secondary">상품명: </Text>
                <Text strong style={{ wordBreak: 'break-word' }}>{logModalRecord.product_name || '-'}</Text>
              </div>
              {((logModalRecord.status === 'failed') || (logModalRecord.status === 'pending' && isHoldReason(logModalRecord.error_message))) && (logModalRecord.error_message || logModalDetail?.error_message) && (
                <>
                  <div style={{ marginBottom: 6, fontSize: 13, fontWeight: 600, color: isHoldReason(logModalRecord.error_message) ? '#8c8c8c' : '#ff4d4f' }}>
                    {isHoldReason(logModalRecord.error_message) ? '보류 사유' : '반려 사유'}
                  </div>
                  <div
                    style={{
                      padding: 12,
                      marginBottom: 12,
                      background: isHoldReason(logModalRecord.error_message) ? '#fafafa' : '#fff2f0',
                      border: isHoldReason(logModalRecord.error_message) ? '1px solid #e8e8e8' : '1px solid #ffccc7',
                      borderRadius: 6,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      maxHeight: 200,
                      overflowY: 'auto',
                      fontSize: 13,
                    }}
                  >
                    {logModalDetail?.error_message ?? logModalRecord.error_message ?? (isHoldReason(logModalRecord.error_message) ? '보류 사유가 없습니다.' : '실패 사유가 없습니다.')}
                  </div>
                </>
              )}
              <div style={{ marginBottom: 4 }}>
                <Text type="secondary">API 응답:</Text>
              </div>
              {logModalLoading ? (
                <div style={{ padding: 24, textAlign: 'center' }}>
                  <Spin />
                </div>
              ) : (
                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    background: '#f5f5f5',
                    border: '1px solid #e8e8e8',
                    borderRadius: 6,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    maxHeight: 360,
                    overflow: 'auto',
                    fontSize: 12,
                  }}
                >
                  {logModalDetail?.api_response_message ?? logModalRecord?.api_response_message ?? '(응답 없음)'}
                </pre>
              )}
            </>
          )}
        </Modal>

        {/* 상품 상세보기 모달 */}
        <Modal
          title="상품 상세 정보"
          open={detailModalVisible}
          centered
          styles={{ body: { minHeight: 700 } }}
          onCancel={() => {
            setDetailModalVisible(false);
            setProductDetail(null);
            setSelectedProductId(null);
          }}
          width={1000}
          footer={[
            <Button key="close" onClick={() => {
              setDetailModalVisible(false);
              setProductDetail(null);
              setSelectedProductId(null);
            }}>
              닫기
            </Button>
          ]}
        >
          <Spin spinning={loadingDetail}>
            {productDetail ? (
              <div style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <Collapse
                  items={[
                    {
                      key: 'basic',
                      label: '기본 정보',
                      children: (
                        <Descriptions column={2} bordered size="small">
                          <Descriptions.Item label="등록상품ID">{productDetail.sellerProductId}</Descriptions.Item>
                          <Descriptions.Item label="상태">
                            <Tag color={productDetail.statusName === '승인완료' ? 'success' : 'default'}>
                              {productDetail.statusName}
                            </Tag>
                          </Descriptions.Item>
                          <Descriptions.Item label="판매자ID">{productDetail.vendorId}</Descriptions.Item>
                          <Descriptions.Item label="노출카테고리코드">{productDetail.displayCategoryCode}</Descriptions.Item>
                          <Descriptions.Item label="등록상품명" span={2}>{productDetail.sellerProductName}</Descriptions.Item>
                          <Descriptions.Item label="노출상품명" span={2}>{productDetail.displayProductName}</Descriptions.Item>
                          <Descriptions.Item label="브랜드">{productDetail.brand}</Descriptions.Item>
                          <Descriptions.Item label="제품명">{productDetail.generalProductName}</Descriptions.Item>
                          <Descriptions.Item label="상품군">{productDetail.productGroup}</Descriptions.Item>
                          <Descriptions.Item label="제조사">{productDetail.manufacture || '-'}</Descriptions.Item>
                          <Descriptions.Item label="판매시작일시">{productDetail.saleStartedAt}</Descriptions.Item>
                          <Descriptions.Item label="판매종료일시">{productDetail.saleEndedAt}</Descriptions.Item>
                        </Descriptions>
                      ),
                    },
                    {
                      key: 'delivery',
                      label: '배송 정보',
                      children: (
                        <Descriptions column={2} bordered size="small">
                          <Descriptions.Item label="배송방법">{productDetail.deliveryMethod}</Descriptions.Item>
                          <Descriptions.Item label="택배사 코드">{productDetail.deliveryCompanyCode || '-'}</Descriptions.Item>
                          <Descriptions.Item label="배송비종류">{productDetail.deliveryChargeType}</Descriptions.Item>
                          <Descriptions.Item label="기본배송비">{productDetail.deliveryCharge ? `${productDetail.deliveryCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
                          <Descriptions.Item label="조건부 무료배송 금액">{productDetail.freeShipOverAmount ? `${productDetail.freeShipOverAmount.toLocaleString()}원` : '-'}</Descriptions.Item>
                          <Descriptions.Item label="초도반품배송비">{productDetail.deliveryChargeOnReturn ? `${productDetail.deliveryChargeOnReturn.toLocaleString()}원` : '-'}</Descriptions.Item>
                          <Descriptions.Item label="도서산간 배송여부">{productDetail.remoteAreaDeliverable}</Descriptions.Item>
                          <Descriptions.Item label="묶음 배송여부">{productDetail.unionDeliveryType}</Descriptions.Item>
                          <Descriptions.Item label="출고지주소코드">{productDetail.outboundShippingPlaceCode || '-'}</Descriptions.Item>
                        </Descriptions>
                      ),
                    },
                    {
                      key: 'return',
                      label: '반품 정보',
                      children: (
                        <Descriptions column={2} bordered size="small">
                          <Descriptions.Item label="반품지센터코드">{productDetail.returnCenterCode || '-'}</Descriptions.Item>
                          <Descriptions.Item label="반품지담당자명">{productDetail.returnChargeName || '-'}</Descriptions.Item>
                          <Descriptions.Item label="반품지연락처">{productDetail.companyContactNumber || '-'}</Descriptions.Item>
                          <Descriptions.Item label="반품배송비">{productDetail.returnCharge ? `${productDetail.returnCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
                          <Descriptions.Item label="반품지주소" span={2}>{productDetail.returnAddress || '-'}</Descriptions.Item>
                          <Descriptions.Item label="반품지주소상세" span={2}>{productDetail.returnAddressDetail || '-'}</Descriptions.Item>
                        </Descriptions>
                      ),
                    },
                    {
                      key: 'items',
                      label: `옵션 목록 (${productDetail.items?.length || 0}개)`,
                      children: (
                        <div>
                          {productDetail.items?.map((item: any, index: number) => (
                            <Collapse
                              key={index}
                              style={{ marginBottom: 8 }}
                              items={[
                                {
                                  key: `item-${index}`,
                                  label: `${item.itemName || `옵션 ${index + 1}`} - ${item.salePrice?.toLocaleString()}원`,
                                  children: (
                                    <Descriptions column={2} bordered size="small">
                                      <Descriptions.Item label="업체상품옵션ID">{item.sellerProductItemId}</Descriptions.Item>
                                      <Descriptions.Item label="옵션ID">{item.vendorItemId || '-'}</Descriptions.Item>
                                      <Descriptions.Item label="옵션명">{item.itemName}</Descriptions.Item>
                                      <Descriptions.Item label="상품상태">{item.offerCondition}</Descriptions.Item>
                                      <Descriptions.Item label="할인율기준가">{item.originalPrice ? `${item.originalPrice.toLocaleString()}원` : '-'}</Descriptions.Item>
                                      <Descriptions.Item label="판매가격">{item.salePrice ? `${item.salePrice.toLocaleString()}원` : '-'}</Descriptions.Item>
                                      <Descriptions.Item label="판매가능수량">{item.maximumBuyCount}</Descriptions.Item>
                                      <Descriptions.Item label="인당 최대 구매 수량">{item.maximumBuyForPerson || '제한없음'}</Descriptions.Item>
                                      <Descriptions.Item label="기준출고일(일)">{item.outboundShippingTimeDay}일</Descriptions.Item>
                                      <Descriptions.Item label="19세이상">{item.adultOnly}</Descriptions.Item>
                                      <Descriptions.Item label="과세여부">{item.taxType}</Descriptions.Item>
                                      <Descriptions.Item label="병행수입여부">{item.parallelImported}</Descriptions.Item>
                                      <Descriptions.Item label="해외구매대행여부">{item.overseasPurchased}</Descriptions.Item>
                                      <Descriptions.Item label="판매자상품코드">{item.externalVendorSku || '-'}</Descriptions.Item>
                                      <Descriptions.Item label="바코드">{item.barcode || '-'}</Descriptions.Item>
                                      <Descriptions.Item label="모델번호">{item.modelNo || '-'}</Descriptions.Item>
                                    </Descriptions>
                                  ),
                                },
                              ]}
                            />
                          ))}
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            ) : !loadingDetail ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>
                상품 정보를 불러올 수 없습니다.
              </div>
            ) : null}
          </Spin>
        </Modal>

        {/* 자동등록 모달 */}
        <Modal
          title="상품 자동등록"
          open={autoRegisterModalVisible}
          centered
          onCancel={() => {
            if (!autoRegistering) {
              setAutoRegisterModalVisible(false);
              setSelectedMarketplaceId(undefined);
              setRegisterQuantity(1);
            }
          }}
          footer={[
            <Button
              key="cancel"
              onClick={() => {
                setAutoRegisterModalVisible(false);
                setSelectedMarketplaceId(undefined);
                setRegisterQuantity(1);
              }}
              disabled={autoRegistering}
            >
              취소
            </Button>,
            <Button
              key="register"
              type="primary"
              loading={autoRegistering}
              onClick={handleAutoRegister}
              disabled={
                !selectedMarketplaceId ||
                registerQuantity < 1 ||
                (autoRegisterAvailableCount != null && autoRegisterAvailableCount < 1)
              }
            >
              등록 시작
            </Button>,
          ]}
        >
          <div style={{ padding: '20px 0' }}>
            <div style={{ marginBottom: '16px' }}>
              <Text strong>마켓플레이스 선택:</Text>
              <Select
                style={{ width: '100%', marginTop: '8px' }}
                placeholder="마켓플레이스를 선택하세요"
                value={selectedMarketplaceId}
                onChange={(value) => setSelectedMarketplaceId(value)}
                disabled={autoRegistering}
                options={marketplaceSettings.map((setting) => ({
                  value: setting.id,
                  label: setting.marketplace_type,
                }))}
              />
            </div>
            <div>
              <Text strong>
                등록할 상품 수량
                {autoRegisterAvailableCount !== null && (
                  <Text type="secondary" style={{ fontWeight: 'normal', marginLeft: 4 }}>
                    (등록가능 {autoRegisterAvailableCount}개)
                  </Text>
                )}
              </Text>
              <InputNumber
                style={{ width: '100%', marginTop: '8px' }}
                min={1}
                max={autoRegisterAvailableCount != null ? Math.min(100, autoRegisterAvailableCount) : 100}
                value={registerQuantity}
                onChange={(value) => setRegisterQuantity(value || 1)}
                disabled={autoRegistering || (autoRegisterAvailableCount != null && autoRegisterAvailableCount < 1)}
              />
              <Text type="secondary" style={{ display: 'block', marginTop: '4px', fontSize: '12px' }}>
                /products 목록(미등록 상품)에서 랜덤으로 선택된 상품이 등록됩니다.
              </Text>
            </div>
          </div>
        </Modal>

        {/* 등록 가능한 상품 없음 알림 (자동등록 시) */}
        <Modal
          title="등록 가능한 상품 없음"
          open={noItemsAlertVisible}
          onOk={() => setNoItemsAlertVisible(false)}
          onCancel={() => setNoItemsAlertVisible(false)}
          cancelButtonProps={{ style: { display: 'none' } }}
          okText="확인"
          centered
        >
          <Text>등록가능한 아이템이 없습니다. 수집데이터를 확인하세요.</Text>
        </Modal>

        {/* 판매가 정책 적용 모달 - 로직 수정 가능 */}
        <Modal
          title={pendingPolicyAction === 'all' ? '전체 옵션 판매가 정책 적용' : `옵션 ${(pendingPolicyItemIndex ?? 0) + 1} 판매가 정책 적용`}
          open={pricingPolicyModalVisible}
          onCancel={() => {
            setPricingPolicyModalVisible(false);
            setPendingPolicyAction(null);
            setPendingPolicyItemIndex(-1);
          }}
          centered
          width={520}
          destroyOnHidden
        >
          <div style={{ padding: '8px 0' }}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>기준가(AS_Products.price+additional_price)로 판매가 계산. 아래 값을 수정할 수 있습니다.</Text>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><Text style={{ fontSize: 12 }}>마진율 (예: 0.2=20%)</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={0} max={1} step={0.05} value={pricingPolicyConfig.marginRate} onChange={(v) => setPricingPolicyConfig((prev) => ({ ...prev, marginRate: v ?? 0.2 }))} /></div>
              <div><Text style={{ fontSize: 12 }}>최소이익(원)</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={0} value={pricingPolicyConfig.minProfit} onChange={(v) => setPricingPolicyConfig((prev) => ({ ...prev, minProfit: v ?? 1000 }))} /></div>
              <div><Text style={{ fontSize: 12 }}>부대비용(원)</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={0} value={pricingPolicyConfig.otherCosts} onChange={(v) => setPricingPolicyConfig((prev) => ({ ...prev, otherCosts: v ?? 500 }))} /></div>
              <div><Text style={{ fontSize: 12 }}>배송비(원)</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={0} value={pricingPolicyConfig.shippingCost} onChange={(v) => setPricingPolicyConfig((prev) => ({ ...prev, shippingCost: v ?? 3000 }))} /></div>
              <div><Text style={{ fontSize: 12 }}>라운딩 단위(원)</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={1} value={pricingPolicyConfig.roundUnit} onChange={(v) => setPricingPolicyConfig((prev) => ({ ...prev, roundUnit: v ?? 100 }))} /></div>
              <div><Text style={{ fontSize: 12 }}>할인표시 원가 배율</Text><InputNumber style={{ width: '100%', marginTop: 4 }} min={1} max={2} step={0.1} value={1.2} disabled title="판매가×1.2 (고정)" /></div>
            </div>
            {(() => {
              const config = pricingPolicyConfig;
              const rows: { label: string; cost: number; res: ReturnType<typeof calculateSellingPrice>; disp: number }[] = [];
              if (pendingPolicyAction === 'item' && pendingPolicyItemIndex >= 0) {
                const cost = getCostForItemByOrigin(pendingPolicyItemIndex) ?? 0;
                if (cost > 0) {
                  const res = calculateSellingPrice(cost, config);
                  rows.push({ label: formData?.items?.[pendingPolicyItemIndex]?.itemName || `옵션 ${pendingPolicyItemIndex + 1}`, cost, res, disp: displayOriginalPrice(res.sellingPrice, config.roundUnit) });
                }
              } else if (pendingPolicyAction === 'all' && formData?.items?.length) {
                const base = productOriginFromDb?.price;
                const basePrice = base != null && base !== '' ? Number(base) || 0 : 0;
                const raw = productOriginFromDb?.option_info;
                const opts = typeof raw === 'string' ? (() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } })() : (Array.isArray(raw) ? raw : []);
                formData.items.forEach((item: any, i: number) => {
                  const addPrice = opts[i]?.additional_price != null ? Number(opts[i].additional_price) || 0 : 0;
                  const cost = basePrice + addPrice;
                  if (cost > 0) {
                    const res = calculateSellingPrice(cost, config);
                    rows.push({ label: item?.itemName || `옵션 ${i + 1}`, cost, res, disp: displayOriginalPrice(res.sellingPrice, config.roundUnit) });
                  }
                });
              }
              if (rows.length === 0) return null;
              return (
                <div style={{ marginTop: 16 }}>
                  <Text strong style={{ fontSize: 12 }}>적용될 계산 내역</Text>
                  <div style={{ marginTop: 8, maxHeight: 240, overflow: 'auto', border: '1px solid #f0f0f0', borderRadius: 8 }}>
                    <Table
                      size="small"
                      pagination={false}
                      dataSource={rows.map((r, idx) => ({ key: idx, ...r }))}
                      columns={[
                        { title: '옵션', dataIndex: 'label', key: 'label', width: 120, ellipsis: true, align: 'center', render: (t: string) => <Text style={{ fontSize: 12 }}>{t || '-'}</Text> },
                        { title: '공급가', dataIndex: 'cost', key: 'cost', width: 80, align: 'center', render: (v: number) => <Text style={{ fontSize: 12 }}>{v?.toLocaleString()}원</Text> },
                        { title: '판매가', key: 'sale', width: 160, align: 'center', render: (_: unknown, row: any) => (
                          <Text style={{ fontSize: 12 }}>
                            <span style={{ textDecoration: 'line-through', color: '#999', marginRight: 4 }}>{row?.disp?.toLocaleString()}원</span>
                            <span style={{ marginRight: 4 }}>→</span>
                            <span>{row?.res?.sellingPrice?.toLocaleString()}원</span>
                          </Text>
                        ) },
                        { title: '이익', key: 'profit', width: 70, align: 'center', render: (_: unknown, row: any) => <Text style={{ fontSize: 12 }}>{row?.res?.profit?.toLocaleString()}원</Text> },
                      ]}
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        </Modal>

        {/* API 요청 확인 및 수정 모달 */}
        <Modal
          title="쿠팡 상품 등록 정보 확인 및 수정"
          open={confirmModalVisible}
          onCancel={() => {
            if (!confirming) {
              setConfirmModalVisible(false);
              setPendingRegistrationId(null);
              setConfirmModalIsReregister(false);
              setConfirmModalErrorRecord(null);
              setSourceProductId(null);
              setApiRequestMessage(null);
              setEditedApiRequestMessage(null);
              setFormData(null);
              setOriginalFormData(null);
              setProductOriginFromDb(null);
              setShowJsonMode(false);
              setCategoryMeta(null);
              setCurrentMarketplaceSettingId(null);
            }
          }}
          centered
          width={1200}
          classNames={{ body: 'store-confirm-modal-body' }}
          styles={{ body: { minHeight: 700, height: 700 }, footer: { borderTop: '1px solid #f0f0f0', paddingTop: 16 } }}
          footer={[
            <Button
              key="mode"
              onClick={() => setShowJsonMode(!showJsonMode)}
              disabled={confirming}
            >
              {showJsonMode ? 'UI 모드' : 'JSON 모드'}
            </Button>,
            <Button
              key="reset"
              onClick={() => {
                const parsed = originalFormData ? JSON.parse(JSON.stringify(originalFormData)) : parseApiRequestMessage(apiRequestMessage || '');
                setFormData(parsed);
                setEditedApiRequestMessage(parsed ? JSON.stringify(parsed, null, 2) : apiRequestMessage);
                message.info('원본으로 복원되었습니다.');
              }}
              disabled={confirming || !originalFormData}
            >
              원본으로 복원
            </Button>,
            <Button
              key="cancel"
              onClick={() => {
                setConfirmModalVisible(false);
                setPendingRegistrationId(null);
                setConfirmModalIsReregister(false);
                setConfirmModalErrorRecord(null);
                setSourceProductId(null);
                setApiRequestMessage(null);
                setEditedApiRequestMessage(null);
                setFormData(null);
                setOriginalFormData(null);
                setProductOriginFromDb(null);
                setShowJsonMode(false);
                setCategoryMeta(null);
                setCurrentMarketplaceSettingId(null);
              }}
              disabled={confirming}
            >
              취소
            </Button>,
            <Button
              key="confirm"
              type="primary"
              loading={confirming}
              onClick={handleConfirmAndRegister}
              disabled={!pendingRegistrationId || !editedApiRequestMessage || (formDataConsistency && !formDataConsistency.valid)}
            >
              {confirmModalIsReregister ? '재등록' : '쿠팡에 등록'}
            </Button>,
          ]}
        >
          <div className="store-confirm-modal-body-inner" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', padding: '8px 0' }}>
            {showJsonMode ? (
              <div>
                <Text type="secondary" style={{ display: 'block', marginBottom: '8px', fontSize: '12px' }}>
                  * JSON 형식을 유지해야 합니다. 잘못된 형식은 API 호출 실패의 원인이 됩니다.
                </Text>
                <Input.TextArea
                  value={editedApiRequestMessage || ''}
                  onChange={(e) => {
                    setEditedApiRequestMessage(e.target.value);
                    const parsed = parseApiRequestMessage(e.target.value);
                    if (parsed) setFormData(parsed);
                  }}
                  disabled={confirming}
                  style={{ fontFamily: 'monospace', fontSize: '12px' }}
                  autoSize={{ minRows: 25, maxRows: 35 }}
                />
              </div>
            ) : formData && originalFormData ? (
              <>
                {/* 데이터 정합성 체크 */}
                <Card size="small" style={{ marginBottom: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      ...(!formDataConsistency.valid && { cursor: 'pointer' }),
                    }}
                    role={!formDataConsistency.valid ? 'button' : undefined}
                    onClick={() => {
                      if (!formDataConsistency.valid) {
                        const noticeErrorCount = formDataConsistency.errors.filter((e: string) => e.includes('고시 [')).length;
                        setConfirmTabKey(noticeErrorCount > 0 ? 'required' : 'basic');
                      }
                    }}
                  >
                    <span>데이터 정합성 체크</span>
                    <Tooltip title={formDataConsistency.valid ? '등록 가능' : `필수 항목 누락 (${formDataConsistency.errors.length}건) - 클릭하면 해당 탭으로 이동`}>
                      <span style={{ cursor: 'pointer' }}>
                        {formDataConsistency.valid ? (
                          <CheckCircleOutlined style={{ fontSize: 20, color: '#52c41a' }} />
                        ) : (
                          <img src="/icons/warning-integrity.svg" alt="필수 항목 누락" style={{ width: 28, height: 28 }} />
                        )}
                      </span>
                    </Tooltip>
                  </div>
                  {/* 쿠팡 조회 카테고리 추천 API 정보 (접기/펼치기, 기본 접힘) */}
                  {(categoryMeta || formData?.displayCategoryCode) && (
                    <Collapse
                      style={{ marginTop: 12, borderTop: '1px solid #f0f0f0' }}
                      defaultActiveKey={[]}
                      expandIconPosition="end"
                      items={[
                        {
                          key: 'coupang-category-api',
                          label: <Text type="secondary" style={{ fontSize: 12, fontWeight: 600 }}>쿠팡 조회 카테고리 추천 API 정보</Text>,
                          children: (
                            <div style={{ fontSize: 11 }}>
                              <div style={{ marginBottom: 6, fontWeight: 600, color: '#1890ff' }}>요청 본문</div>
                              <pre style={{ fontSize: 11, margin: 0, marginBottom: 12, padding: '8px 10px', background: '#f0f7ff', borderRadius: 4, overflow: 'auto', maxHeight: 120, whiteSpace: 'pre-wrap', wordBreak: 'break-word', border: '1px solid #d6e4ff' }}>
                                {JSON.stringify({ productName: formData?.sellerProductName ?? '-' }, null, 2)}
                              </pre>
                              <div style={{ marginBottom: 6, fontWeight: 600, color: '#52c41a' }}>응답 요약</div>
                              <pre style={{ fontSize: 11, margin: 0, padding: '8px 10px', background: '#fafafa', borderRadius: 4, overflow: 'auto', maxHeight: 200, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                {[
                                  `카테고리 코드: ${formData?.displayCategoryCode ?? categoryMeta?.displayItemCategoryCode ?? '-'}`,
                                  categoryMeta?.name ? `카테고리명: ${categoryMeta.name}` : null,
                                  '',
                                  '필수 고시정보 (선택된 카테고리 기준):',
                                  (() => {
                                    const noticeCats = categoryMeta?.noticeCategories ?? [];
                                    const nc = noticeCats[selectedNoticeCategoryIndex];
                                    if (!nc) return noticeCats.length === 0 ? '  (없음)' : '  선택된 카테고리 없음';
                                    const mandatory = (nc.noticeCategoryDetailNames ?? []).filter((d: any) => d.required === 'MANDATORY' || d.required === true);
                                    const names = mandatory.map((d: any) => d.noticeCategoryDetailName).join(', ');
                                    return names ? `  · [${nc.noticeCategoryName}] 필수: ${names}` : `  · [${nc.noticeCategoryName}] (필수 없음)`;
                                  })(),
                                ].filter(Boolean).join('\n')}
                              </pre>
                            </div>
                          ),
                        },
                      ]}
                    />
                  )}
                </Card>
                <div className="store-confirm-modal-tabs-wrapper" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <Tabs
                  activeKey={confirmTabKey}
                  onChange={(k) => { setConfirmTabKey(k || 'basic'); }}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}
                  items={[
                  {
                    key: 'basic',
                    label: (() => {
                      const basicErrorCount = formDataConsistency.errors.filter((e: string) =>
                        e.includes('sellerProductName') || e.includes('displayCategoryCode') || e.includes('items')
                      ).length;
                      return basicErrorCount > 0 ? (
                        <span>
                          기본 정보
                          <span style={{ color: '#ff4d4f', fontWeight: 600, marginLeft: 6 }}>[누락 {basicErrorCount}건]</span>
                        </span>
                      ) : '기본 정보';
                    })(),
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb ? JSON.stringify({
                              id: productOriginFromDb.id,
                              source_product_id: productOriginFromDb.source_product_id,
                              product_name: productOriginFromDb.product_name,
                              category: productOriginFromDb.category,
                              category_code: productOriginFromDb.category_code,
                              price: productOriginFromDb.price,
                              product_url: productOriginFromDb.product_url,
                              stock_quantity: productOriginFromDb.stock_quantity,
                              origin: productOriginFromDb.origin,
                              delivery_info: productOriginFromDb.delivery_info,
                              option_info: productOriginFromDb.option_info,
                              crawled_at: productOriginFromDb.crawled_at,
                            }, null, 2) : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                            <div><Text className="store-form-label-kr">등록상품명 <Text type="secondary" className="store-form-label-field">(sellerProductName)</Text></Text><Input value={formData?.sellerProductName || ''} onChange={(e) => updateFormField(['sellerProductName'], e.target.value)} disabled={confirming} placeholder="발주서용 상품명" style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">노출상품명 <Text type="secondary" className="store-form-label-field">(displayProductName)</Text></Text><Input value={formData.displayProductName || ''} onChange={(e) => updateFormField(['displayProductName'], e.target.value)} disabled={confirming} placeholder="쿠팡 노출용 상품명" style={{ marginTop: 4 }} /></div>
                            <div>
                              <Text className="store-form-label-kr">브랜드 <Text type="secondary" className="store-form-label-field">(brand)</Text> <Text type="secondary" style={{ fontSize: '10px' }}>(등록·노출·제품명·제조사와 동일 유지)</Text></Text>
                              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                                <Input
                                  value={formData.brand || ''}
                                  onChange={(e) => updateFormField(['brand'], e.target.value)}
                                  onBlur={(e) => {
                                    const newBrand = (e.target.value || '').trim();
                                    if (!newBrand || !formData) return;
                                    const oldBrand = formData.brand ?? '';
                                    if (newBrand === oldBrand) return;
                                    const applied = applyBrandToProductNames(
                                      newBrand,
                                      removeBrandFromName(formData.sellerProductName ?? '', oldBrand),
                                      removeBrandFromName(formData.displayProductName ?? '', oldBrand),
                                      removeBrandFromName(formData.generalProductName ?? '', oldBrand)
                                    );
                                    const newData = JSON.parse(JSON.stringify(formData || {}));
                                    newData.brand = newBrand;
                                    newData.manufacture = newBrand;
                                    newData.sellerProductName = applied.sellerProductName;
                                    newData.displayProductName = applied.displayProductName;
                                    newData.generalProductName = applied.generalProductName;
                                    if (newData.notices?.length) {
                                      for (const n of newData.notices) {
                                        const dn = (n.noticeCategoryDetailName || '').toString();
                                        if (dn.includes('제조자') || dn.includes('제조사') || dn.includes('수입자')) n.content = newBrand;
                                      }
                                      for (const it of newData.items || []) it.notices = newData.notices;
                                    }
                                    setFormData(newData);
                                    setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
                                  }}
                                  disabled={confirming}
                                  placeholder="임의 입력 가능 (예: 자체브랜드)"
                                  style={{ flex: 1 }}
                                />
                                <Button
                                  className="store-brand-change-btn"
                                  onClick={() => {
                                    const generated = generateBrandByCategory({
                                      categoryName: categoryMeta?.name,
                                      displayCategoryCode: formData?.displayCategoryCode,
                                      productGroup: formData?.productGroup,
                                      sellerProductName: formData?.sellerProductName,
                                    });
                                    const oldBrand = formData?.brand ?? '';
                                    const applied = applyBrandToProductNames(
                                      generated,
                                      removeBrandFromName(formData?.sellerProductName ?? '', oldBrand),
                                      removeBrandFromName(formData?.displayProductName ?? '', oldBrand),
                                      removeBrandFromName(formData?.generalProductName ?? '', oldBrand)
                                    );
                                    const newData = JSON.parse(JSON.stringify(formData || {}));
                                    newData.brand = generated;
                                    newData.manufacture = generated;
                                    newData.sellerProductName = applied.sellerProductName;
                                    newData.displayProductName = applied.displayProductName;
                                    newData.generalProductName = applied.generalProductName;
                                    setFormData(newData);
                                    setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
                                    message.success(`브랜드 변경: "${generated}" (등록·노출·제품명 반영)`);
                                  }}
                                  disabled={confirming}
                                >
                                  브랜드 변경
                                </Button>
                              </div>
                            </div>
                            <div><Text className="store-form-label-kr">제품명 <Text type="secondary" className="store-form-label-field">(generalProductName)</Text></Text><Input value={formData.generalProductName || ''} onChange={(e) => updateFormField(['generalProductName'], e.target.value)} disabled={confirming} placeholder="옵션 제외 상품명" style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">상품군 <Text type="secondary" className="store-form-label-field">(productGroup)</Text></Text><Input value={formData.productGroup || ''} onChange={(e) => updateFormField(['productGroup'], e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">카테고리코드(쿠팡) <Text type="secondary" className="store-form-label-field">(displayCategoryCode)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={formData.displayCategoryCode || 0} onChange={(v) => updateFormField(['displayCategoryCode'], v)} disabled={confirming} title="원본은 A(AS_Products)의 category_code" /></div>
                            <div><Text className="store-form-label-kr">판매시작 <Text type="secondary" className="store-form-label-field">(saleStartedAt)</Text></Text><DatePicker format="YYYY-MM-DD" value={formData.saleStartedAt ? dayjs(formData.saleStartedAt.slice(0, 10)) : null} onChange={(_, dateStr) => updateFormField(['saleStartedAt'], dateStr ? `${dateStr}T00:00:00` : '')} disabled={confirming} placeholder="년월일 선택" style={{ width: '100%', marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">판매종료 <Text type="secondary" className="store-form-label-field">(saleEndedAt)</Text></Text><DatePicker format="YYYY-MM-DD" value={formData.saleEndedAt ? dayjs(formData.saleEndedAt.slice(0, 10)) : null} onChange={(_, dateStr) => updateFormField(['saleEndedAt'], dateStr ? `${dateStr}T23:59:59` : '')} disabled={confirming} placeholder="년월일 선택" style={{ width: '100%', marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">업체ID <Text type="secondary" className="store-form-label-field">(vendorId)</Text></Text><Input value={formData.vendorId || ''} onChange={(e) => updateFormField(['vendorId'], e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">업체사용자ID <Text type="secondary" className="store-form-label-field">(vendorUserId)</Text></Text><Input value={formData.vendorUserId || ''} onChange={(e) => updateFormField(['vendorUserId'], e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">승인요청 <Text type="secondary" className="store-form-label-field">(requested)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.requested ?? false} onChange={(v) => updateFormField(['requested'], v)} disabled={confirming} options={[{ value: false, label: 'false (임시저장)' }, { value: true, label: 'true (승인요청)' }]} /></div>
                            <div><Text className="store-form-label-kr">제조사 <Text type="secondary" className="store-form-label-field">(manufacture)</Text></Text><Input value={formData.manufacture ?? formData?.brand ?? ''} onChange={(e) => {
                              const v = e.target.value;
                              const newData = JSON.parse(JSON.stringify(formData || {}));
                              newData.manufacture = v;
                              newData.brand = v;
                              setFormData(newData);
                              setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
                            }} onBlur={(e) => {
                              const v = (e.target.value || '').trim();
                              if (!v || !formData) return;
                              const newData = JSON.parse(JSON.stringify(formData || {}));
                              newData.manufacture = v;
                              newData.brand = v;
                              const oldBrand = formData.brand ?? '';
                              if (v !== oldBrand) {
                                const applied = applyBrandToProductNames(v, removeBrandFromName(formData.sellerProductName ?? '', oldBrand), removeBrandFromName(formData.displayProductName ?? '', oldBrand), removeBrandFromName(formData.generalProductName ?? '', oldBrand));
                                newData.sellerProductName = applied.sellerProductName;
                                newData.displayProductName = applied.displayProductName;
                                newData.generalProductName = applied.generalProductName;
                              }
                              if (newData.notices?.length) {
                                for (const n of newData.notices) {
                                  const dn = (n.noticeCategoryDetailName || '').toString();
                                  if (dn.includes('제조자') || dn.includes('제조사') || dn.includes('수입자')) n.content = v;
                                }
                                for (const it of newData.items || []) it.notices = newData.notices;
                              }
                              if (newData.items?.length) {
                                for (const it of newData.items) {
                                  const c0 = it.contents?.[0]?.contentDetails?.[0]?.content || '';
                                  if (c0 && (c0.includes('제조사') || c0.includes('제조자'))) {
                                    const replaced = c0
                                      .replace(/(제조사\s*[:\s]*)[^<\n]+/gi, `$1${v}`)
                                      .replace(/(제조자\s*[:\s]*)[^<\n]+/gi, `$1${v}`)
                                      .replace(/(제조판매업자\s*[:\s]*)[^<\n]+/gi, `$1${v}`);
                                    if (!it.contents) it.contents = [{ contentsType: 'TEXT', contentDetails: [{ content: '', detailType: 'TEXT' }] }];
                                    if (!it.contents[0].contentDetails) it.contents[0].contentDetails = [{ content: '', detailType: 'TEXT' }];
                                    it.contents[0].contentDetails[0] = { ...it.contents[0].contentDetails[0], content: replaced };
                                  }
                                }
                              }
                              setFormData(newData);
                              setEditedApiRequestMessage(JSON.stringify(newData, null, 2));
                            }} disabled={confirming} placeholder="brand와 동일 (상세설명 제조사와 일치)" style={{ marginTop: 4 }} /></div>
                            <div><Text className="store-form-label-kr">번들구분 <Text type="secondary" className="store-form-label-field">(bundleInfo.bundleType)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.bundleInfo?.bundleType || 'SINGLE'} onChange={(v) => updateFormField(['bundleInfo'], v ? { bundleType: v } : undefined)} disabled={confirming} options={[{ value: 'SINGLE', label: '단일구성 (SINGLE)' }, { value: 'AB', label: '혼합구성 (AB)' }]} /></div>
                            <div style={{ gridColumn: '1 / -1' }}><Text className="store-form-label-kr">주문제작 안내 <Text type="secondary" className="store-form-label-field">(extraInfoMessage)</Text></Text><Input.TextArea value={formData.extraInfoMessage || ''} onChange={(e) => updateFormField(['extraInfoMessage'], e.target.value)} disabled={confirming} placeholder="배송방법이 주문제작일 때 고객 안내 메시지 (700자 제한)" rows={2} style={{ marginTop: 4 }} /></div>
                          </div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'delivery',
                    label: '배송 정보',
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb?.delivery_info != null
                              ? (typeof productOriginFromDb.delivery_info === 'string'
                                ? productOriginFromDb.delivery_info
                                : JSON.stringify(productOriginFromDb.delivery_info, null, 2))
                              : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                            <div style={{ gridColumn: '1 / -1' }}>
                              <Text className="store-form-label-kr">출고지 <Text type="secondary" className="store-form-label-field">(outboundShippingPlaceCode)</Text></Text>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                                <Select
                                  style={{ flex: 1, minWidth: 0 }}
                                  placeholder="출고지 선택"
                                  allowClear
                                  value={formData.outboundShippingPlaceCode != null && formData.outboundShippingPlaceCode !== '' ? Number(formData.outboundShippingPlaceCode) : '__none__'}
                                  onChange={(v) => updateFormField(['outboundShippingPlaceCode'], v == null || v === '' || v === '__none__' ? '' : v)}
                                  disabled={confirming}
                                  loading={outboundLoading}
                                  optionLabelProp="label"
                                  options={(() => {
                                    const listOptions = outboundShippingCenters
                                      .map((c: any) => {
                                        const code = c.outboundShippingPlaceCode ?? c.outbound_shipping_place_code ?? c.code;
                                        const name = c.shippingPlaceName ?? c.placeName ?? c.place_name ?? c.name ?? '-';
                                        const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                        const firstAddr = addrs[0];
                                        const addrStr = firstAddr
                                          ? [firstAddr.returnAddress ?? firstAddr.address, firstAddr.returnAddressDetail ?? firstAddr.addressDetail].filter(Boolean).join(' ')
                                          : '';
                                        const label = addrStr ? `${name} (${code}) - ${addrStr}` : `${name} (${code})`;
                                        return code != null && code !== '' ? { value: Number(code), label } : null;
                                      })
                                      .filter(Boolean) as { value: number; label: string }[];
                                    const currentCode = formData.outboundShippingPlaceCode != null && formData.outboundShippingPlaceCode !== '' ? Number(formData.outboundShippingPlaceCode) : null;
                                    const hasCurrentInList = currentCode != null && listOptions.some((o) => o.value === currentCode);
                                    const currentOption = currentCode != null && !hasCurrentInList
                                      ? [{ value: currentCode, label: `저장된 출고지 (${currentCode})` }]
                                      : [];
                                    return [
                                      { value: '__none__', label: '선택 안 함' },
                                      ...currentOption,
                                      ...listOptions,
                                    ];
                                  })()}
                                />
                                <Tooltip title={outboundManageExpanded ? '출고지 관리 축소' : '출고지 관리 확장'}>
                                  <Button
                                    type="default"
                                    size="middle"
                                    icon={outboundManageExpanded ? <UpOutlined /> : <DownOutlined />}
                                    onClick={() => setOutboundManageExpanded((v) => !v)}
                                    style={{ flexShrink: 0, height: 32 }}
                                    aria-label={outboundManageExpanded ? '축소' : '확장'}
                                  />
                                </Tooltip>
                              </div>
                            </div>
                            {outboundManageExpanded && (
                            <Card
                              size="small"
                              className="outbound-manage-card"
                              style={{ marginTop: 6, marginBottom: 24, gridColumn: '1 / -1', border: 'none', boxShadow: 'none' }}
                              styles={{ body: { padding: 0, fontSize: 12 } }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                                <Text type="secondary">총 {outboundShippingCenters.length}개</Text>
                                <Button
                                  size="small"
                                  type="primary"
                                  icon={<PlusOutlined />}
                                  onClick={() => { setOutboundModalMode('add'); setOutboundForm({ place_name: '', place_addresses: [{ zipCode: '', address: '', addressDetail: '' }], phone_number1: '', phone_number2: '', country_type: 'DOMESTIC', remote_area_deliverable: 'N' }); setOutboundEditItem(null); setOutboundModalVisible(true); }}
                                  disabled={confirming || !currentMarketplaceSettingId}
                                >
                                  출고지 추가
                                </Button>
                              </div>
                              <Spin spinning={outboundLoading}>
                                {outboundShippingCenters.length === 0 && !outboundLoading ? (
                                  <Text type="secondary">출고지가 없습니다. 추가 버튼으로 쿠팡 API를 통해 등록하세요.</Text>
                                ) : (
                                  <Table
                                    size="small"
                                    rowKey={(c: any) => String(c.outboundShippingPlaceCode ?? c.outbound_shipping_place_code ?? c.code ?? c.placeName ?? Math.random())}
                                    dataSource={outboundShippingCenters}
                                    pagination={false}
                                    scroll={{ y: 320 }}
                                    columns={[
                                      {
                                        title: '주소지코드',
                                        key: 'outboundShippingPlaceCode',
                                        width: 110,
                                        align: 'center',
                                        render: (_: any, c: any) => {
                                          const code = c.outboundShippingPlaceCode ?? c.outbound_shipping_place_code ?? c.code ?? '-';
                                          return <EllipsisCell text={String(code)} />;
                                        },
                                      },
                                      { title: '구분', key: 'type', width: 80, align: 'center', render: () => '출고지' },
                                      {
                                        title: '주소',
                                        key: 'address',
                                        ellipsis: true,
                                        render: (_: any, c: any) => {
                                          const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                          const first = addrs[0];
                                          if (!first) return '-';
                                          const base = first.returnAddress ?? first.address ?? '';
                                          const detail = first.returnAddressDetail ?? first.addressDetail ?? '';
                                          const text = base ? (detail ? `${base} ${detail}` : base) : '-';
                                          return <EllipsisCell text={text} />;
                                        },
                                      },
                                      {
                                        title: '수정',
                                        key: 'actions',
                                        width: 80,
                                        align: 'center',
                                        render: (_: any, c: any) => {
                                          const name = c.shippingPlaceName ?? c.placeName ?? c.place_name ?? c.name ?? '-';
                                          const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                          return (
                                            <span style={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap' }}>
                                              <Button
                                                type="link"
                                                size="small"
                                                style={{ padding: 0 }}
                                                onClick={() => {
                                                  setOutboundModalMode('edit');
                                                  setOutboundEditItem(c);
                                                  setOutboundForm({
                                                    place_name: name,
                                                    place_addresses: addrs.length ? addrs.map((a: any) => ({
                                                      zipCode: a.returnZipCode ?? a.zipCode ?? a.zip_code ?? a.postalCode ?? '',
                                                      address: a.returnAddress ?? a.address ?? '',
                                                      addressDetail: a.returnAddressDetail ?? a.addressDetail ?? a.address_detail ?? '',
                                                    })) : [{ zipCode: '', address: '', addressDetail: '' }],
                                                    phone_number1: c.phoneNumber1 ?? c.phone_number1 ?? c.phoneNumber ?? c.contactNumber ?? c.contact_number ?? addrs[0]?.companyContactNumber ?? addrs[0]?.company_contact_number ?? '',
                                                    phone_number2: c.phoneNumber2 ?? c.phone_number2 ?? c.additionalPhoneNumber ?? c.additional_phone_number ?? '',
                                                    country_type: 'DOMESTIC',
                                                    remote_area_deliverable: 'N',
                                                  });
                                                  setOutboundModalVisible(true);
                                                }}
                                                disabled={confirming}
                                              >
                                                수정
                                              </Button>
                                            </span>
                                          );
                                        },
                                      },
                                    ]}
                                  />
                                )}
                              </Spin>
                            </Card>
                            )}
                            <div><Text className="store-form-label-kr">배송방법 <Text type="secondary" className="store-form-label-field">(deliveryMethod)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.deliveryMethod || 'SEQUENCIAL'} onChange={(v) => updateFormField(['deliveryMethod'], v)} disabled={confirming} options={[{ value: 'SEQUENCIAL', label: '일반배송' }, { value: 'COLD_FRESH', label: '신선냉동' }, { value: 'MAKE_ORDER', label: '주문제작' }, { value: 'AGENT_BUY', label: '구매대행' }, { value: 'VENDOR_DIRECT', label: '업체직송' }]} /></div>
                            <div><Text className="store-form-label-kr">택배사 <Text type="secondary" className="store-form-label-field">(deliveryCompanyCode)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.deliveryCompanyCode || 'KGB'} onChange={(v) => updateFormField(['deliveryCompanyCode'], v)} disabled={confirming} options={Object.entries(deliveryCompanies).map(([code, name]) => ({ value: code, label: `${name} (${code})` })).sort((a, b) => a.label.localeCompare(b.label, 'ko'))} showSearch optionFilterProp="label" placeholder="택배사 선택" /></div>
                            <div><Text className="store-form-label-kr">배송비종류 <Text type="secondary" className="store-form-label-field">(deliveryChargeType)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.deliveryChargeType || 'FREE'} onChange={(v) => updateFormField(['deliveryChargeType'], v)} disabled={confirming} options={[{ value: 'FREE', label: '무료배송' }, { value: 'NOT_FREE', label: '유료배송' }, { value: 'CHARGE_RECEIVED', label: '착불' }, { value: 'CONDITIONAL_FREE', label: '조건부 무료' }]} /></div>
                            <div><Text className="store-form-label-kr">기본배송비 <Text type="secondary" className="store-form-label-field">(deliveryCharge)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={formData.deliveryCharge || 0} onChange={(v) => updateFormField(['deliveryCharge'], v)} disabled={confirming} formatter={(v: any) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                            <div><Text className="store-form-label-kr">조건부무료금액 <Text type="secondary" className="store-form-label-field">(freeShipOverAmount)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={formData.freeShipOverAmount || 0} onChange={(v) => updateFormField(['freeShipOverAmount'], v)} disabled={confirming} formatter={(v: any) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                            <div><Text className="store-form-label-kr">묶음배송 <Text type="secondary" className="store-form-label-field">(unionDeliveryType)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.unionDeliveryType || 'UNION_DELIVERY'} onChange={(v) => updateFormField(['unionDeliveryType'], v)} disabled={confirming} options={[{ value: 'UNION_DELIVERY', label: '묶음 가능' }, { value: 'NOT_UNION_DELIVERY', label: '묶음 불가' }]} /></div>
                            <div><Text className="store-form-label-kr">도서산간 <Text type="secondary" className="store-form-label-field">(remoteAreaDeliverable)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={formData.remoteAreaDeliverable || 'N'} onChange={(v) => updateFormField(['remoteAreaDeliverable'], v)} disabled={confirming} options={[{ value: 'Y', label: '가능' }, { value: 'N', label: '불가' }]} /></div>
                          </div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'return',
                    label: '반품 정보',
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb?.delivery_info != null
                              ? (typeof productOriginFromDb.delivery_info === 'string'
                                ? productOriginFromDb.delivery_info
                                : JSON.stringify(productOriginFromDb.delivery_info, null, 2))
                              : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                            <div style={{ gridColumn: '1 / -1' }}>
                              <Text className="store-form-label-kr">반품센터 <Text type="secondary" className="store-form-label-field">(returnCenterCode)</Text></Text>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                              <Select
                                style={{ flex: 1, minWidth: 0 }}
                                value={formData.returnCenterCode != null && formData.returnCenterCode !== '' ? String(formData.returnCenterCode) : undefined}
                                onChange={(v) => {
                                  const code = v == null || v === '' ? '' : String(v);
                                  updateFormField(['returnCenterCode'], code);
                                  if (code) {
                                    const c = returnShippingCenters.find((r: any) => String(r.returnCenterCode ?? r.return_center_code ?? r.code) === code);
                                    if (c) {
                                      const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                      const first = addrs[0];
                                      setFormData((prev: any) => ({
                                        ...prev,
                                        returnCenterCode: code,
                                        returnChargeName: prev.returnChargeName || (c.shippingPlaceName ?? c.shipping_place_name ?? c.name ?? ''),
                                        companyContactNumber: prev.companyContactNumber || (first?.companyContactNumber ?? first?.company_contact_number ?? ''),
                                        returnZipCode: prev.returnZipCode || (first?.returnZipCode ?? first?.zipCode ?? ''),
                                        returnAddress: prev.returnAddress || (first?.returnAddress ?? first?.address ?? ''),
                                        returnAddressDetail: prev.returnAddressDetail || (first?.returnAddressDetail ?? first?.addressDetail ?? ''),
                                      }));
                                      setEditedApiRequestMessage((prev) => {
                                        try {
                                          const obj = prev ? JSON.parse(prev) : {};
                                          obj.returnCenterCode = code;
                                          obj.returnChargeName = obj.returnChargeName || (c.shippingPlaceName ?? c.shipping_place_name ?? c.name ?? '');
                                          obj.companyContactNumber = obj.companyContactNumber || (first?.companyContactNumber ?? first?.company_contact_number ?? '');
                                          obj.returnZipCode = obj.returnZipCode || (first?.returnZipCode ?? first?.zipCode ?? '');
                                          obj.returnAddress = obj.returnAddress || (first?.returnAddress ?? first?.address ?? '');
                                          obj.returnAddressDetail = obj.returnAddressDetail || (first?.returnAddressDetail ?? first?.addressDetail ?? '');
                                          return JSON.stringify(obj, null, 2);
                                        } catch { return prev; }
                                      });
                                    }
                                  }
                                }}
                                disabled={confirming}
                                loading={returnLoading}
                                placeholder="반품지 선택"
                                allowClear
                                showSearch
                                optionFilterProp="label"
                                optionLabelProp="label"
                                options={(() => {
                                  const listOptions = returnShippingCenters.map((c: any) => {
                                    const code = String(c.returnCenterCode ?? c.return_center_code ?? c.code ?? '');
                                    const name = c.shippingPlaceName ?? c.shipping_place_name ?? c.name ?? '-';
                                    const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                    const first = addrs[0];
                                    const addrStr = first ? [first.returnAddress ?? first.address, first.returnAddressDetail ?? first.addressDetail].filter(Boolean).join(' ') : '';
                                    const label = addrStr ? `${name} (${code}) - ${addrStr}` : `${name} (${code})`;
                                    return code ? { value: code, label } : null;
                                  }).filter(Boolean) as { value: string; label: string }[];
                                  const currentCode = formData.returnCenterCode != null && formData.returnCenterCode !== '' ? String(formData.returnCenterCode) : null;
                                  const hasCurrentInList = currentCode && listOptions.some((o) => o.value === currentCode);
                                  const currentOption = currentCode && !hasCurrentInList ? [{ value: currentCode, label: `저장된 반품지 (${currentCode})` }] : [];
                                  return [{ value: '', label: '선택 안 함' }, ...currentOption, ...listOptions];
                                })()}
                              />
                              <Tooltip title={returnManageExpanded ? '반품지 관리 축소' : '반품지 관리 확장'}>
                                <Button type="default" size="middle" icon={returnManageExpanded ? <UpOutlined /> : <DownOutlined />} onClick={() => setReturnManageExpanded((v) => !v)} style={{ flexShrink: 0, height: 32 }} aria-label={returnManageExpanded ? '축소' : '확장'} />
                              </Tooltip>
                              </div>
                            </div>
                            {returnManageExpanded && (
                              <Card size="small" className="return-manage-card" style={{ marginTop: 6, marginBottom: 24, gridColumn: '1 / -1', border: 'none', boxShadow: 'none' }} styles={{ body: { padding: 0, fontSize: 12 } }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                                  <Text type="secondary">총 {returnShippingCenters.length}개</Text>
                                  <Tooltip title={!currentMarketplaceSettingId ? '확인 모달에서 상품을 불러온 후 반품 정보 탭에서 사용 가능합니다.' : confirming ? '처리 중입니다.' : undefined}>
                                    <span>
                                      <Button
                                        size="small"
                                        type="primary"
                                        icon={<PlusOutlined />}
                                        onClick={() => {
                                          if (confirming || !currentMarketplaceSettingId) return;
                                          setReturnModalMode('add');
                                          setReturnForm({ shipping_place_name: '', place_addresses: [{ zipCode: '', address: '', addressDetail: '' }], phone_number1: '', phone_number2: '', usable: true, return_charge: 2500 });
                                          setReturnEditItem(null);
                                          setReturnModalVisible(true);
                                        }}
                                        disabled={confirming || !currentMarketplaceSettingId}
                                      >
                                        반품지 추가
                                      </Button>
                                    </span>
                                  </Tooltip>
                                </div>
                                <Spin spinning={returnLoading}>
                                  {returnShippingCenters.length === 0 && !returnLoading ? (
                                    <Text type="secondary">반품지가 없습니다. 쿠팡 Wing에서 반품지를 등록한 후 새로고침하세요.</Text>
                                  ) : (
                                    <Table
                                      size="small"
                                      rowKey={(c: any) => String(c.returnCenterCode ?? c.return_center_code ?? c.code ?? Math.random())}
                                      dataSource={returnShippingCenters}
                                      pagination={false}
                                      scroll={{ y: 320 }}
                                      columns={[
                                        {
                                          title: '반품지코드',
                                          key: 'returnCenterCode',
                                          width: 110,
                                          align: 'center',
                                          render: (_: any, c: any) => {
                                            const code = c.returnCenterCode ?? c.return_center_code ?? c.code ?? '-';
                                            return <EllipsisCell text={String(code)} />;
                                          },
                                        },
                                        { title: '구분', key: 'type', width: 80, align: 'center', render: () => '반품지' },
                                        { title: '택배사', key: 'deliver', width: 100, ellipsis: true, render: (_: any, c: any) => <EllipsisCell text={c.deliverName ?? c.deliver_name ?? c.deliverCode ?? '-'} /> },
                                        {
                                          title: '주소',
                                          key: 'address',
                                          ellipsis: true,
                                          render: (_: any, c: any) => {
                                            const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                            const first = addrs[0];
                                            if (!first) return '-';
                                            const base = first.returnAddress ?? first.address ?? '';
                                            const detail = first.returnAddressDetail ?? first.addressDetail ?? '';
                                            return <EllipsisCell text={base ? (detail ? `${base} ${detail}` : base) : '-'} />;
                                          },
                                        },
                                        {
                                          title: '수정',
                                          key: 'actions',
                                          width: 80,
                                          align: 'center',
                                          render: (_: any, c: any) => (
                                            <Button
                                              type="link"
                                              size="small"
                                              style={{ padding: 0 }}
                                              onClick={() => {
                                                setReturnModalMode('edit');
                                                setReturnEditItem(c);
                                                const addrs = c.placeAddresses ?? c.place_addresses ?? [];
                                                const first = addrs[0];
                                                setReturnForm({
                                                  shipping_place_name: c.shippingPlaceName ?? c.shipping_place_name ?? c.name ?? '',
                                                  place_addresses: addrs.length ? addrs.map((a: any) => ({ zipCode: a.returnZipCode ?? a.zipCode ?? '', address: a.returnAddress ?? a.address ?? '', addressDetail: a.returnAddressDetail ?? a.addressDetail ?? '' })) : [{ zipCode: '', address: '', addressDetail: '' }],
                                                  phone_number1: first?.companyContactNumber ?? first?.company_contact_number ?? c.phoneNumber ?? '',
                                                  phone_number2: first?.phoneNumber2 ?? first?.phone_number2 ?? '',
                                                  usable: c.usable !== false,
                                                  return_charge: 2500,
                                                });
                                                setReturnModalVisible(true);
                                              }}
                                              disabled={confirming}
                                            >
                                              수정
                                            </Button>
                                          ),
                                        },
                                      ]}
                                    />
                                  )}
                                </Spin>
                              </Card>
                            )}
                            <div><Text className="store-form-label-kr">반품배송비 <Text type="secondary" className="store-form-label-field">(returnCharge)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={formData.returnCharge || 0} onChange={(v) => updateFormField(['returnCharge'], v)} disabled={confirming} formatter={(v: any) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                            <div><Text className="store-form-label-kr">초도반품비 <Text type="secondary" className="store-form-label-field">(deliveryChargeOnReturn)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={formData.deliveryChargeOnReturn || 0} onChange={(v) => updateFormField(['deliveryChargeOnReturn'], v)} disabled={confirming} formatter={(v: any) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                            <div style={{ gridColumn: '1 / -1' }}>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                * 고객사유로 인한 반품 시, 왕복 반품/배송비는 <span style={{ color: '#000' }}>초도배송비 + 반품배송비</span>의 합계인{' '}
                                <span style={{ color: '#ff4d4f', fontWeight: 600 }}>{((formData.deliveryChargeOnReturn ?? 0) + (formData.returnCharge ?? 0)).toLocaleString()}원</span>
                                이 청구됩니다.
                              </Text>
                            </div>
                          </div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'items',
                    label: `옵션/가격 (${formData.items?.length || 0}개)`,
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb != null
                              ? JSON.stringify(
                                  {
                                    sourceProductId: productOriginFromDb.source_product_id ?? sourceProductId ?? null,
                                    price: productOriginFromDb.price != null ? productOriginFromDb.price : undefined,
                                    items: productOriginFromDb?.option_info != null
                                      ? (typeof productOriginFromDb.option_info === 'string'
                                        ? (() => { try { const v = JSON.parse(productOriginFromDb.option_info); return Array.isArray(v) ? v : []; } catch { return []; } })()
                                        : (Array.isArray(productOriginFromDb.option_info) ? productOriginFromDb.option_info : []))
                                      : [],
                                  },
                                  null,
                                  2
                                )
                              : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                          <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <Text strong>옵션 <span style={{ color: '#ff4d4f' }}>{formData.items?.length ?? 0}</span>개</Text>
                            <Button type="primary" size="small" icon={<CalculatorOutlined />} onClick={openPricingPolicyModalForAll} disabled={confirming}>전체 옵션 판매가 정책 적용</Button>
                          </div>
                          <Collapse
                            className="store-option-price-collapse"
                            defaultActiveKey={['0']}
                            style={{ marginBottom: 0 }}
                            expandIconPosition="end"
                            styles={{ header: { display: 'flex', alignItems: 'center' } }}
                            items={formData.items?.map((item: any, index: number) => ({
                              key: String(index),
                              label: (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                                  <div><Text strong ellipsis style={{ maxWidth: 320 }}>{item?.itemName?.trim() || `items[${index}]`}</Text></div>
                                  <div style={{ borderTop: '1px solid #f0f0f0', margin: '2px 0' }} />
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                    <span style={{ color: '#999' }}>
                                      {item?.originalPrice != null && item?.salePrice != null ? (
                                        <><span style={{ textDecoration: 'line-through' }}>{Number(item.originalPrice).toLocaleString()}원</span> → </>
                                      ) : null}
                                      {item?.salePrice != null && <Text>{Number(item.salePrice).toLocaleString()}원</Text>}
                                    </span>
                                    {item?.maximumBuyCount != null && <Text type="secondary">재고 {Number(item.maximumBuyCount).toLocaleString()}</Text>}
                                    {item?.outboundShippingTimeDay != null && <Text type="secondary">출고 {item.outboundShippingTimeDay}일</Text>}
                                  </div>
                                </div>
                              ),
                              children: (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                                  <div style={{ gridColumn: '1 / -1' }}><Text className="store-form-label-kr">옵션명 <Text type="secondary" className="store-form-label-field">(itemName)</Text></Text><Input value={item.itemName || ''} onChange={(e) => updateItemField(index, 'itemName', e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                                  <div><div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}><Text className="store-form-label-kr">할인전가 <Text type="secondary" className="store-form-label-field">(originalPrice)</Text></Text><Tooltip title="정책 적용 시 판매가+20%로 자동설정 (할인표시용)"><QuestionCircleOutlined style={{ fontSize: '12px', color: '#8c8c8c', cursor: 'help' }} /></Tooltip></div><InputNumber style={{ width: '100%' }} value={item.originalPrice || 0} onChange={(v) => updateItemField(index, 'originalPrice', v)} disabled={confirming} formatter={(value: any) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                                  <div><Text className="store-form-label-kr">판매가 <Text type="secondary" className="store-form-label-field">(salePrice)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.salePrice || 0} onChange={(v) => updateItemField(index, 'salePrice', v)} disabled={confirming} formatter={(value: any) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} /></div>
                                  <div style={{ display: 'flex', alignItems: 'flex-end' }}><Tooltip title="원가 기준 판매가 계산 (무료배송 포함)"><Button size="small" icon={<CalculatorOutlined />} onClick={() => openPricingPolicyModalForItem(index)} disabled={confirming}>정책 적용</Button></Tooltip></div>
                                  <div><Text className="store-form-label-kr">재고 <Text type="secondary" className="store-form-label-field">(maximumBuyCount)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.maximumBuyCount || 0} onChange={(v) => updateItemField(index, 'maximumBuyCount', v)} disabled={confirming} /></div>
                                  <div><span style={{ whiteSpace: 'nowrap' }}><Text className="store-form-label-kr">인당제한 </Text><Text type="secondary" className="store-form-label-field">(maximumBuyForPerson)</Text></span><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.maximumBuyForPerson ?? 0} onChange={(v) => updateItemField(index, 'maximumBuyForPerson', v)} disabled={confirming} placeholder="0=제한없음" /></div>
                                  <div><span style={{ whiteSpace: 'nowrap' }}><Text className="store-form-label-kr">인당제한기간 </Text><Text type="secondary" className="store-form-label-field">(maximumBuyForPersonPeriod)</Text></span><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.maximumBuyForPersonPeriod ?? 1} onChange={(v) => updateItemField(index, 'maximumBuyForPersonPeriod', v)} disabled={confirming} min={1} placeholder="1=제한없음" /></div>
                                  <div><span style={{ whiteSpace: 'nowrap' }}><Text className="store-form-label-kr">출고일 </Text><Text type="secondary" className="store-form-label-field">(outboundShippingTimeDay)</Text></span><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.outboundShippingTimeDay || 1} onChange={(v) => updateItemField(index, 'outboundShippingTimeDay', v)} disabled={confirming} min={1} /></div>
                                  <div><Text className="store-form-label-kr">단위수량 <Text type="secondary" className="store-form-label-field">(unitCount)</Text></Text><InputNumber style={{ width: '100%', marginTop: 4 }} value={item.unitCount ?? 1} onChange={(v) => updateItemField(index, 'unitCount', v)} disabled={confirming} min={0} placeholder="0=개당가격 미표시" /></div>
                                  <div><Text className="store-form-label-kr">과세 <Text type="secondary" className="store-form-label-field">(taxType)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={item.taxType || 'TAX'} onChange={(v) => updateItemField(index, 'taxType', v)} disabled={confirming} options={[{ value: 'TAX', label: '과세' }, { value: 'FREE', label: '면세' }]} /></div>
                                  <div><Text className="store-form-label-kr">성인 <Text type="secondary" className="store-form-label-field">(adultOnly)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={(item.adultOnly === 'ADULT_ONLY' || item.adultOnly === 'Y') ? 'ADULT_ONLY' : 'EVERYONE'} onChange={(v) => updateItemField(index, 'adultOnly', v)} disabled={confirming} options={[{ value: 'EVERYONE', label: '전연령 (EVERYONE)' }, { value: 'ADULT_ONLY', label: '19세이상 (ADULT_ONLY)' }]} /></div>
                                  <div><Text className="store-form-label-kr">병행수입 <Text type="secondary" className="store-form-label-field">(parallelImported)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={(item.parallelImported === 'PARALLEL_IMPORTED' || item.parallelImported === 'Y') ? 'PARALLEL_IMPORTED' : 'NOT_PARALLEL_IMPORTED'} onChange={(v) => updateItemField(index, 'parallelImported', v)} disabled={confirming} options={[{ value: 'NOT_PARALLEL_IMPORTED', label: '아님 (NOT_PARALLEL_IMPORTED)' }, { value: 'PARALLEL_IMPORTED', label: '병행수입 (PARALLEL_IMPORTED)' }]} /></div>
                                  <div><Text className="store-form-label-kr">해외구매대행 <Text type="secondary" className="store-form-label-field">(overseasPurchased)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={(item.overseasPurchased === 'OVERSEAS_PURCHASED' || item.overseasPurchased === 'Y') ? 'OVERSEAS_PURCHASED' : 'NOT_OVERSEAS_PURCHASED'} onChange={(v) => updateItemField(index, 'overseasPurchased', v)} disabled={confirming} options={[{ value: 'NOT_OVERSEAS_PURCHASED', label: '아님 (NOT_OVERSEAS_PURCHASED)' }, { value: 'OVERSEAS_PURCHASED', label: '구매대행 (OVERSEAS_PURCHASED)' }]} /></div>
                                  <div><Text className="store-form-label-kr">PCC필수 <Text type="secondary" className="store-form-label-field">(pccNeeded)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={item.pccNeeded === true} onChange={(v) => updateItemField(index, 'pccNeeded', v)} disabled={confirming} options={[{ value: false, label: 'false (비필수)' }, { value: true, label: 'true (필수, 구매대행 시 필수)' }]} /></div>
                                  <div><Text className="store-form-label-kr">판매자상품코드 <Text type="secondary" className="store-form-label-field">(externalVendorSku)</Text></Text><Input value={item.externalVendorSku || ''} onChange={(e) => updateItemField(index, 'externalVendorSku', e.target.value)} disabled={confirming} placeholder="업체고유 item 코드 (발주서 조회에 포함)" style={{ marginTop: 4 }} /></div>
                                  <div><Text className="store-form-label-kr">바코드 <Text type="secondary" className="store-form-label-field">(barcode)</Text></Text><Input value={item.barcode || ''} onChange={(e) => updateItemField(index, 'barcode', e.target.value)} disabled={confirming} placeholder="표준상품코드 (없으면 아래 바코드없음 체크)" style={{ marginTop: 4 }} /></div>
                                  <div><Text className="store-form-label-kr">바코드없음 <Text type="secondary" className="store-form-label-field">(emptyBarcode)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={item.emptyBarcode === true} onChange={(v) => updateItemField(index, 'emptyBarcode', v)} disabled={confirming} options={[{ value: false, label: 'false' }, { value: true, label: 'true (바코드 없음)' }]} /></div>
                                  <div><Text className="store-form-label-kr">바코드없음사유 <Text type="secondary" className="store-form-label-field">(emptyBarcodeReason)</Text></Text><Input value={item.emptyBarcodeReason || ''} onChange={(e) => updateItemField(index, 'emptyBarcodeReason', e.target.value)} disabled={confirming} placeholder="바코드 없을 때 사유 (100자)" maxLength={100} style={{ marginTop: 4 }} /></div>
                                  <div><Text className="store-form-label-kr">모델번호 <Text type="secondary" className="store-form-label-field">(modelNo)</Text></Text><Input value={item.modelNo || ''} onChange={(e) => updateItemField(index, 'modelNo', e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                                  <div><Text className="store-form-label-kr">상품상태 <Text type="secondary" className="store-form-label-field">(offerCondition)</Text></Text><Select style={{ width: '100%', marginTop: 4 }} value={item.offerCondition || 'NEW'} onChange={(v) => updateItemField(index, 'offerCondition', v)} disabled={confirming} options={[{ value: 'NEW', label: '새상품 (NEW)' }, { value: 'REFURBISHED', label: '리퍼' }, { value: 'USED_BEST', label: '중고(최상)' }, { value: 'USED_GOOD', label: '중고(상)' }, { value: 'USED_NORMAL', label: '중고(중)' }]} /></div>
                                  <div style={{ gridColumn: '1 / -1' }}><Text className="store-form-label-kr">중고상품 상세설명 <Text type="secondary" className="store-form-label-field">(offerDescription)</Text></Text><Input.TextArea value={item.offerDescription || ''} onChange={(e) => updateItemField(index, 'offerDescription', e.target.value)} disabled={confirming} placeholder="offerCondition이 중고일 때 필수 (700자)" rows={2} maxLength={700} style={{ marginTop: 4 }} /></div>
                                  {/* 상품 이미지 (images) */}
                                  <div style={{ gridColumn: '1 / -1', marginTop: 8, borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
                                    <Text className="store-form-label-kr">상품 이미지 <Text type="secondary" className="store-form-label-field">(images)</Text></Text>
                                    <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>쿠팡 규격: 대표·기타 이미지 최대 10MB, 최소 500×500px, 최대 5000×5000px</Text>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                                      {(item.images || []).map((img: any, imgIdx: number) => (
                                        <div key={imgIdx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                          <div style={{ width: 80, height: 80, border: '1px solid #d9d9d9', borderRadius: 4, overflow: 'hidden', background: '#fafafa' }}>
                                            {(img.vendorPath || img.cdnPath) ? (
                                              <img src={img.vendorPath || img.cdnPath} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                            ) : (
                                              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#999' }}>미리보기</div>
                                            )}
                                          </div>
                                          <Input
                                            size="small"
                                            value={img.vendorPath || img.cdnPath || ''}
                                            onChange={(e) => {
                                              const imgs = [...(item.images || [])];
                                              if (!imgs[imgIdx]) imgs[imgIdx] = { imageOrder: imgIdx, imageType: imgIdx === 0 ? 'REPRESENTATION' : 'DETAIL', vendorPath: '' };
                                              imgs[imgIdx] = { ...imgs[imgIdx], vendorPath: e.target.value };
                                              updateItemField(index, 'images', imgs);
                                            }}
                                            disabled={confirming}
                                            placeholder="http:// 이미지 URL"
                                            style={{ width: 180 }}
                                          />
                                          <Text type="secondary" style={{ fontSize: 10 }}>{img.imageType === 'REPRESENTATION' ? '대표' : '상세'}</Text>
                                        </div>
                                      ))}
                                      {(!item.images || item.images.length === 0) && (
                                        <div style={{ padding: 12, background: '#fafafa', borderRadius: 4, color: '#999', fontSize: 12 }}>이미지 없음 (백엔드에서 원본 상품 ImageUrls/ProductImageUrl로 채움)</div>
                                      )}
                                    </div>
                                  </div>
                                  {/* 상세설명 (contents) */}
                                  <div style={{ gridColumn: '1 / -1', marginTop: 8, borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
                                    <Text className="store-form-label-kr">상세설명 <Text type="secondary" className="store-form-label-field">(contents)</Text></Text>
                                    <Input.TextArea
                                      value={(() => {
                                        const c0 = item.contents?.[0];
                                        const d0 = c0?.contentDetails?.[0];
                                        return d0?.content ?? '';
                                      })()}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        const contents = item.contents && item.contents.length > 0 ? [...item.contents] : [{ contentsType: 'TEXT', contentDetails: [{ content: '', detailType: 'TEXT' }] }];
                                        if (!contents[0].contentDetails) contents[0].contentDetails = [{ content: '', detailType: 'TEXT' }];
                                        contents[0].contentDetails[0] = { ...contents[0].contentDetails[0], content: val };
                                        updateItemField(index, 'contents', contents);
                                      }}
                                      disabled={confirming}
                                      placeholder="상품 상세 HTML (도매꾹 ProductInfo 기반)"
                                      rows={4}
                                      style={{ marginTop: 4, fontFamily: 'monospace', fontSize: 12 }}
                                    />
                                  </div>
                                  {/* 상품주요정보 (notices) - 옵션별 */}
                                  {item.notices && item.notices.length > 0 && (
                                    <div style={{ gridColumn: '1 / -1', marginTop: 8, borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
                                      <Text className="store-form-label-kr">상품주요정보 <Text type="secondary" className="store-form-label-field">(notices)</Text> {item.notices.length}건</Text>
                                      <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                        {item.notices.slice(0, 6).map((n: any, ni: number) => (
                                          <Tag key={ni} color="blue">{n.noticeCategoryDetailName}: {String(n.content || '').slice(0, 20)}{(n.content?.length || 0) > 20 ? '...' : ''}</Tag>
                                        ))}
                                        {item.notices.length > 6 && <Tag>외 {item.notices.length - 6}건</Tag>}
                                      </div>
                                      <Text type="secondary" style={{ fontSize: 11, marginTop: 4, display: 'block' }}>전체 편집은 필수항목 탭에서</Text>
                                    </div>
                                  )}
                                </div>
                              ),
                            })) ?? []}
                          />
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'service',
                    label: 'A/S 정보',
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb?.product_info != null
                              ? (typeof productOriginFromDb.product_info === 'string'
                                ? productOriginFromDb.product_info
                                : JSON.stringify(productOriginFromDb.product_info, null, 2))
                              : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                          <div style={{ marginBottom: 12 }}><Text className="store-form-label-kr">A/S안내 <Text type="secondary" className="store-form-label-field">(afterServiceInformation)</Text></Text><Input.TextArea value={formData.afterServiceInformation || ''} onChange={(e) => updateFormField(['afterServiceInformation'], e.target.value)} disabled={confirming} rows={2} style={{ marginTop: 4 }} /></div>
                          <div><Text className="store-form-label-kr">연락처 <Text type="secondary" className="store-form-label-field">(afterServiceContactNumber)</Text></Text><Input value={formData.afterServiceContactNumber || ''} onChange={(e) => updateFormField(['afterServiceContactNumber'], e.target.value)} disabled={confirming} style={{ marginTop: 4 }} /></div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'required',
                    label: (() => {
                      // 선택된 고시정보 카테고리 기준으로 항목수·누락건수 표시 (셀렉트박스 변경 시 갱신)
                      const noticeCats = categoryMeta?.noticeCategories ?? [];
                      const nc = noticeCats[selectedNoticeCategoryIndex];
                      const selectedMandatoryCount = nc
                        ? (nc.noticeCategoryDetailNames?.filter((d: any) => d.required === 'MANDATORY' || d.required === true)?.length ?? 0)
                        : 0;
                      const noticeErrorCount = formDataConsistency.errors.filter((e: string) => e.includes('고시 [')).length;
                      const baseLabel = loadingCategoryMeta
                        ? '필수항목 (로딩...)'
                        : nc ? `필수항목 (고시 ${selectedMandatoryCount}개)` : '필수항목';
                      return noticeErrorCount > 0 ? (
                        <span>
                          {baseLabel}
                          <span style={{ color: '#ff4d4f', fontWeight: 600, marginLeft: 6 }}>[누락 {noticeErrorCount}건]</span>
                        </span>
                      ) : baseLabel;
                    })(),
                    children: (
                      <div style={DIFF_COL_STYLE_FULL}>
                        <div style={DIFF_BORDER}>
                          <div style={DIFF_HEADER_A}>A (원본 · AS_Products 테이블)</div>
                          <pre className="store-diff-a-pre" style={{ fontSize: 12, flex: 1, minHeight: 0, margin: 0, background: '#fafafa', borderRadius: 4, userSelect: 'text', WebkitUserSelect: 'text' }}>
                            {productOriginFromDb ? JSON.stringify(expandJsonStringFields(productOriginFromDb), null, 2) : ''}
                          </pre>
                        </div>
                        <div style={DIFF_B_COL}>
                        {loadingCategoryMeta ? (
                          <div style={{ textAlign: 'center', padding: 40 }}><Spin tip="카테고리 메타 정보 조회 중..." /></div>
                        ) : !categoryMeta ? (
                          <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                            <Text type="secondary">카테고리 메타 정보가 없습니다. 카테고리 코드를 확인해주세요.</Text>
                            <div style={{ marginTop: 12 }}>
                              <Button
                                size="small"
                                onClick={async () => {
                                  const categoryCode = formData?.displayCategoryCode;
                                  const productName = formData?.sellerProductName;
                                  if (currentMarketplaceSettingId) {
                                    setLoadingCategoryMeta(true);
                                    try {
                                      const response = await storeProductRegistrationApi.getCategoryMeta(
                                        categoryCode || 0, 
                                        currentMarketplaceSettingId,
                                        productName
                                      );
                                      if (response.success && response.data?.data) {
                                        setCategoryMeta(response.data.data);
                                        // 백엔드에서 추천된 카테고리 코드가 있으면 업데이트
                                        const newCategoryCode = (response as any).displayCategoryCode || response.data?.displayCategoryCode;
                                        if (newCategoryCode && newCategoryCode !== categoryCode) {
                                          // formData 업데이트 (함수형 업데이트로 최신 상태 참조)
                                          setFormData((prevFormData: any) => {
                                            if (prevFormData) {
                                              const updatedFormData = { ...prevFormData, displayCategoryCode: newCategoryCode };
                                              // apiRequestMessage와 editedApiRequestMessage도 업데이트
                                              const updatedApiRequestMessage = JSON.stringify(updatedFormData, null, 2);
                                              setApiRequestMessage(updatedApiRequestMessage);
                                              setEditedApiRequestMessage(updatedApiRequestMessage);
                                              return updatedFormData;
                                            }
                                            return prevFormData;
                                          });
                                        }
                                      }
                                    } catch (e) {
                                      console.error(e);
                                    } finally {
                                      setLoadingCategoryMeta(false);
                                    }
                                  }
                                }}
                              >
                                메타정보 다시 조회
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ minWidth: 0, overflowY: 'auto' }}>
                              {/* 고시정보 입력 - 셀렉트박스로 선택 후 해당 항목만 입력 */}
                              {categoryMeta.noticeCategories?.length > 0 && (
                                <div style={{ marginBottom: 16 }}>
                                  <Text strong className="store-form-label-kr">고시정보 <Text type="secondary" className="store-form-label-field">(notices)</Text></Text>
                                  <Select
                                    value={selectedNoticeCategoryIndex}
                                    onChange={(v) => setSelectedNoticeCategoryIndex(v ?? 0)}
                                    size="small"
                                    style={{ width: 200, marginTop: 8, marginBottom: 12 }}
                                    options={categoryMeta.noticeCategories.map((notice: any, nIdx: number) => ({
                                      value: nIdx,
                                      label: `${notice.noticeCategoryName}`,
                                    }))}
                                  />
                                  {(() => {
                                    const notice = categoryMeta.noticeCategories[selectedNoticeCategoryIndex];
                                    const nIdx = selectedNoticeCategoryIndex;
                                    if (!notice) return null;
                                    return (
                                      <div style={{ padding: '8px 0' }}>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 8 }}>
                                          {notice.noticeCategoryDetailNames?.map((detail: any, dIdx: number) => {
                                            let foundNotice = formData.notices?.find((n: any) =>
                                              n.noticeCategoryName === notice.noticeCategoryName &&
                                              n.noticeCategoryDetailName === detail.noticeCategoryDetailName
                                            );
                                            if (!foundNotice) {
                                              foundNotice = formData.notices?.find((n: any) =>
                                                n.noticeCategoryDetailName === detail.noticeCategoryDetailName
                                              );
                                            }
                                            const inputValue = foundNotice?.content != null ? String(foundNotice.content) : '';
                                            const isRequired = detail.required === 'MANDATORY' || detail.required === true;
                                            const inputKey = `notice-${nIdx}-${dIdx}-${notice.noticeCategoryName}-${detail.noticeCategoryDetailName}`;
                                            return (
                                              <div key={dIdx} style={{ marginBottom: 4 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                                  <Text type="secondary" style={{ fontSize: 11 }}>{detail.noticeCategoryDetailName}</Text>
                                                  {isRequired ? <Tag color="red" style={{ fontSize: 10, fontWeight: 'bold', margin: 0, padding: '2px 8px', height: '20px', lineHeight: '18px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap' }}>필수</Tag> : null}
                                                </div>
                                                <NoticeInput
                                                  inputKey={inputKey}
                                                  value={inputValue}
                                                  detailName={detail.noticeCategoryDetailName}
                                                  noticeCategoryName={notice.noticeCategoryName}
                                                  nIdx={nIdx}
                                                  dIdx={dIdx}
                                                  formData={formData}
                                                  setFormData={setFormData}
                                                  setEditedApiRequestMessage={setEditedApiRequestMessage}
                                                  confirming={confirming}
                                                  placeholder={detail.noticeCategoryDetailName}
                                                />
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                        )}
                        </div>
                      </div>
                    ),
                  },
                  ...(confirmModalIsReregister && confirmModalErrorRecord ? [{
                    key: 'errorlog',
                    label: '에러로그',
                    children: (
                      <div style={{ padding: 16 }}>
                        {(confirmModalErrorRecord.error_message || confirmModalErrorRecord.api_response_message) && (
                          <>
                            {confirmModalErrorRecord.error_message && (
                              <>
                                <div style={{ marginBottom: 8, fontSize: 13, fontWeight: 600, color: isHoldReason(confirmModalErrorRecord.error_message) ? '#8c8c8c' : '#ff4d4f' }}>
                                  {isHoldReason(confirmModalErrorRecord.error_message) ? '보류 사유' : '반려 사유'}
                                </div>
                                <pre
                                  style={{
                                    padding: 12,
                                    marginBottom: 16,
                                    background: isHoldReason(confirmModalErrorRecord.error_message) ? '#fafafa' : '#fff2f0',
                                    border: isHoldReason(confirmModalErrorRecord.error_message) ? '1px solid #e8e8e8' : '1px solid #ffccc7',
                                    borderRadius: 6,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                    maxHeight: 200,
                                    overflowY: 'auto',
                                    fontSize: 13,
                                  }}
                                >
                                  {confirmModalErrorRecord.error_message}
                                </pre>
                              </>
                            )}
                            <div style={{ marginBottom: 8, fontSize: 13, fontWeight: 600 }}>API 응답</div>
                            <pre
                              style={{
                                margin: 0,
                                padding: 12,
                                background: '#f5f5f5',
                                border: '1px solid #e8e8e8',
                                borderRadius: 6,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                                maxHeight: 360,
                                overflow: 'auto',
                                fontSize: 12,
                              }}
                            >
                              {confirmModalErrorRecord.api_response_message ?? '(응답 없음)'}
                            </pre>
                          </>
                        )}
                        {!confirmModalErrorRecord.error_message && !confirmModalErrorRecord.api_response_message && (
                          <Text type="secondary">에러 로그가 없습니다.</Text>
                        )}
                      </div>
                    ),
                  }] : []),
                ]}
              />
                </div>
              </>
            ) : (
              <Spin>데이터를 불러오는 중...</Spin>
            )}
            {editedApiRequestMessage !== apiRequestMessage && (
              <div style={{ marginTop: '12px', padding: '8px', backgroundColor: '#fff7e6', borderRadius: '4px' }}>
                <Text type="warning" style={{ fontSize: '12px' }}>
                  * 정보가 수정되었습니다. 수정된 내용으로 쿠팡에 등록됩니다.
                </Text>
              </div>
            )}
          </div>
        </Modal>
      {/* 출고지/반품지 모달 — 최상위에 두어 포탈 중첩 방지 */}
      <Modal
        title={outboundModalMode === 'add' ? '출고지 추가' : '주소지 수정'}
        open={outboundModalVisible}
        centered
        getContainer={() => document.body}
        zIndex={1200}
        onCancel={() => setOutboundModalVisible(false)}
        onOk={async () => {
          const DBG = (msg: string, data?: unknown) => console.log('[출고지모달]', msg, data !== undefined ? data : '');
          DBG('onOk 호출', { mode: outboundModalMode, currentMarketplaceSettingId, hasEditItem: !!outboundEditItem });
          if (!currentMarketplaceSettingId) {
            DBG('조기 return: 마켓플레이스 미선택');
            message.warning('마켓플레이스 설정을 선택해주세요.');
            return;
          }
          setOutboundSubmitting(true);
          try {
            const place_addresses = outboundForm.place_addresses.map(a => ({ zipCode: a.zipCode ?? '', address: a.address, addressDetail: a.addressDetail ?? '' }));
            DBG('place_addresses', place_addresses);
            if (outboundModalMode === 'add') {
              if (!outboundForm.place_name?.trim() || !outboundForm.phone_number1?.trim() || !place_addresses[0]?.address?.trim()) {
                DBG('조기 return: 추가 모드 필수값 부족', { place_name: !!outboundForm.place_name?.trim(), phone: !!outboundForm.phone_number1?.trim(), address: !!place_addresses[0]?.address?.trim() });
                message.warning('주소지명, 전화번호, 주소를 입력하세요.');
                return;
              }
              DBG('출고지 추가 API 호출');
              await storeProductRegistrationApi.createOutboundShippingCenter({ marketplace_setting_id: currentMarketplaceSettingId, place_name: outboundForm.place_name.trim(), place_addresses, phone_number1: outboundForm.phone_number1.trim(), phone_number2: outboundForm.phone_number2?.trim() || undefined });
              DBG('출고지 추가 성공');
              message.success('출고지가 등록되었습니다.');
              setOutboundModalVisible(false);
              loadOutboundShippingCenters();
            } else if (outboundEditItem) {
              const code = outboundEditItem.outboundShippingPlaceCode ?? outboundEditItem.outbound_shipping_place_code ?? outboundEditItem.code;
              DBG('수정 모드', { code, outboundEditItemKeys: Object.keys(outboundEditItem) });
              if (!code) {
                DBG('조기 return: 출고지 코드 없음');
                message.error('출고지 코드를 찾을 수 없습니다.');
                return;
              }
              const currentSetting = marketplaceSettings.find(s => s.id === currentMarketplaceSettingId);
              const user_id = (formData?.vendorUserId?.trim() || outboundEditItem.userId || outboundEditItem.user_id || (currentSetting as any)?.vendor_user_id || '').toString().trim();
              DBG('user_id 수집', { user_id: user_id || '(빈값)', formVendorUserId: formData?.vendorUserId, editItemUserId: outboundEditItem.userId, settingVendorUserId: (currentSetting as any)?.vendor_user_id });
              if (!user_id) {
                DBG('조기 return: user_id 없음');
                message.warning('쿠팡 Wing ID(업체사용자ID)가 필요합니다. 마켓플레이스 설정에 Wing ID를 등록하거나 기본정보 탭에서 vendorUserId를 입력하세요.');
                return;
              }
              if (!place_addresses?.length || !place_addresses[0]?.address?.trim()) {
                DBG('조기 return: 주소 없음');
                message.warning('주소를 입력하세요.');
                return;
              }
              const zipRaw = (place_addresses[0]?.zipCode ?? '').toString().trim().replace(/-/g, '');
              DBG('우편번호 검증', { zipRaw, len: zipRaw.length, ok: zipRaw.length >= 5 && zipRaw.length <= 6 && /^\d+$/.test(zipRaw) });
              if (!zipRaw || zipRaw.length < 5 || zipRaw.length > 6 || !/^\d+$/.test(zipRaw)) {
                DBG('조기 return: 우편번호 형식 오류');
                message.warning('우편번호를 숫자 5~6자로 입력하세요.');
                return;
              }
              DBG('출고지 수정 API 호출', { code: String(code), user_id, place_name: outboundForm.place_name?.trim() });
              await storeProductRegistrationApi.updateOutboundShippingCenter(String(code), { marketplace_setting_id: currentMarketplaceSettingId, user_id, place_name: outboundForm.place_name?.trim() || undefined, place_addresses, phone_number1: outboundForm.phone_number1?.trim() || undefined, phone_number2: outboundForm.phone_number2?.trim() || undefined });
              DBG('출고지 수정 성공');
              message.success('출고지가 수정되었습니다.');
              setOutboundModalVisible(false);
              loadOutboundShippingCenters();
            } else {
              DBG('조기 return: 수정 모드인데 outboundEditItem 없음');
            }
          } catch (e: any) {
            DBG('catch', { message: e?.message, responseStatus: e?.response?.status, responseData: e?.response?.data });
            if (outboundModalMode === 'edit' && e?.response?.status !== undefined) {
              const detail = e?.response?.data?.detail;
              const msg = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((d: any) => d?.msg ?? d).join(', ') : (e?.message || '수정 실패');
              message.error(msg);
            } else {
              message.error((e as Error)?.message || '처리 중 오류가 발생했습니다.');
            }
          } finally {
            setOutboundSubmitting(false);
            DBG('onOk 종료 (finally)');
          }
        }}
        confirmLoading={outboundSubmitting}
        okText={outboundModalMode === 'add' ? '등록' : '수정완료'}
        cancelText="취소"
      >
        <div className="outbound-address-form" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {outboundModalMode === 'edit' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>주소지 유형</label>
              <Text>출고지</Text>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>주소지명</label>
            <Input value={outboundForm.place_name} onChange={e => setOutboundForm(f => ({ ...f, place_name: e.target.value }))} placeholder="주소지명" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>국가 구분</label>
            <Radio.Group value={outboundForm.country_type} onChange={e => setOutboundForm(f => ({ ...f, country_type: e.target.value }))}>
              <Radio value="DOMESTIC">국내</Radio>
              <Radio value="OVERSEAS">해외</Radio>
            </Radio.Group>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>우편번호</label>
            <div style={{ display: 'flex', gap: 8, flex: 1, maxWidth: 400 }}>
              <Input value={outboundForm.place_addresses[0]?.zipCode ?? ''} onChange={e => setOutboundForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, zipCode: e.target.value } : a) }))} placeholder="우편번호" style={{ width: 120 }} />
              <Button type="primary" ghost onClick={openDaumPostcode}>우편번호 검색</Button>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500, paddingTop: 6 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>주소</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, maxWidth: 400 }}>
              <Input value={outboundForm.place_addresses[0]?.address ?? ''} onChange={e => setOutboundForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, address: e.target.value } : a) }))} placeholder="도로명/지번 주소" style={{ background: '#fafafa' }} />
              <Input value={outboundForm.place_addresses[0]?.addressDetail ?? ''} onChange={e => setOutboundForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, addressDetail: e.target.value } : a) }))} placeholder="상세주소" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>전화번호</label>
            <Input value={outboundForm.phone_number1} onChange={e => setOutboundForm(f => ({ ...f, phone_number1: e.target.value }))} placeholder="전화번호" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>추가 전화번호</label>
            <Input value={outboundForm.phone_number2} onChange={e => setOutboundForm(f => ({ ...f, phone_number2: e.target.value }))} placeholder="선택" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>제주/도서산간 배송여부</label>
            <Radio.Group value={outboundForm.remote_area_deliverable} onChange={e => setOutboundForm(f => ({ ...f, remote_area_deliverable: e.target.value }))}>
              <Radio value="Y">가능</Radio>
              <Radio value="N">불가능</Radio>
            </Radio.Group>
          </div>
        </div>
      </Modal>
      <Modal
        title={returnModalMode === 'add' ? '반품지 추가' : '반품지 수정'}
        open={returnModalVisible}
        centered
        getContainer={() => document.body}
        zIndex={1200}
        wrapClassName="return-address-modal-wrap"
        onCancel={() => setReturnModalVisible(false)}
        onOk={async () => {
          if (!currentMarketplaceSettingId) return;
          const zipRaw = (returnForm.place_addresses[0]?.zipCode ?? '').toString().trim().replace(/-/g, '');
          const addr = returnForm.place_addresses[0];
          const returnAddress = addr?.address?.trim() ?? '';
          const returnAddressDetail = addr?.addressDetail?.trim() ?? '';
          const companyContactNumber = returnForm.phone_number1?.trim() ?? '';
          if (!returnForm.shipping_place_name?.trim()) {
            message.warning('반품지명을 입력하세요.');
            return;
          }
          if (!returnAddress) {
            message.warning('주소를 입력하세요.');
            return;
          }
          if (!zipRaw || zipRaw.length < 5 || zipRaw.length > 6 || !/^\d+$/.test(zipRaw)) {
            message.warning('우편번호를 숫자 5~6자로 입력하세요.');
            return;
          }
          if (!companyContactNumber) {
            message.warning('전화번호를 입력하세요.');
            return;
          }
          setReturnSubmitting(true);
          try {
            if (returnModalMode === 'add') {
              const returnCharge = Number(returnForm.return_charge);
              if (Number.isNaN(returnCharge) || returnCharge < 0) {
                message.warning('반품배송비를 입력하세요.');
                setReturnSubmitting(false);
                return;
              }
              const payload = {
                marketplace_setting_id: currentMarketplaceSettingId,
                return_charge_name: returnForm.shipping_place_name.trim(),
                company_contact_number: companyContactNumber,
                return_zip_code: zipRaw,
                return_address: returnAddress,
                return_address_detail: returnAddressDetail,
                return_charge: returnCharge,
              };
              await storeProductRegistrationApi.createReturnShippingCenter(payload);
              message.success('반품지가 등록되었습니다.');
              setReturnModalVisible(false);
              loadReturnShippingCenters();
            } else {
              if (!returnEditItem) return;
              const code = returnEditItem.returnCenterCode ?? returnEditItem.return_center_code ?? returnEditItem.code;
              if (!code) {
                message.error('반품지 코드를 찾을 수 없습니다.');
                setReturnSubmitting(false);
                return;
              }
              const currentSetting = marketplaceSettings.find(s => s.id === currentMarketplaceSettingId);
              const user_id = (formData?.vendorUserId?.trim() || (returnEditItem.userId ?? (currentSetting as any)?.vendor_user_id ?? '')).toString().trim();
              if (!user_id) {
                message.warning('쿠팡 Wing ID가 필요합니다. 기본정보 탭에서 vendorUserId를 입력하세요.');
                setReturnSubmitting(false);
                return;
              }
              const addrs = returnForm.place_addresses.map(a => ({
                returnZipCode: (a.zipCode ?? '').toString().trim().replace(/-/g, ''),
                returnAddress: a.address?.trim() ?? '',
                returnAddressDetail: a.addressDetail?.trim() ?? '',
                companyContactNumber: returnForm.phone_number1?.trim() ?? '',
                phoneNumber2: returnForm.phone_number2?.trim() ?? '',
                addressType: 'JIBUN' as const,
              }));
              await storeProductRegistrationApi.updateReturnShippingCenter(String(code), {
                marketplace_setting_id: currentMarketplaceSettingId,
                user_id,
                shipping_place_name: returnForm.shipping_place_name?.trim() || undefined,
                usable: returnForm.usable,
                place_addresses: addrs,
              });
              message.success('반품지가 수정되었습니다.');
              setReturnModalVisible(false);
              loadReturnShippingCenters();
            }
          } catch (e: any) {
            const detail = e?.response?.data?.detail;
            message.error(typeof detail === 'string' ? detail : (e?.message || (returnModalMode === 'add' ? '반품지 추가 실패' : '반품지 수정 실패')));
          } finally {
            setReturnSubmitting(false);
          }
        }}
        confirmLoading={returnSubmitting}
        okText={returnModalMode === 'add' ? '추가' : '수정완료'}
        cancelText="취소"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>반품지명</label>
            <Input value={returnForm.shipping_place_name} onChange={e => setReturnForm(f => ({ ...f, shipping_place_name: e.target.value }))} placeholder="반품지 이름" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>우편번호</label>
            <Input value={returnForm.place_addresses[0]?.zipCode ?? ''} onChange={e => setReturnForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, zipCode: e.target.value } : a) }))} placeholder="우편번호" style={{ width: 120 }} />
            <Button type="primary" ghost onClick={openDaumPostcode}>우편번호 검색</Button>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500, paddingTop: 6 }}>주소</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, maxWidth: 400 }}>
              <Input value={returnForm.place_addresses[0]?.address ?? ''} onChange={e => setReturnForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, address: e.target.value } : a) }))} placeholder="도로명/지번 주소" />
              <Input value={returnForm.place_addresses[0]?.addressDetail ?? ''} onChange={e => setReturnForm(f => ({ ...f, place_addresses: f.place_addresses.map((a, i) => i === 0 ? { ...a, addressDetail: e.target.value } : a) }))} placeholder="상세주소" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>전화번호</label>
            <Input value={returnForm.phone_number1} onChange={e => setReturnForm(f => ({ ...f, phone_number1: e.target.value }))} placeholder="전화번호" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>보조 전화번호</label>
            <Input value={returnForm.phone_number2} onChange={e => setReturnForm(f => ({ ...f, phone_number2: e.target.value }))} placeholder="선택" style={{ flex: 1, maxWidth: 400 }} />
          </div>
          {returnModalMode === 'add' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <label style={{ minWidth: 120, fontWeight: 500 }}>반품배송비</label>
              <InputNumber value={returnForm.return_charge} onChange={v => setReturnForm(f => ({ ...f, return_charge: v ?? 0 }))} min={0} style={{ width: 160 }} formatter={(v: any) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ minWidth: 120, fontWeight: 500 }}>사용 여부</label>
            <Radio.Group value={returnForm.usable} onChange={e => setReturnForm(f => ({ ...f, usable: e.target.value }))}>
              <Radio value={true}>사용가능</Radio>
              <Radio value={false}>사용안함</Radio>
            </Radio.Group>
          </div>
        </div>
      </Modal>
      </div>
      {/* Daum 우편번호 레이어 — 타이틀 영역 표시(공백), 주소창 없음(embed) */}
      {postcodeLayerVisible && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          role="dialog"
          aria-label="우편번호 검색"
        >
          <div style={{ width: 500, height: 540, background: '#fff', borderRadius: 8, overflow: 'hidden', boxShadow: '0 4px 24px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column' }}>
            {/* 타이틀: 우편번호 찾기, 닫기 X */}
            <div
              style={{
                flex: '0 0 auto',
                minHeight: 48,
                background: '#f5f5f5',
                borderBottom: '1px solid #e8e8e8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 8px 8px 24px',
              }}
            >
              <span style={{ fontSize: 18, fontWeight: 600 }}>우편번호 찾기</span>
              <Button
                type="text"
                onClick={() => setPostcodeLayerVisible(false)}
                aria-label="닫기"
                style={{ fontSize: 28, width: 44, height: 44, padding: 0, lineHeight: 1 }}
              >
                ×
              </Button>
            </div>
            <div ref={postcodeWrapRef} style={{ flex: 1, minHeight: 0 }} />
          </div>
        </div>
      )}
    </PageLayout>
  );
}

