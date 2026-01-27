/**
 * 상품 수정 모달
 */
import React, { useState, useEffect, useRef } from 'react';
import { Modal, message, Button, Form, Input, InputNumber, Select, DatePicker, Switch, Alert, Typography, Tooltip, Space, Descriptions, Divider, Table, Checkbox, Empty } from 'antd';
import { SaveOutlined, PlusOutlined, DeleteOutlined, QuestionCircleOutlined, ThunderboltOutlined, UpOutlined, DownOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { apiClient } from '../../../../../shared/api/client';
import { createCoupangRequestHeaders, transformCoupangRequestBody } from '../../../../../shared/utils/coupang';
import { getBaseUrl } from '../utils';
import type { MarketplaceSetting } from '../../../api/marketplaceSetting';
import type { StoreDetail } from '../types';

const { Text } = Typography;
const { TextArea } = Input;

/** 일괄적용 툴바. 상태를 내부에 두어 입력 시 부모 리렌더 없이 유지 → 포커스 유지 */
const BatchApplyToolbar: React.FC<{ form: any }> = ({ form }) => {
  const [batchApply, setBatchApply] = useState<{
    originalPrice?: number;
    salePrice?: number;
    maximumBuyCount?: number;
    status?: string;
  }>({});

  const handleBatchApply = () => {
    const hasAny = batchApply.originalPrice != null || batchApply.salePrice != null ||
      batchApply.maximumBuyCount != null || (batchApply.status != null && batchApply.status !== '');
    if (!hasAny) {
      message.warning('일괄적용할 항목을 하나 이상 입력해주세요.');
      return;
    }
    const currentItems = form.getFieldValue('items') || [];
    const updated = currentItems.map((item: any) => {
      const next = { ...item };
      if (batchApply.originalPrice != null) next.originalPrice = batchApply.originalPrice;
      if (batchApply.salePrice != null) next.salePrice = batchApply.salePrice;
      if (batchApply.maximumBuyCount != null) next.maximumBuyCount = batchApply.maximumBuyCount;
      if (batchApply.status != null && batchApply.status !== '') next.status = batchApply.status;
      return next;
    });
    form.setFieldsValue({ items: updated });
    message.success(`옵션 ${updated.length}개에 일괄 적용되었습니다.`);
  };

  return (
    <Space wrap size="small" align="center">
      <span style={{ fontSize: '13px', color: '#666' }}>일괄적용:</span>
      <InputNumber
        placeholder="정상가"
        min={0}
        style={{ width: 100 }}
        value={batchApply.originalPrice}
        onChange={(v) => setBatchApply((p) => ({ ...p, originalPrice: v ?? undefined }))}
        formatter={(v) => (v != null ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '')}
        parser={(v) => (v ? Number(v.replace(/\$\s?|(,*)/g, '')) : undefined)}
      />
      <InputNumber
        placeholder="판매가"
        min={0}
        style={{ width: 100 }}
        value={batchApply.salePrice}
        onChange={(v) => setBatchApply((p) => ({ ...p, salePrice: v ?? undefined }))}
        formatter={(v) => (v != null ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '')}
        parser={(v) => (v ? Number(v.replace(/\$\s?|(,*)/g, '')) : undefined)}
      />
      <InputNumber
        placeholder="재고수량"
        min={0}
        max={99999}
        style={{ width: 90 }}
        value={batchApply.maximumBuyCount}
        onChange={(v) => setBatchApply((p) => ({ ...p, maximumBuyCount: v ?? undefined }))}
      />
      <Select
        placeholder="판매상태"
        style={{ width: 100 }}
        allowClear
        value={batchApply.status ?? undefined}
        onChange={(v) => setBatchApply((p) => ({ ...p, status: v ?? undefined }))}
        options={[
          { label: '판매중', value: '판매중' },
          { label: '판매중지', value: '판매중지' },
        ]}
      />
      <Button type="primary" size="small" onClick={handleBatchApply}>
        일괄적용
      </Button>
    </Space>
  );
};

interface ProductUpdateModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  productData: any | null;
  readOnly?: boolean; // 읽기 전용 모드 (상세보기용)
}

const ProductUpdateModal: React.FC<ProductUpdateModalProps> = ({
  visible,
  onCancel,
  onSuccess,
  selectedStore,
  selectedStoreDetail,
  productData,
  readOnly = false,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [formKey, setFormKey] = useState<number>(0); // Form.List 리렌더링을 위한 key
  const [contentModalVisible, setContentModalVisible] = useState(false);
  const [imageSizeMode, setImageSizeMode] = useState<'actual' | 'reduced'>('reduced');
  const [sectionCollapsed, setSectionCollapsed] = useState<Record<string, boolean>>({
    'sales-method': false,
    'display-product-name': false,
    'category': false,
    'items': false,
    'product-main-info': false,
    'sales': false,
    'images': false,
    'contents': false,
    'notices': false,
    'required-document': false,
    'delivery': false,
  });
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // 이미지 URL 처리 헬퍼 함수
  const getImageUrl = (imageTag: string): string => {
    if (!imageTag) return '';
    
    // 이미지 태그에서 src 추출 (다양한 형식 지원)
    let imageSrc = '';
    
    // <img src="..." /> 형식
    const srcMatch1 = imageTag.match(/src\s*=\s*["']([^"']+)["']/i);
    if (srcMatch1) {
      imageSrc = srcMatch1[1];
    } else {
      // <img src='...' /> 형식
      const srcMatch2 = imageTag.match(/src\s*=\s*['"]([^'"]+)['"]/i);
      if (srcMatch2) {
        imageSrc = srcMatch2[1];
      } else {
        // 이미지 태그가 아닌 경우, 직접 경로로 간주
        const trimmed = imageTag.trim();
        if (trimmed && !trimmed.startsWith('<')) {
          imageSrc = trimmed;
        }
      }
    }
    
    if (!imageSrc) return '';
    
    // 상대 경로인 경우 도메인 추가
    if (imageSrc.startsWith('//')) {
      // 프로토콜 없는 절대 경로 (//image.coupangcdn.com/...)
      imageSrc = `https:${imageSrc}`;
    } else if (imageSrc.startsWith('/')) {
      // 루트 상대 경로 (/image/...)
      imageSrc = `https://image.coupangcdn.com${imageSrc}`;
    } else if (!imageSrc.startsWith('http://') && !imageSrc.startsWith('https://')) {
      // 상대 경로 (vendor_inventory/...)
      // 이미 /image/로 시작하지 않으면 추가
      if (!imageSrc.startsWith('image/')) {
        imageSrc = `https://image.coupangcdn.com/image/${imageSrc}`;
      } else {
        imageSrc = `https://image.coupangcdn.com/${imageSrc}`;
      }
    }
    
    return imageSrc;
  };

  // FormSection 헬퍼 컴포넌트 (ApiDetailModal과 동일한 구조)
  const FormSection: React.FC<{
    id: string;
    title: string;
    required?: boolean;
    helpText?: string;
    summary?: string;
    footer?: React.ReactNode;
    children: React.ReactNode;
    defaultCollapsed?: boolean;
  }> = ({ id, title, required = false, helpText, summary, footer, children, defaultCollapsed = false }) => {
    const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
    return (
      <div className="form-section form-section-border" style={{ marginBottom: '16px' }}>
        <div 
          className="form-section-header" 
          onClick={() => setIsCollapsed(!isCollapsed)}
          style={{ cursor: 'pointer' }}
        >
          <span className="form-section-title">
            {title}
            {required && <span className="form-section-required"></span>}
            {helpText && (
              <span className="form-section-help cursor-pointer" style={{ marginLeft: '8px', marginBottom: '4px' }}>
                <Tooltip title={helpText}>
                  <QuestionCircleOutlined style={{ fontSize: '14px', color: '#8c8c8c' }} />
                </Tooltip>
              </span>
            )}
            {summary && <div className="form-section-summary">{summary}</div>}
          </span>
          <button 
            type="button"
            className="form-section-btn-collapse cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              setIsCollapsed(!isCollapsed);
            }}
          >
            {isCollapsed ? <DownOutlined /> : <UpOutlined />}
          </button>
        </div>
        {!isCollapsed && (
          <>
            <div className="form-section-body">
              {children}
            </div>
            {footer && (
              <div className="form-section-footer">
                {footer}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  // 필드별 도움말 텍스트 (SEO 최적화를 위한 안내 포함)
  const fieldHelpTexts: Record<string, string> = {
    '등록상품명': '발주서에 사용되는 상품명입니다. SEO를 위해 상품의 주요 특징을 포함하여 입력하세요. (예: "프리미엄 유기농 아보카도 오일 500ml")',
    '노출상품명': '실제 쿠팡 판매페이지에서 노출될 상품명입니다. 검색 최적화를 위해 브랜드명과 제품명을 포함하여 입력하세요. (예: "해피바스 솝베리 클렌징 오일")',
    '브랜드': '브랜드명은 한글/영어 표준이름으로 입력하세요. 띄어쓰기 및 특수문자 없이 입력합니다. (예: "해피바스")',
    '제품명': '구매옵션 정보(사이즈, 색상 등)를 포함하지 않는 상품명입니다. 모델명을 추가로 기입할 수 있습니다. SEO를 위해 핵심 키워드를 포함하세요.',
    '상품군': '상품의 종류를 나타내는 명칭입니다. 노출카테고리의 최하위명을 참고하여 입력하세요. (예: "클렌징 오일")',
    '제조사': '제품을 제조한 회사명입니다. 정확한 제조사를 기입할 수 없는 경우 브랜드와 동일하게 입력 가능합니다.',
    '판매시작일시': '판매 시작 일시입니다. (yyyy-MM-dd\'T\'HH:mm:ss 형식)',
    '판매종료일시': '판매 종료 일시입니다. (yyyy-MM-dd\'T\'HH:mm:ss 형식, 2099년까지 선택 가능)',
    '실사용자아이디': '업체(Vendor)에 소속된 사용자아이디입니다. 쿠팡 WING 아이디를 입력하세요.',
    '자동승인요청여부': '상품 등록 시 자동으로 판매승인요청을 진행할지 여부를 선택합니다.',
    '주문제작 안내 메시지': '배송 방법을 "주문제작"으로 선택했을 경우, 고객에게 안내할 메시지를 입력하세요.',
    '배송방법': '일반배송(순차배송)/신선냉동/주문제작/구매대행/설치배송 또는 판매자 직접 전달 중 선택하세요.',
    '택배사 코드': '택배사 코드를 입력하세요. (예: KGB, CJ대한통운 등)',
    '배송비종류': '무료배송/유료배송/착불배송/조건부 무료배송 중 선택하세요.',
    '기본배송비': '유료배송 또는 조건부 무료배송 시, 편도 배송비 금액을 입력하세요.',
    '무료배송을 위한 조건 금액': '조건부 무료배송을 설정할 경우, 무료배송이 적용되는 최소 구매 금액을 입력하세요. (예: 10000)',
    '초도반품배송비': '무료배송인 경우 반품시 소비자가 지불하는 배송비를 입력하세요.',
    '도서산간 배송여부': '도서산간 지역 배송 여부를 선택하세요.',
    '묶음 배송여부': '여러 상품을 함께 주문할 때 묶음 배송이 가능한지 여부를 선택하세요.',
    '출고지주소코드': '묶음 배송 선택할 경우 필수입니다. 출고지 조회 API를 통해 조회 가능합니다.',
    '반품지센터코드': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품지담당자명': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품지연락처': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품지우편번호': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품지주소': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품지주소상세': '쿠팡 Wing 또는 반품지 생성 API를 통해 반품지 등록 후 확인하세요.',
    '반품배송비': '반품회수시 편도 배송비를 입력하세요.',
    '업체상품옵션명': '각각의 아이템에 중복되지 않도록 기입하세요. 사이트에 노출되는 옵션명이 아니며, 구매옵션에 따라 변경될 수 있습니다.',
    '할인율기준가': '할인율(%)표시를 위한 할인전 금액입니다. 판매가격과 동일하게 입력시 "쿠팡가"로 노출됩니다.',
    '판매가격': '상품의 판매가격입니다. 상품 수정 API를 통한 판매가격 수정은 상품 승인 요청 전에만 가능합니다.',
    '판매가능수량': '판매가능한 재고수량입니다. 상품 수정 API를 통한 판매수량 수정은 상품 승인 요청 전에만 가능합니다.',
    '인당 최대 구매 수량': '1인당 최대 구매 가능한 수량입니다. 제한이 없을 경우 0을 입력하세요.',
    '최대 구매 수량 기간': '1인당 해당 상품을 구매할 수 있는 주기 설정입니다. (예: 인당 최대 구매 수량 100, 최대 구매 수량 기간 3 입력 시, 1인당 3일 동안 최대 100개까지 구매 가능)',
    '기준출고일(일)': '주문일(D-Day) 이후 배송을 위한 출고예정일자를 일 단위로 입력하세요. (다음날(D+1) 출고일 경우 1 입력)',
    '단위수량': '상품에 포함된 수량을 입력하면 (판매가격 ÷ 단위수량)로 계산하여 (1개당 가격 #,000원)으로 노출됩니다. 개당가격이 필요하지 않은 상품은 0을 입력하세요.',
    '19세이상': '19세이상 구입 가능 상품 여부를 선택하세요.',
    '과세여부': '과세 또는 비과세 여부를 선택하세요.',
    '병행수입여부': '병행수입 상품 여부를 선택하세요.',
    '해외구매대행여부': '해외구매대행 상품 여부를 선택하세요.',
    'PCC(개인통관부호) 필수/비필수 여부': '해외구매대행 상품인 경우, 상품 PCC(개인통관번호)는 반드시 true로 입력해야 합니다.',
    '판매자상품코드 (업체상품코드)': '업체고유의 item 코드값을 임의로 세팅할 수 있으며, 입력값은 발주서 조회 API response에 포함됩니다.',
    '바코드': '상품에 부착된 유효한 표준상품 코드를 입력하세요.',
    '바코드 없음': '바코드가 없으면 true로 설정하세요.',
    '바코드 없음에 대한 사유': '바코드가 없는 경우 사유를 입력하세요. (최대 100자)',
    '모델번호': '판매하는 제품의 모델명을 입력하세요.',
    '상품상태': '상품 생성 후에는 변경 불가능합니다. (NEW: 신상품, USED: 중고상품)',
    '중고상품 상세설명': '중고상품 상태를 설명합니다. 700자 제한. offerCondition을 중고로 입력한 경우에만 작성합니다.',
    '구비서류템플릿명': '구비 서류 템플릿명을 입력하세요.',
    '구비서류 쿠팡CDN경로': '쿠팡 CDN에 올린 구비서류 경로를 입력하세요.',
    '구비서류벤더경로': '업체에서 사용하는 구비서류 경로를 입력하세요. http://로 시작하는 경로일 경우 자동 다운로드됩니다.',
    '번들상품 구분': 'SINGLE: 단일구성상품 (기본값), AB: 혼합구성상품. 혼합 구성 상품 등록 시에는 옵션을 구성할 수 없습니다.',
    '업체상품옵션추가정보': 'Key: Value 형태로 필요한 만큼 반복입력 가능합니다.',
    '상품인증정보': '상품 인증 정보를 입력합니다.',
    '검색어': '필요한 만큼 반복입력 가능. 1개의 검색어 당 20자 이내로, 최대 20개의 검색어를 입력가능합니다.',
    '이미지목록': '필요한 만큼 반복 입력 가능합니다. 대표이미지는 필수입니다.',
    '상품고시정보 목록': '카테고리별 필요한 고시정보 항목을 입력합니다.',
    '옵션목록(속성)': '카테고리 기준으로 정해진 옵션 목록을 입력합니다. 한개 이상 필수 등록입니다.',
    '컨텐츠목록': '필요한 만큼 반복 입력 가능합니다.',
  };

  // 필드별 플레이스홀더 텍스트
  const fieldPlaceholders: Record<string, string> = {
    '등록상품명': '예: 프리미엄 유기농 아보카도 오일 500ml',
    '노출상품명': '예: 해피바스 솝베리 클렌징 오일',
    '브랜드': '예: 해피바스',
    '제품명': '예: 솝베리 클렌징 오일',
    '상품군': '예: 클렌징 오일',
    '제조사': '예: 아모레퍼시픽',
    '실사용자아이디': '예: et5',
    '주문제작 안내 메시지': '예: 주문 후 제작되어 배송까지 7-10일 소요됩니다.',
    '택배사 코드': '예: KGB',
    '기본배송비': '예: 3000',
    '무료배송을 위한 조건 금액': '예: 10000',
    '초도반품배송비': '예: 5000',
    '반품지센터코드': '예: 1000274592',
    '반품지담당자명': '예: 반품지_1',
    '반품지연락처': '예: 02-1234-5678',
    '반품지우편번호': '예: 135-090',
    '반품지주소': '예: 서울특별시 강남구 삼성동',
    '반품지주소상세': '예: 333',
    '반품배송비': '예: 5000',
    '출고지주소코드': '예: 74010',
    '업체상품옵션명': '예: 200ml_1개',
    '할인율기준가': '예: 13000',
    '판매가격': '예: 10000',
    '판매가능수량': '예: 100',
    '인당 최대 구매 수량': '예: 0 (제한 없음)',
    '최대 구매 수량 기간': '예: 1',
    '기준출고일(일)': '예: 1 (다음날 출고)',
    '단위수량': '예: 1',
    '판매자상품코드 (업체상품코드)': '예: 0001',
    '바코드': '예: 8801234567890',
    '바코드 없음에 대한 사유': '예: 상품확인불가_바코드없음사유',
    '모델번호': '예: 171717',
    '상품상태': '예: NEW',
    '중고상품 상세설명': '예: 사용감 있음, 포장 개봉됨',
    '구비서류템플릿명': '예: 기타인증서류',
    '구비서류 쿠팡CDN경로': '예: http://cdn.coupang.com/document.pdf',
    '구비서류벤더경로': '예: http://vendor.com/document.pdf',
    '번들상품 구분': '예: SINGLE',
    '업체상품옵션추가정보': '예: {"key": "value"}',
    '인증정보Type': '예: MOBILE_DEVICE_DEALER_PERMIT',
    '상품인증정보코드': '예: 인증기관에서 발급받은 코드',
    '인증정보 첨부파일': '예: http://vendor.com/image/cert.jpg',
    '검색어': '예: 검색어1, 검색어2',
    '이미지표시순서': '예: 0, 1, 2',
    '이미지타입': '예: REPRESENTATION, DETAIL',
    '쿠팡CDN경로': '예: http://cdn.coupang.com/image.jpg',
    '업체이미지경로': '예: http://vendor.com/image.jpg',
    '상품고시정보카테고리명': '예: 화장품',
    '상품고시정보카테고리상세명': '예: 용량(중량)',
    '상품고시정보 내용': '예: 상세페이지 참조',
    '옵션타입명': '예: 수량, 개당 용량',
    '옵션값': '예: 1개, 200ml',
    '컨텐츠타입': '예: IMAGE, TEXT, HTML',
    '상세컨텐츠 내용': '예: HTML 내용',
    '세부타입': '예: IMAGE, TEXT',
  };

  // 필드명에 도움말을 포함한 label 렌더링
  const renderLabelWithHelp = (label: string, autoFillHandler?: () => void, isRequired?: boolean) => {
    const helpText = fieldHelpTexts[label];
    const hasHelp = !!helpText;
    const hasAutoFill = !!autoFillHandler;
    const required = isRequired !== undefined ? isRequired : false;
    
    if (!hasHelp && !hasAutoFill && !required) {
      return label;
    }
    
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
        <span>
          {label}
          {required && <span style={{ color: '#ff4d4f', marginLeft: '4px' }}>*</span>}
        </span>
        {hasHelp && (
          <Tooltip title={helpText}>
            <QuestionCircleOutlined style={{ color: '#8c8c8c', cursor: 'help', fontSize: '12px' }} />
          </Tooltip>
        )}
        {hasAutoFill && (
          <Tooltip title="자동입력">
            <ThunderboltOutlined 
              style={{ color: '#3F72F0', cursor: 'pointer', fontSize: '12px' }} 
              onClick={(e) => {
                e.stopPropagation();
                autoFillHandler();
              }}
            />
          </Tooltip>
        )}
      </div>
    );
  };

  // 필드 값을 포맷팅하는 함수
  const formatFieldValue = (value: any, type?: string, fieldName?: string): string | React.ReactNode => {
    if (value === null || value === undefined || value === '') return '-';
    if (dayjs.isDayjs(value)) {
      return value.format('YYYY-MM-DD HH:mm:ss');
    }
    if (type === 'date' && value) {
      return dayjs(value).format('YYYY-MM-DD HH:mm:ss');
    }
    if (type === 'number' && typeof value === 'number') {
      return value.toLocaleString();
    }
    if (type === 'boolean') {
      return value ? '예' : '아니오';
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return '-';
      // 문자열 배열인 경우 (예: searchTags)
      if (value.length > 0 && typeof value[0] === 'string') {
        return value.join(', ');
      }
      // 객체 배열인 경우 상세 표시
      return (
        <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
          {value.map((item: any, idx: number) => {
            if (fieldName === 'images') {
              return (
                <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px' }}>
                  <div><strong>순서:</strong> {item.imageOrder ?? '-'}</div>
                  <div><strong>타입:</strong> {item.imageType ?? '-'}</div>
                  <div><strong>CDN경로:</strong> {item.cdnPath || '-'}</div>
                  <div><strong>업체경로:</strong> {item.vendorPath || '-'}</div>
                </div>
              );
            } else if (fieldName === 'attributes') {
              return (
                <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px' }}>
                  <div><strong>타입명:</strong> {item.attributeTypeName ?? '-'}</div>
                  <div><strong>값:</strong> {item.attributeValueName ?? '-'}</div>
                </div>
              );
            } else if (fieldName === 'notices') {
              return (
                <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px' }}>
                  <div><strong>카테고리:</strong> {item.noticeCategoryName ?? '-'}</div>
                  <div><strong>상세명:</strong> {item.noticeCategoryDetailName ?? '-'}</div>
                  <div><strong>내용:</strong> {item.content ?? '-'}</div>
                </div>
              );
            } else if (fieldName === 'certifications') {
              return (
                <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px' }}>
                  <div><strong>타입:</strong> {item.certificationType ?? '-'}</div>
                  <div><strong>코드:</strong> {item.certificationCode || '-'}</div>
                  {item.certificationAttachments && item.certificationAttachments.length > 0 && (
                    <div><strong>첨부파일:</strong> {item.certificationAttachments.length}개</div>
                  )}
                </div>
              );
            } else if (fieldName === 'contents') {
              return (
                <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px' }}>
                  <div><strong>타입:</strong> {item.contentsType ?? '-'}</div>
                  {item.contentDetails && item.contentDetails.length > 0 && (
                    <div><strong>상세컨텐츠:</strong> {item.contentDetails.length}개</div>
                  )}
                </div>
              );
            } else {
              // 기타 객체 배열은 JSON으로 표시
              try {
                const jsonStr = JSON.stringify(item, null, 2);
                return (
                  <div key={idx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #f0f0f0', borderRadius: '4px', fontFamily: 'monospace', fontSize: '12px' }}>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{jsonStr}</pre>
                  </div>
                );
              } catch {
                return <div key={idx} style={{ marginBottom: '8px' }}>[항목 {idx + 1}]</div>;
              }
            }
          })}
        </div>
      );
    }
    if (typeof value === 'object' && value !== null) {
      try {
        const jsonStr = JSON.stringify(value, null, 2);
        // JSON이 너무 길면 줄임
        if (jsonStr.length > 500) {
          return (
            <div style={{ maxHeight: '200px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '12px' }}>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{jsonStr.substring(0, 500)}...</pre>
            </div>
          );
        }
        return (
          <div style={{ fontFamily: 'monospace', fontSize: '12px' }}>
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{jsonStr}</pre>
          </div>
        );
      } catch {
        return '[객체]';
      }
    }
    return String(value);
  };

  // 필드를 Descriptions.Item으로 렌더링 (readOnly 모드용)
  const renderDescriptionItem = (name: string | (string | number)[], label: string, type?: string) => {
    const value = Array.isArray(name) 
      ? form.getFieldValue(name) 
      : form.getFieldValue(name);
    // 필드명 추출 (마지막 경로 요소)
    const fieldName = Array.isArray(name) ? name[name.length - 1] : name;
    return (
      <Descriptions.Item label={renderLabelWithHelp(label)} span={1}>
        {formatFieldValue(value, type, String(fieldName))}
      </Descriptions.Item>
    );
  };

  // 필드를 Form.Item과 Descriptions.Item으로 렌더링 (수정 모드용 - Descriptions 레이아웃 유지)
  const renderFormFieldInDescriptions = (
    name: string | (string | number)[],
    label: string,
    inputElement: React.ReactNode,
    span: number = 1,
    rules?: any[],
    extra?: React.ReactNode,
    autoFillHandler?: () => void,
    checkEditable: boolean = true
  ) => {
    // editable 체크
    const fieldPath = Array.isArray(name) ? name.join('.') : name;
    const editable = checkEditable ? isFieldEditable(fieldPath) : true;
    
    // required 체크
    const isRequired = rules?.some(rule => rule.required === true) || false;
    
    // inputElement에 disabled 속성 추가
    const disabledInputElement = React.isValidElement(inputElement) && editable === false
      ? React.cloneElement(inputElement as React.ReactElement, { disabled: true })
      : inputElement;
    
    return (
      <Descriptions.Item label={renderLabelWithHelp(label, autoFillHandler, isRequired)} span={span}>
        <Form.Item 
          name={name} 
          style={{ marginBottom: 0 }}
          rules={rules}
          extra={extra}
          required={isRequired}
        >
          {disabledInputElement}
        </Form.Item>
      </Descriptions.Item>
    );
  };

  // 등록상품명을 분석하여 브랜드, 제품명 등을 자동 추출
  const autoFillFromProductName = () => {
    const productName = form.getFieldValue('sellerProductName');
    if (!productName) {
      message.warning('등록상품명을 먼저 입력해주세요.');
      return;
    }

    // 등록상품명을 분석하여 필드 자동 채우기
    const nameParts = productName.trim();
    
    // 브랜드 추출 (첫 번째 단어 또는 공백 전까지)
    const brandMatch = nameParts.match(/^([^\s_]+)/);
    const brand = brandMatch ? brandMatch[1] : '';
    
    // 제품명 추출 (브랜드 제외한 나머지)
    const productNameWithoutBrand = brand ? nameParts.replace(new RegExp(`^${brand}\\s*[-_]?\\s*`), '') : nameParts;
    
    // 상품군 추출 (마지막 단어 또는 특정 패턴)
    const productGroupMatch = productNameWithoutBrand.match(/([가-힣]+(?:오일|크림|로션|세럼|토너|클렌징|마스크|에센스|스킨|젤|파우더|립|아이|선크림|미스트|에이드|워터|에멀전|젤리|밤))/);
    const productGroup = productGroupMatch ? productGroupMatch[1] : '';
    
    // 노출상품명 자동 생성 (브랜드 + 제품명)
    const displayProductName = brand && productNameWithoutBrand 
      ? `${brand} ${productNameWithoutBrand}`.trim()
      : productName;

    // 폼 필드 업데이트
    const currentValues = form.getFieldsValue();
    form.setFieldsValue({
      ...currentValues,
      brand: currentValues.brand || brand,
      generalProductName: currentValues.generalProductName || productNameWithoutBrand,
      productGroup: currentValues.productGroup || productGroup,
      displayProductName: currentValues.displayProductName || displayProductName,
      manufacture: currentValues.manufacture || brand, // 제조사도 브랜드와 동일하게
    });

    message.success('등록상품명을 분석하여 관련 필드를 자동으로 채웠습니다.');
  };

  // 일괄 자동입력 - 모든 필드를 한 번에 자동으로 채우기
  const autoFillAll = () => {
    const productName = form.getFieldValue('sellerProductName');
    if (!productName) {
      message.warning('등록상품명을 먼저 입력해주세요.');
      return;
    }

    const currentValues = form.getFieldsValue();
    const nameParts = productName.trim();
    
    // 브랜드 추출
    const brandMatch = nameParts.match(/^([^\s_]+)/);
    const brand = brandMatch ? brandMatch[1] : '';
    const productNameWithoutBrand = brand ? nameParts.replace(new RegExp(`^${brand}\\s*[-_]?\\s*`), '') : nameParts;
    const productGroupMatch = productNameWithoutBrand.match(/([가-힣]+(?:오일|크림|로션|세럼|토너|클렌징|마스크|에센스|스킨|젤|파우더|립|아이|선크림|미스트|에이드|워터|에멀전|젤리|밤))/);
    const productGroup = productGroupMatch ? productGroupMatch[1] : '';
    const displayProductName = brand && productNameWithoutBrand ? `${brand} ${productNameWithoutBrand}`.trim() : productName;

    // 기본 정보 자동 채우기
    const updatedValues: any = {
      ...currentValues,
      brand: currentValues.brand || brand,
      generalProductName: currentValues.generalProductName || productNameWithoutBrand,
      productGroup: currentValues.productGroup || productGroup,
      displayProductName: currentValues.displayProductName || displayProductName,
      manufacture: currentValues.manufacture || brand,
    };

    // 배송 정보 기본값 설정 (기존 값이 없을 때만)
    if (!currentValues.deliveryMethod) {
      updatedValues.deliveryMethod = 'SEQUENCIAL';
    }
    if (!currentValues.deliveryChargeType) {
      updatedValues.deliveryChargeType = 'FREE';
    }
    if (currentValues.deliveryCharge === undefined || currentValues.deliveryCharge === null) {
      updatedValues.deliveryCharge = 0;
    }
    if (currentValues.freeShipOverAmount === undefined || currentValues.freeShipOverAmount === null) {
      updatedValues.freeShipOverAmount = 0;
    }
    if (currentValues.deliveryChargeOnReturn === undefined || currentValues.deliveryChargeOnReturn === null) {
      updatedValues.deliveryChargeOnReturn = 0;
    }
    if (!currentValues.remoteAreaDeliverable) {
      updatedValues.remoteAreaDeliverable = 'N';
    }
    if (!currentValues.unionDeliveryType) {
      updatedValues.unionDeliveryType = 'UNION_DELIVERY';
    }

    // 반품 정보 기본값 (기존 값이 없을 때만)
    if (!currentValues.returnCenterCode) {
      updatedValues.returnCenterCode = 'NO_RETURN_CENTERCODE';
    }
    if (currentValues.returnCharge === undefined || currentValues.returnCharge === null) {
      updatedValues.returnCharge = 0;
    }

    // 옵션(items) 자동 채우기
    if (currentValues.items && Array.isArray(currentValues.items)) {
      updatedValues.items = currentValues.items.map((item: any) => {
        const itemName = item.itemName || '';
        const countMatch = itemName.match(/(\d+)개/);
        
        return {
          ...item,
          externalVendorSku: item.externalVendorSku || (countMatch ? `SKU-${countMatch[1]}` : `SKU-${Date.now()}`),
          adultOnly: item.adultOnly || 'EVERYONE',
          taxType: item.taxType || 'TAX',
          parallelImported: item.parallelImported || 'NOT_PARALLEL_IMPORTED',
          overseasPurchased: item.overseasPurchased || 'NOT_OVERSEAS_PURCHASED',
          pccNeeded: item.pccNeeded !== undefined ? item.pccNeeded : false,
          emptyBarcode: item.emptyBarcode !== undefined ? item.emptyBarcode : false,
          maximumBuyForPerson: item.maximumBuyForPerson !== undefined ? item.maximumBuyForPerson : 0,
          maximumBuyForPersonPeriod: item.maximumBuyForPersonPeriod !== undefined ? item.maximumBuyForPersonPeriod : 1,
          outboundShippingTimeDay: item.outboundShippingTimeDay !== undefined ? item.outboundShippingTimeDay : 1,
          unitCount: item.unitCount !== undefined ? item.unitCount : 1,
        };
      });
    }

    form.setFieldsValue(updatedValues);
    message.success('모든 필드를 자동으로 채웠습니다.');
  };

  // 배송방법 옵션
  const deliveryMethodOptions = [
    { label: '일반배송(순차배송)', value: 'SEQUENCIAL' },
    { label: '신선냉동', value: 'COLD_FRESH' },
    { label: '주문제작', value: 'MAKE_ORDER' },
    { label: '구매대행', value: 'AGENT_BUY' },
    { label: '설치배송 또는 판매자 직접 전달', value: 'VENDOR_DIRECT' },
  ];

  // 배송비종류 옵션
  const deliveryChargeTypeOptions = [
    { label: '무료배송', value: 'FREE' },
    { label: '유료배송', value: 'NOT_FREE' },
    { label: '착불배송', value: 'CHARGE_RECEIVED' },
    { label: '조건부 무료배송', value: 'CONDITIONAL_FREE' },
  ];

  // 도서산간 배송여부 옵션
  const remoteAreaDeliverableOptions = [
    { label: '도서산간 배송', value: 'Y' },
    { label: '도서산간 배송안함', value: 'N' },
  ];

  // 묶음 배송여부 옵션
  const unionDeliveryTypeOptions = [
    { label: '묶음 배송 가능', value: 'UNION_DELIVERY' },
    { label: '묶음 배송 불가능', value: 'NOT_UNION_DELIVERY' },
  ];

  useEffect(() => {
    if (visible && productData) {
      try {
        // productData.items[0]에서 실제 상품 데이터 가져오기
        const itemData = productData.items && productData.items.length > 0 ? productData.items[0] : null;
        
        // productData를 폼에 설정
        const formValues: any = {
          sellerProductId: productData.sellerProductId,
          displayCategoryCode: productData.displayCategoryCode,
          sellerProductName: productData.sellerProductName,
          vendorId: productData.vendorId,
          saleStartedAt: productData.saleStartedAt ? dayjs(productData.saleStartedAt) : null,
          saleEndedAt: productData.saleEndedAt ? dayjs(productData.saleEndedAt) : null,
          displayProductName: productData.displayProductName,
          brand: productData.brand,
          generalProductName: productData.generalProductName,
          productGroup: productData.productGroup,
          deliveryMethod: productData.deliveryMethod,
          deliveryCompanyCode: productData.deliveryCompanyCode,
          deliveryChargeType: productData.deliveryChargeType,
          deliveryCharge: productData.deliveryCharge,
          freeShipOverAmount: productData.freeShipOverAmount,
          deliveryChargeOnReturn: productData.deliveryChargeOnReturn,
          remoteAreaDeliverable: productData.remoteAreaDeliverable,
          unionDeliveryType: productData.unionDeliveryType,
          returnCenterCode: productData.returnCenterCode,
          returnChargeName: productData.returnChargeName,
          companyContactNumber: productData.companyContactNumber,
          returnZipCode: productData.returnZipCode,
          returnAddress: productData.returnAddress,
          returnAddressDetail: productData.returnAddressDetail,
          returnCharge: productData.returnCharge,
          outboundShippingPlaceCode: productData.outboundShippingPlaceCode,
          vendorUserId: productData.vendorUserId,
          requested: productData.requested,
          extraInfoMessage: productData.extraInfoMessage,
          manufacture: productData.manufacture,
          offerCondition: productData.offerCondition,
          offerDescription: productData.offerDescription,
          bundleInfo: productData.bundleInfo,
          requiredDocuments: productData.requiredDocuments || [],
          items: (productData.items || []).map((item: any) => ({
            ...item,
            status: item.status || '판매중', // status 필드가 없으면 기본값 '판매중' 설정
          })),
          // 상품 정보 필드 추가 - items[0]에서 가져오기
          images: itemData?.images || productData.images || [],
          notices: itemData?.notices || productData.notices || [],
          certifications: itemData?.certifications || productData.certifications || [],
          contents: itemData?.contents || productData.contents || [],
          searchTags: itemData?.searchTags || productData.searchTags || [],
        };

        console.log('[ProductUpdateModal] form.setFieldsValue 호출 전:', {
          itemData: itemData,
          images: formValues.images,
          notices: formValues.notices,
          certifications: formValues.certifications,
          contents: formValues.contents,
          searchTags: formValues.searchTags,
        });

        form.setFieldsValue(formValues);
        
        console.log('[ProductUpdateModal] form.setFieldsValue 호출 후:', {
          images: form.getFieldValue('images'),
          notices: form.getFieldValue('notices'),
          certifications: form.getFieldValue('certifications'),
          contents: form.getFieldValue('contents'),
          searchTags: form.getFieldValue('searchTags'),
        });
        
        setError('');
        // Form.List 리렌더링을 위해 key 업데이트
        setFormKey(prev => {
          const newKey = prev + 1;
          console.log('[ProductUpdateModal] formKey 업데이트:', newKey);
          return newKey;
        });
      } catch (err) {
        console.error('폼 데이터 설정 실패:', err);
        setError('상품 데이터를 폼에 설정하는데 실패했습니다.');
      }
    } else if (visible && !productData) {
      setError('상품 데이터가 없습니다.');
    }
  }, [visible, productData, form]);

  // 팝업이 열릴 때 초기화: 판매방식 선택 탭 표시, 스크롤 0, 옵션 목록 축소
  useEffect(() => {
    if (visible) {
      // 스크롤을 맨 위로 초기화
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [visible]);

  // Form.List 필드 자동 생성 (initialValues가 적용되지 않을 경우 대비)
  useEffect(() => {
    if (visible && productData && formKey > 0) {
      console.log('[ProductUpdateModal] Form.List 필드 자동 생성 useEffect 실행:', { formKey, productDataId: productData.sellerProductId });
      
      const timer = setTimeout(() => {
        // images 필드 생성
        const images = form.getFieldValue('images') || [];
        console.log('[ProductUpdateModal] images 값 확인:', images);
        if (images.length > 0) {
          images.forEach((img: any, index: number) => {
            form.setFieldValue(['images', index], img);
          });
          console.log('[ProductUpdateModal] images 필드 설정 완료');
        }
        
        // notices 필드 생성
        const notices = form.getFieldValue('notices') || [];
        console.log('[ProductUpdateModal] notices 값 확인:', notices);
        if (notices.length > 0) {
          notices.forEach((notice: any, index: number) => {
            form.setFieldValue(['notices', index], notice);
          });
          console.log('[ProductUpdateModal] notices 필드 설정 완료');
        }
        
        // certifications 필드 생성
        const certifications = form.getFieldValue('certifications') || [];
        console.log('[ProductUpdateModal] certifications 값 확인:', certifications);
        if (certifications.length > 0) {
          certifications.forEach((cert: any, index: number) => {
            form.setFieldValue(['certifications', index], cert);
          });
          console.log('[ProductUpdateModal] certifications 필드 설정 완료');
        }
        
        // contents 필드 생성
        const contents = form.getFieldValue('contents') || [];
        console.log('[ProductUpdateModal] contents 값 확인:', contents);
        if (contents.length > 0) {
          contents.forEach((content: any, index: number) => {
            form.setFieldValue(['contents', index], content);
          });
          console.log('[ProductUpdateModal] contents 필드 설정 완료');
        }
      }, 200);
      
      return () => clearTimeout(timer);
    }
  }, [visible, productData, formKey, form]);


  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);
      setError('');

      // 폼 데이터를 API 요청 형식으로 변환
      // values에서 값이 없으면 productData의 기존 값을 사용
      const getValue = (fieldName: string, defaultValue?: any) => {
        return values[fieldName] !== undefined && values[fieldName] !== null 
          ? values[fieldName] 
          : (productData?.[fieldName] !== undefined && productData?.[fieldName] !== null 
              ? productData[fieldName] 
              : defaultValue);
      };

      const requestData: any = {
        sellerProductId: getValue('sellerProductId'),
        displayCategoryCode: getValue('displayCategoryCode'),
        sellerProductName: getValue('sellerProductName'),
        vendorId: getValue('vendorId'),
        saleStartedAt: values.saleStartedAt ? values.saleStartedAt.format('YYYY-MM-DDTHH:mm:ss') : (productData?.saleStartedAt || null),
        saleEndedAt: values.saleEndedAt ? values.saleEndedAt.format('YYYY-MM-DDTHH:mm:ss') : (productData?.saleEndedAt || null),
        displayProductName: getValue('displayProductName'),
        brand: getValue('brand'),
        generalProductName: getValue('generalProductName'),
        productGroup: getValue('productGroup'),
        // 배송 정보 - 필수 필드이므로 기존 값 보장
        deliveryMethod: getValue('deliveryMethod'),
        deliveryCompanyCode: getValue('deliveryCompanyCode'),
        deliveryChargeType: getValue('deliveryChargeType'),
        deliveryCharge: getValue('deliveryCharge', 0),
        freeShipOverAmount: getValue('freeShipOverAmount', 0),
        deliveryChargeOnReturn: getValue('deliveryChargeOnReturn', 0),
        remoteAreaDeliverable: getValue('remoteAreaDeliverable'),
        unionDeliveryType: getValue('unionDeliveryType'),
        outboundShippingPlaceCode: getValue('outboundShippingPlaceCode'),
        // 반품 정보 - 필수 필드이므로 기존 값 보장
        returnCenterCode: getValue('returnCenterCode'),
        returnChargeName: getValue('returnChargeName'),
        companyContactNumber: getValue('companyContactNumber'),
        returnZipCode: getValue('returnZipCode'),
        returnAddress: getValue('returnAddress'),
        returnAddressDetail: getValue('returnAddressDetail'),
        returnCharge: getValue('returnCharge', 0),
        vendorUserId: getValue('vendorUserId'),
        requested: values.requested !== undefined ? values.requested : (productData?.requested !== undefined ? productData.requested : false),
        extraInfoMessage: getValue('extraInfoMessage', ''),
        manufacture: getValue('manufacture'),
        items: values.items || productData?.items || [],
      };

      // items 배열 처리 - sellerProductItemId와 vendorItemId 유지
      if (requestData.items && Array.isArray(requestData.items)) {
        requestData.items = requestData.items.map((item: any, index: number) => {
          const originalItem = productData?.items?.[index];
          return {
            ...item,
            sellerProductItemId: item.sellerProductItemId || originalItem?.sellerProductItemId,
            vendorItemId: item.vendorItemId || originalItem?.vendorItemId,
            // 숫자 필드 변환
            originalPrice: item.originalPrice ? Number(item.originalPrice) : originalItem?.originalPrice,
            salePrice: item.salePrice ? Number(item.salePrice) : originalItem?.salePrice,
            maximumBuyCount: item.maximumBuyCount ? Number(item.maximumBuyCount) : originalItem?.maximumBuyCount,
            maximumBuyForPerson: item.maximumBuyForPerson ? Number(item.maximumBuyForPerson) : originalItem?.maximumBuyForPerson,
            maximumBuyForPersonPeriod: item.maximumBuyForPersonPeriod ? Number(item.maximumBuyForPersonPeriod) : originalItem?.maximumBuyForPersonPeriod,
            outboundShippingTimeDay: item.outboundShippingTimeDay ? Number(item.outboundShippingTimeDay) : originalItem?.outboundShippingTimeDay,
            unitCount: item.unitCount ? Number(item.unitCount) : originalItem?.unitCount,
            pccNeeded: item.pccNeeded !== undefined ? item.pccNeeded : originalItem?.pccNeeded,
            emptyBarcode: item.emptyBarcode !== undefined ? item.emptyBarcode : originalItem?.emptyBarcode,
            // 기존 데이터 유지 (images, attributes, notices, contents 등)
            images: item.images || originalItem?.images || [],
            attributes: item.attributes || originalItem?.attributes || [],
            notices: item.notices || originalItem?.notices || [],
            contents: item.contents || originalItem?.contents || [],
            certifications: item.certifications || originalItem?.certifications || [],
            searchTags: item.searchTags || originalItem?.searchTags || [],
            extraProperties: item.extraProperties || originalItem?.extraProperties || {},
            offerCondition: item.offerCondition || originalItem?.offerCondition || 'NEW',
            offerDescription: item.offerDescription || originalItem?.offerDescription || '',
          };
        });
      }

      // 기존 데이터의 다른 필드들도 유지
      if (productData) {
        Object.keys(productData).forEach((key) => {
          if (!requestData.hasOwnProperty(key) && key !== 'items') {
            requestData[key] = productData[key];
          }
        });
      }

      // null 값 제거 (쿠팡 API는 null을 허용하지 않음)
      const removeNullValues = (obj: any): any => {
        if (obj === null || obj === undefined) {
          return undefined;
        }
        if (Array.isArray(obj)) {
          return obj.map(item => removeNullValues(item)).filter(item => item !== undefined);
        }
        if (typeof obj === 'object') {
          const cleaned: any = {};
          Object.keys(obj).forEach(key => {
            const value = removeNullValues(obj[key]);
            if (value !== undefined && value !== null) {
              cleaned[key] = value;
            }
          });
          return cleaned;
        }
        return obj;
      };

      // 필수 필드가 null이면 기존 값으로 대체 또는 기본값 설정
      const requiredFieldsWithDefaults: Record<string, any> = {
        'deliveryMethod': 'SEQUENCIAL',
        'deliveryChargeType': 'FREE',
        'remoteAreaDeliverable': 'N',
        'unionDeliveryType': 'UNION_DELIVERY',
        'deliveryCharge': 0,
        'deliveryChargeOnReturn': 0,
        'returnCharge': 0,
      };

      Object.keys(requiredFieldsWithDefaults).forEach(field => {
        if (requestData[field] === null || requestData[field] === undefined || requestData[field] === '') {
          // 먼저 productData에서 기존 값 확인
          if (productData?.[field] !== null && productData?.[field] !== undefined && productData[field] !== '') {
            requestData[field] = productData[field];
          } else if (requiredFieldsWithDefaults[field] !== undefined) {
            // 기본값 설정
            requestData[field] = requiredFieldsWithDefaults[field];
          }
        }
      });

      // 반품지 관련 필수 필드 (기본값이 없는 경우)
      const returnRequiredFields = [
        'returnCenterCode', 'returnChargeName', 'companyContactNumber',
        'returnZipCode', 'returnAddress', 'returnAddressDetail',
        'deliveryCompanyCode', 'outboundShippingPlaceCode'
      ];

      returnRequiredFields.forEach(field => {
        if (requestData[field] === null || requestData[field] === undefined || requestData[field] === '') {
          if (productData?.[field] !== null && productData?.[field] !== undefined && productData[field] !== '') {
            requestData[field] = productData[field];
          }
          // 기본값이 없으므로 기존 값이 없으면 그대로 유지 (API에서 에러 발생)
        }
      });

      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiPath = '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products';
      const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}`;

      const requestHeaders: Record<string, string> = {};
      if (selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail?.api_key && selectedStoreDetail?.api_secret) {
        const coupangHeaders = createCoupangRequestHeaders(
          selectedStoreDetail.api_key,
          selectedStoreDetail.api_secret
        );
        Object.assign(requestHeaders, coupangHeaders);
      }
      requestHeaders['X-Target-Base-Url'] = baseUrl;
      requestHeaders['Content-Type'] = 'application/json';

      // null 값 제거 후 변환
      const cleanedData = removeNullValues(requestData);
      const transformedBody = transformCoupangRequestBody(cleanedData);

      const response = await apiClient.put(proxyUrl, transformedBody, { headers: requestHeaders });
      
      if (response.data?.code === 'SUCCESS' || response.status === 200) {
        message.success('상품 수정 요청이 완료되었습니다. 승인 후 반영됩니다.');
        onSuccess();
        onCancel();
        form.resetFields();
      } else {
        throw new Error(response.data?.message || '상품 수정에 실패했습니다.');
      }
    } catch (error: any) {
      console.error('상품 수정 실패:', error);
      let errorMessage = '상품 수정에 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 400) {
          errorMessage = responseMessage || '잘못된 요청입니다. 입력한 데이터를 확인해주세요.';
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `상품 수정에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      setError(errorMessage);
      message.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // editable 필드 확인 헬퍼 함수
  const isFieldEditable = (fieldPath: string, itemIndex?: number): boolean => {
    // 상품등록 모드 (productData가 null)인 경우
    if (!productData) {
      // 상품등록 시 수정 불가능한 시스템 필드
      const systemFields = [
        'sellerProductId', 'vendorId', 'displayCategoryCode',
        'sellerProductItemId', 'vendorItemId'
      ];
      // 시스템 필드는 상품등록 시에도 수정 불가
      if (systemFields.some(field => fieldPath.includes(field))) {
        return false;
      }
      // 나머지는 모두 편집 가능
      return true;
    }
    
    // 상품수정 모드 (productData가 있는 경우)
    
    // 1. 시스템 필드 (생성 후 변경 불가)
    const systemFields = [
      'sellerProductId', 'vendorId', 'displayCategoryCode',
      'sellerProductItemId', 'vendorItemId'
    ];
    if (systemFields.some(field => fieldPath.includes(field))) {
      return false;
    }
    
    // 2. attributes의 editable 확인
    if (fieldPath.includes('attributes')) {
      const items = productData.items || [];
      if (itemIndex !== undefined && items[itemIndex]) {
        const item = items[itemIndex];
        const attrMatch = fieldPath.match(/attributes\[(\d+)\]/);
        if (attrMatch) {
          const attrIndex = parseInt(attrMatch[1]);
          const attr = item.attributes?.[attrIndex];
          // API 응답에서 editable 필드 확인
          if (attr && attr.editable === false) {
            return false;
          }
        }
      }
      // 공통 attributes 확인
      if (items.length > 0 && items[0].attributes) {
        const attrMatch = fieldPath.match(/attributes\[(\d+)\]/);
        if (attrMatch) {
          const attrIndex = parseInt(attrMatch[1]);
          const attr = items[0].attributes[attrIndex];
          if (attr && attr.editable === false) {
            return false;
          }
        }
      }
    }
    
    // 3. 상품 상태에 따른 편집 가능 여부 확인
    // 승인완료 상태에서는 일부 필드만 수정 가능
    const isApproved = productData.status === 'APPROVED' || productData.statusName === '승인완료';
    if (isApproved) {
      // 승인 완료 후에도 수정 가능한 필드 목록
      const editableAfterApproval = [
        'salePrice', 'maximumBuyCount', 'images', 'contents', 'searchTags',
        'displayProductName', 'sellerProductName', 'brand', 'generalProductName',
        'productGroup', 'manufacture', 'deliveryMethod', 'deliveryCompanyCode',
        'deliveryChargeType', 'deliveryCharge', 'freeShipOverAmount',
        'deliveryChargeOnReturn', 'remoteAreaDeliverable', 'unionDeliveryType',
        'outboundShippingPlaceCode', 'returnCenterCode', 'returnChargeName',
        'companyContactNumber', 'returnZipCode', 'returnAddress',
        'returnAddressDetail', 'returnCharge', 'notices', 'certifications',
        'requiredDocuments', 'extraInfoMessage', 'offerCondition', 'offerDescription',
        'saleStartedAt', 'saleEndedAt', 'vendorUserId', 'requested'
      ];
      
      // items 내 필드도 확인
      if (fieldPath.startsWith('items[')) {
        const fieldMatch = fieldPath.match(/items\[\d+\]\.(\w+)/);
        if (fieldMatch) {
          const fieldName = fieldMatch[1];
          // items 내에서 승인 후 수정 가능한 필드
          const editableItemFields = [
            'salePrice', 'originalPrice', 'maximumBuyCount', 'itemName',
            'externalVendorSku', 'barcode', 'modelNo', 'images', 'attributes',
            'notices', 'contents', 'searchTags', 'certifications'
          ];
          return editableItemFields.includes(fieldName);
        }
      }
      
      return editableAfterApproval.some(field => fieldPath.includes(field));
    }
    
    // 4. 승인 요청 전 상태에서는 대부분의 필드 수정 가능
    // 단, 가격/재고는 승인 요청 전에만 수정 가능 (승인 완료 후에는 별도 API 필요)
    const isPendingApproval = productData.status === 'PENDING' || productData.statusName === '승인대기';
    if (isPendingApproval) {
      // 승인 대기 중에는 모든 필드 수정 가능
      return true;
    }
    
    // 5. 기본적으로 편집 가능
    return true;
  };

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>상품 등록</span>
          {!readOnly && <span className="required-label" style={{ fontSize: '12px', color: '#ff4d4f' }}>필수항목</span>}
        </div>
      }
      open={visible}
      onCancel={onCancel}
      width={1400}
      centered
      className="product-update-modal"
      footer={readOnly ? [
        <Button key="close" onClick={onCancel}>
          닫기
        </Button>,
      ] : [
        <Button key="auto-fill" icon={<ThunderboltOutlined />} onClick={autoFillAll}>
          자동입력
        </Button>,
        <Button key="cancel" onClick={onCancel}>
          취소
        </Button>,
        <Button key="save" type="primary" icon={<SaveOutlined />} loading={loading} onClick={handleSave}>
          수정 및 검수 요청
        </Button>,
      ]}
      styles={{
        body: { padding: '0', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
      }}
    >
      <div ref={scrollContainerRef} style={{ maxHeight: '90vh', overflowY: 'auto', padding: '0' }}>
        {!readOnly && error && (
          <Alert
            message="오류"
            description={error}
            type="error"
            showIcon
            style={{ marginBottom: '16px' }}
          />
        )}
        <Form
          key={productData?.sellerProductId || formKey}
          form={form}
          layout="vertical"
          initialValues={{
            requested: true,
            images: (productData?.items && productData.items.length > 0 ? productData.items[0]?.images : null) || productData?.images || [],
            notices: (productData?.items && productData.items.length > 0 ? productData.items[0]?.notices : null) || productData?.notices || [],
            certifications: (productData?.items && productData.items.length > 0 ? productData.items[0]?.certifications : null) || productData?.certifications || [],
            contents: (productData?.items && productData.items.length > 0 ? productData.items[0]?.contents : null) || productData?.contents || [],
            searchTags: (productData?.items && productData.items.length > 0 ? productData.items[0]?.searchTags : null) || productData?.searchTags || [],
          }}
        >
          <style>
            {`
              /* 쿠팡 스타일 form-section */
              .product-update-modal .form-section {
                margin-bottom: 16px;
                border: 1px solid #e8e8e8;
                border-radius: 4px;
                background: #fff;
              }
              .product-update-modal .form-section-border {
                border: 1px solid #e8e8e8;
              }
              .product-update-modal .form-section-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 16px 20px;
                border-bottom: 1px solid #e8e8e8;
                background: #fafafa;
                cursor: pointer;
              }
              .product-update-modal .form-section-header:hover {
                background: #f5f5f5;
              }
              .product-update-modal .form-section-title {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 16px;
                font-weight: 600;
                color: #333;
                flex-wrap: wrap;
              }
              .product-update-modal .form-section-required {
                color: #ff4d4f;
                margin-left: 4px;
              }
              .product-update-modal .form-section-required::before {
                content: '*';
              }
              .product-update-modal .form-section-help {
                margin-left: 8px;
                color: #8c8c8c;
                font-size: 14px;
                cursor: pointer;
              }
              .product-update-modal .form-section-help:hover {
                color: #1890ff;
              }
              .product-update-modal .form-section-btn-collapse {
                background: none;
                border: none;
                cursor: pointer;
                padding: 4px;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #8c8c8c;
              }
              .product-update-modal .form-section-btn-collapse:hover {
                color: #333;
              }
              .product-update-modal .form-section-body {
                padding: 20px;
              }
              .product-update-modal .form-section-footer {
                padding: 12px 20px;
                border-top: 1px solid #f0f0f0;
                background: #fafafa;
                font-size: 12px;
                color: #8c8c8c;
              }
              .product-update-modal .form-section-summary {
                font-size: 12px;
                color: #8c8c8c;
                margin-top: 4px;
                width: 100%;
              }
              .product-update-modal .wrapper {
                padding: 20px;
              }
              .product-update-modal .ant-modal-body {
                overflow-y: auto;
              }
              
              /* Descriptions 스타일 */
              .product-update-modal .ant-descriptions table {
                table-layout: fixed;
                width: 100%;
              }
              .product-update-modal .ant-descriptions tbody tr {
                display: table-row;
              }
              .product-update-modal .ant-descriptions tbody tr td {
                width: 50% !important;
              }
              .product-update-modal .ant-descriptions tbody tr td[colspan="1"] {
                width: 50% !important;
              }
              .product-update-modal .ant-descriptions tbody tr td[colspan="2"] {
                width: 100% !important;
              }
              .product-update-modal .ant-descriptions-item-label {
                width: 200px !important;
                min-width: 200px !important;
                max-width: 200px !important;
                font-weight: 500;
                color: #333;
              }
              .product-update-modal .ant-descriptions {
                margin-bottom: 0;
              }
              .product-update-modal .ant-descriptions-item {
                padding: 12px 16px;
              }
              .product-update-modal .ant-form-item {
                margin-bottom: 0;
              }
              .product-update-modal .ant-form-item-label {
                padding: 0;
              }
              .product-update-modal .ant-form-item-label > label {
                font-weight: 500;
                color: #333;
              }
            `}
            </style>
            <div className="wrapper">
              <FormSection
                id="sales-method"
                title="판매방식 선택"
                required
                defaultCollapsed={false}
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    <Descriptions.Item label="판매방식">
                      <Text type="secondary">판매자배송 / 로켓그로스</Text>
                    </Descriptions.Item>
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    <Descriptions.Item label="판매방식">
                      <Space>
                        <Checkbox disabled checked>판매자배송</Checkbox>
                        <Checkbox>로켓그로스(쿠팡풀필먼트서비스 배송)</Checkbox>
                      </Space>
                    </Descriptions.Item>
                  </Descriptions>
                )}
              </FormSection>
              <FormSection
                id="display-product-name"
                title="노출상품명"
                required
                helpText="실제 쿠팡 판매페이지에서 노출될 상품명입니다."
                defaultCollapsed={false}
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('displayProductName', '노출상품명')}
                    {renderDescriptionItem('sellerProductId', '등록상품ID')}
                    {renderDescriptionItem('vendorId', '판매자ID')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'displayProductName', 
                      '노출상품명', 
                      <Input 
                        maxLength={100} 
                        placeholder={fieldPlaceholders['노출상품명']}
                        onChange={(e) => {
                          if (!e.target.value) {
                            const brand = form.getFieldValue('brand');
                            const generalProductName = form.getFieldValue('generalProductName');
                            if (brand && generalProductName) {
                              form.setFieldsValue({
                                displayProductName: `${brand} ${generalProductName}`.trim(),
                              });
                            }
                          }
                        }}
                      />,
                      1,
                      [{ required: true, message: '노출상품명을 입력해주세요.' }]
                    )}
                    {renderFormFieldInDescriptions('sellerProductId', '등록상품ID', <Input disabled />)}
                    {renderFormFieldInDescriptions('vendorId', '판매자ID', <Input disabled />)}
                  </Descriptions>
                )}
              </FormSection>
              <FormSection
                id="category"
                title="카테고리"
                required
                helpText="카테고리 정보"
                summary={productData?.categoryFullPath || productData?.displayCategoryCode ? `카테고리 코드: ${productData.displayCategoryCode}` : undefined}
                defaultCollapsed={false}
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('displayCategoryCode', '노출카테고리코드')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions('displayCategoryCode', '노출카테고리코드', <InputNumber disabled style={{ width: '100%' }} />)}
                  </Descriptions>
                )}
              </FormSection>
              <FormSection
                id="items"
                title="옵션"
                required
                helpText="상품 옵션 정보"
                defaultCollapsed={false}
              >
                <Form.Item shouldUpdate={(prevValues, currentValues) => prevValues.items !== currentValues.items} noStyle>
                  {() => {
                    const items = form.getFieldValue('items') || productData?.items || [];
                    
                    // 옵션 테이블 컬럼 정의 (editable 체크 포함)
                    const getOptionTableColumns = (itemFields: any[], remove: (index: number) => void) => {
                    return [
                      {
                        title: '옵션명',
                        dataIndex: 'itemName',
                        key: 'itemName',
                        width: 300,
                        align: 'center' as const,
                        render: (_text: string, record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].itemName`, field.name);
                          return (
                            <Form.Item name={[field.name, 'itemName']} style={{ margin: 0 }}>
                              <Input 
                                disabled={!editable}
                                placeholder="예: 200ml_1개"
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '정상가 (원)',
                        dataIndex: 'originalPrice',
                        key: 'originalPrice',
                        width: 141,
                        align: 'center' as const,
                        render: (_text: number, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].originalPrice`, field.name);
                          return (
                            <Form.Item name={[field.name, 'originalPrice']} style={{ margin: 0 }}>
                              <InputNumber 
                                disabled={!editable}
                                min={0}
                                style={{ width: '100%' }}
                                formatter={(value) => value ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''}
                                parser={(value) => value ? value.replace(/\$\s?|(,*)/g, '') : ''}
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '판매가 (원)',
                        dataIndex: 'salePrice',
                        key: 'salePrice',
                        width: 141,
                        align: 'center' as const,
                        render: (_text: number, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].salePrice`, field.name);
                          return (
                            <Form.Item name={[field.name, 'salePrice']} style={{ margin: 0 }} rules={[{ required: true, message: '판매가를 입력해주세요' }]}>
                              <InputNumber 
                                disabled={!editable}
                                min={0}
                                style={{ width: '100%' }}
                                formatter={(value) => value ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''}
                                parser={(value) => value ? value.replace(/\$\s?|(,*)/g, '') : ''}
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '재고수량',
                        dataIndex: 'maximumBuyCount',
                        key: 'maximumBuyCount',
                        width: 141,
                        align: 'center' as const,
                        render: (_text: number, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].maximumBuyCount`, field.name);
                          return (
                            <Form.Item name={[field.name, 'maximumBuyCount']} style={{ margin: 0 }} rules={[{ required: true, message: '재고수량을 입력해주세요' }]}>
                              <InputNumber 
                                disabled={!editable}
                                min={0}
                                max={99999}
                                style={{ width: '100%' }}
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '판매상태',
                        dataIndex: 'status',
                        key: 'status',
                        width: 150,
                        align: 'center' as const,
                        render: (status: string, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].status`, field.name);
                          // Form.Item이 자동으로 값을 관리하므로 value prop 제거
                          // 초기값은 productData에서 가져오거나 기본값 '판매중' 사용
                          const originalItem = productData?.items?.[tableIndex];
                          const initialStatus = originalItem?.status || status || '판매중';
                          return (
                            <Form.Item 
                              name={[field.name, 'status']} 
                              style={{ margin: 0 }}
                              initialValue={initialStatus}
                            >
                              <Select 
                                disabled={!editable}
                                options={[
                                  { label: '판매중', value: '판매중' },
                                  { label: '판매중지', value: '판매중지' },
                                ]}
                                placeholder="판매상태 선택"
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '판매자상품코드',
                        dataIndex: 'externalVendorSku',
                        key: 'externalVendorSku',
                        width: 166,
                        align: 'center' as const,
                        render: (_text: string, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].externalVendorSku`, field.name);
                          return (
                            <Form.Item name={[field.name, 'externalVendorSku']} style={{ margin: 0 }}>
                              <Input 
                                disabled={!editable}
                                placeholder="업체 상품코드"
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '모델 번호',
                        dataIndex: 'modelNo',
                        key: 'modelNo',
                        width: 141,
                        align: 'center' as const,
                        render: (_text: string, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].modelNo`, field.name);
                          return (
                            <Form.Item name={[field.name, 'modelNo']} style={{ margin: 0 }}>
                              <Input 
                                disabled={!editable}
                                placeholder="모델번호"
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '상품 바코드',
                        dataIndex: 'barcode',
                        key: 'barcode',
                        width: 240,
                        align: 'center' as const,
                        render: (_text: string, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}].barcode`, field.name);
                          return (
                            <Form.Item name={[field.name, 'barcode']} style={{ margin: 0 }}>
                              <Input 
                                disabled={!editable}
                                placeholder="바코드"
                              />
                            </Form.Item>
                          );
                        },
                      },
                      {
                        title: '수정 / 삭제',
                        key: 'action',
                        width: 150,
                        align: 'center' as const,
                        fixed: 'right' as const,
                        render: (_text: any, _record: any, tableIndex: number) => {
                          const field = itemFields[tableIndex];
                          if (!field) return null;
                          const editable = isFieldEditable(`items[${field.name}]`, field.name);
                          const canRemove = items.length > 1; // 최소 1개는 유지해야 함
                          return (
                            <Space>
                              <Button 
                                type="link" 
                                size="small"
                                disabled={!editable || readOnly}
                                onClick={() => {
                                  // 수정 기능: 해당 옵션 행으로 스크롤하거나 포커스
                                  message.info('옵션 정보를 직접 수정할 수 있습니다.');
                                }}
                              >
                                수정
                              </Button>
                              <Button 
                                type="link" 
                                danger
                                size="small"
                                icon={<DeleteOutlined />}
                                disabled={!editable || !canRemove || readOnly}
                                onClick={() => {
                                  Modal.confirm({
                                    title: '옵션 삭제',
                                    content: '이 옵션을 삭제하시겠습니까?',
                                    okText: '삭제',
                                    okType: 'danger',
                                    cancelText: '취소',
                                    onOk: () => {
                                      remove(field.name);
                                      message.success('옵션이 삭제되었습니다.');
                                    },
                                  });
                                }}
                              >
                                삭제
                              </Button>
                            </Space>
                          );
                        },
                      },
                    ];
                  };

                  return (
                    <div>
                      <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>
                          옵션 목록 (총 <span style={{ color: '#0073e9' }}>{items.length}</span> 개)
                        </div>
                        {!readOnly && items.length > 0 && (
                          <BatchApplyToolbar form={form} />
                        )}
                      </div>
                      {items.length > 0 ? (
                        <Form.List name="items">
                          {(itemFields, { remove }) => (
                            <Table
                              columns={getOptionTableColumns(itemFields, remove)}
                              dataSource={itemFields.map((field) => {
                                const item = form.getFieldValue(['items', field.name]) || {};
                                return { ...item, key: field.key };
                              })}
                              pagination={false}
                              scroll={{ x: 1200 }}
                              size="small"
                              bordered
                            />
                          )}
                        </Form.List>
                      ) : (
                        <Empty description="옵션이 없습니다." />
                      )}
                    </div>
                  );
                  }}
                </Form.Item>
              </FormSection>
              <FormSection
                id="sales"
                title="판매 정보"
                defaultCollapsed={true}
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('saleStartedAt', '판매시작일시', 'date')}
                    {renderDescriptionItem('saleEndedAt', '판매종료일시', 'date')}
                    {renderDescriptionItem('vendorUserId', '실사용자아이디(쿠팡 WING 아이디)')}
                    {renderDescriptionItem('requested', '자동승인요청여부', 'boolean')}
                    {renderDescriptionItem('offerCondition', '상품상태')}
                    {renderDescriptionItem('offerDescription', '중고상품 상세설명')}
                    {renderDescriptionItem('extraInfoMessage', '주문제작 안내 메시지')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'saleStartedAt', 
                      '판매시작일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매시작일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매시작일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleStartedAt: dayjs() });
                        message.success('판매시작일시를 현재 시간으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'saleEndedAt', 
                      '판매종료일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매종료일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매종료일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleEndedAt: dayjs('2099-01-01 23:59:59') });
                        message.success('판매종료일시를 2099년으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'vendorUserId', 
                      '실사용자아이디(쿠팡 WING 아이디)', 
                      <Input placeholder={fieldPlaceholders['실사용자아이디']} />,
                      1,
                      [{ required: true, message: '실사용자아이디를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingUserId = productData?.vendorUserId;
                        if (existingUserId) {
                          form.setFieldsValue({ vendorUserId: existingUserId });
                          message.success('기존 실사용자아이디를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 실사용자아이디 정보가 없습니다.');
                        }
                      }
                    )}
                    <Descriptions.Item label={renderLabelWithHelp('자동승인요청여부')} span={1}>
                      <Form.Item name="requested" style={{ marginBottom: 0 }} valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Descriptions.Item>
                    {renderFormFieldInDescriptions(
                      'offerCondition', 
                      '상품상태', 
                      <Select 
                        options={[
                          { label: '신상품', value: 'NEW' },
                          { label: '중고상품', value: 'USED' },
                        ]} 
                        placeholder="상품상태를 선택하세요"
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'offerDescription', 
                      '중고상품 상세설명', 
                      <TextArea 
                        rows={3} 
                        maxLength={700}
                        placeholder={fieldPlaceholders['중고상품 상세설명']} 
                      />,
                      1,
                      [],
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        offerCondition을 중고로 입력한 경우에만 작성합니다. (700자 제한)
                      </Text>
                    )}
                    {renderFormFieldInDescriptions('extraInfoMessage', '주문제작 안내 메시지', <TextArea rows={3} placeholder={fieldPlaceholders['주문제작 안내 메시지']} />)}
                  </Descriptions>
                )}
              </FormSection>
              <FormSection
                id="product-main-info"
                title="상품 주요 정보"
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('brand', '브랜드')}
                    {renderDescriptionItem('manufacture', '제조사')}
                    {renderDescriptionItem('generalProductName', '제품명')}
                    {renderDescriptionItem('productGroup', '상품군')}
                    {renderDescriptionItem('bundleInfo', '번들상품 구분')}
                    {renderDescriptionItem('saleStartedAt', '판매시작일시', 'date')}
                    {renderDescriptionItem('saleEndedAt', '판매종료일시', 'date')}
                    {renderDescriptionItem('vendorUserId', '실사용자아이디(쿠팡 WING 아이디)')}
                    {renderDescriptionItem('requested', '자동승인요청여부', 'boolean')}
                    {renderDescriptionItem('offerCondition', '상품상태')}
                    {renderDescriptionItem('offerDescription', '중고상품 상세설명')}
                    {renderDescriptionItem('extraInfoMessage', '주문제작 안내 메시지')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'brand', 
                      '브랜드', 
                      <Input 
                        placeholder={fieldPlaceholders['브랜드']}
                        onChange={(e) => {
                          const brand = e.target.value;
                          const generalProductName = form.getFieldValue('generalProductName');
                          const currentDisplayProductName = form.getFieldValue('displayProductName');
                          const brandAndProduct = brand && generalProductName ? `${brand} ${generalProductName}`.trim() : '';
                          
                          if (brand && generalProductName && (!currentDisplayProductName || currentDisplayProductName === brandAndProduct)) {
                            form.setFieldsValue({
                              displayProductName: brandAndProduct,
                            });
                          }
                        }}
                      />,
                      1,
                      [],
                      undefined,
                      () => {
                        const brand = form.getFieldValue('brand');
                        const generalProductName = form.getFieldValue('generalProductName');
                        const currentDisplayProductName = form.getFieldValue('displayProductName');
                        
                        if (brand && generalProductName && !currentDisplayProductName) {
                          form.setFieldsValue({
                            displayProductName: `${brand} ${generalProductName}`.trim(),
                          });
                          message.success('브랜드와 제품명을 조합하여 노출상품명을 자동 생성했습니다.');
                        } else if (!brand || !generalProductName) {
                          message.warning('브랜드와 제품명을 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'manufacture', 
                      '제조사', 
                      <Input placeholder={fieldPlaceholders['제조사']} />,
                      1,
                      [],
                      undefined,
                      () => {
                        const brand = form.getFieldValue('brand');
                        if (brand) {
                          form.setFieldsValue({ manufacture: brand });
                          message.success('브랜드를 제조사로 자동 입력했습니다.');
                        } else {
                          message.warning('브랜드를 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'generalProductName', 
                      '제품명', 
                      <Input 
                        placeholder={fieldPlaceholders['제품명']}
                        onChange={(e) => {
                          const generalProductName = e.target.value;
                          const brand = form.getFieldValue('brand');
                          const currentDisplayProductName = form.getFieldValue('displayProductName');
                          const brandAndProduct = brand && generalProductName ? `${brand} ${generalProductName}`.trim() : '';
                          
                          if (brand && generalProductName && (!currentDisplayProductName || currentDisplayProductName === brandAndProduct)) {
                            form.setFieldsValue({
                              displayProductName: brandAndProduct,
                            });
                          }
                        }}
                      />,
                      1,
                      [],
                      undefined,
                      () => {
                        const brand = form.getFieldValue('brand');
                        const generalProductName = form.getFieldValue('generalProductName');
                        const currentDisplayProductName = form.getFieldValue('displayProductName');
                        
                        if (brand && generalProductName && !currentDisplayProductName) {
                          form.setFieldsValue({
                            displayProductName: `${brand} ${generalProductName}`.trim(),
                          });
                          message.success('브랜드와 제품명을 조합하여 노출상품명을 자동 생성했습니다.');
                        } else if (!brand || !generalProductName) {
                          message.warning('브랜드와 제품명을 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions('productGroup', '상품군', <Input placeholder={fieldPlaceholders['상품군']} />)}
                    {renderFormFieldInDescriptions(
                      ['bundleInfo', 'bundleType'], 
                      '번들상품 구분', 
                      <Select 
                        options={[
                          { label: '단일구성상품', value: 'SINGLE' },
                          { label: '혼합구성상품', value: 'AB' },
                        ]} 
                        placeholder="번들상품 구분을 선택하세요"
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'saleStartedAt', 
                      '판매시작일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매시작일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매시작일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleStartedAt: dayjs() });
                        message.success('판매시작일시를 현재 시간으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'saleEndedAt', 
                      '판매종료일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매종료일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매종료일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleEndedAt: dayjs('2099-01-01 23:59:59') });
                        message.success('판매종료일시를 2099년으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'vendorUserId', 
                      '실사용자아이디(쿠팡 WING 아이디)', 
                      <Input placeholder={fieldPlaceholders['실사용자아이디']} />,
                      1,
                      [{ required: true, message: '실사용자아이디를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingUserId = productData?.vendorUserId;
                        if (existingUserId) {
                          form.setFieldsValue({ vendorUserId: existingUserId });
                          message.success('기존 실사용자아이디를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 실사용자아이디 정보가 없습니다.');
                        }
                      }
                    )}
                    <Descriptions.Item label={renderLabelWithHelp('자동승인요청여부')} span={1}>
                      <Form.Item name="requested" style={{ marginBottom: 0 }} valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Descriptions.Item>
                    {renderFormFieldInDescriptions(
                      'offerCondition', 
                      '상품상태', 
                      <Select 
                        options={[
                          { label: '신상품', value: 'NEW' },
                          { label: '중고상품', value: 'USED' },
                        ]} 
                        placeholder="상품상태를 선택하세요"
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'offerDescription', 
                      '중고상품 상세설명', 
                      <TextArea 
                        rows={3} 
                        maxLength={700}
                        placeholder={fieldPlaceholders['중고상품 상세설명']} 
                      />,
                      1,
                      [],
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        offerCondition을 중고로 입력한 경우에만 작성합니다. (700자 제한)
                      </Text>
                    )}
                    {renderFormFieldInDescriptions('extraInfoMessage', '주문제작 안내 메시지', <TextArea rows={3} placeholder={fieldPlaceholders['주문제작 안내 메시지']} />)}
                  </Descriptions>
                )}
              </FormSection>
              <Form.Item shouldUpdate={(prevValues, currentValues) => 
                prevValues.deliveryMethod !== currentValues.deliveryMethod ||
                prevValues.deliveryChargeType !== currentValues.deliveryChargeType ||
                prevValues.deliveryCompanyCode !== currentValues.deliveryCompanyCode ||
                prevValues.deliveryCharge !== currentValues.deliveryCharge
              } noStyle>
                {() => {
                  const deliveryMethod = form.getFieldValue('deliveryMethod') || productData?.deliveryMethod || '-';
                  const deliveryChargeType = form.getFieldValue('deliveryChargeType') || productData?.deliveryChargeType || '-';
                  const deliveryCompanyCode = form.getFieldValue('deliveryCompanyCode') || productData?.deliveryCompanyCode || '-';
                  const deliveryCharge = form.getFieldValue('deliveryCharge') || productData?.deliveryCharge || 0;
                  const summary = `${deliveryMethod} / ${deliveryChargeType} / ${deliveryCompanyCode} / ${deliveryCharge === 0 ? '무료배송' : deliveryCharge ? `${deliveryCharge.toLocaleString()}원` : '-'}`;
                  
                  return (
                    <FormSection
                      id="delivery"
                      title="배송"
                      required
                      helpText="배송 정보"
                      summary={summary}
                      defaultCollapsed={true}
                    >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('deliveryMethod', '배송방법')}
                    {renderDescriptionItem('deliveryCompanyCode', '택배사 코드')}
                    {renderDescriptionItem('deliveryChargeType', '배송비종류')}
                    {renderDescriptionItem('deliveryCharge', '기본배송비', 'number')}
                    {renderDescriptionItem('freeShipOverAmount', '무료배송을 위한 조건 금액', 'number')}
                    {renderDescriptionItem('deliveryChargeOnReturn', '초도반품배송비', 'number')}
                    {renderDescriptionItem('remoteAreaDeliverable', '도서산간 배송여부')}
                    {renderDescriptionItem('unionDeliveryType', '묶음 배송여부')}
                    {renderDescriptionItem('outboundShippingPlaceCode', '출고지주소코드', 'number')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'deliveryMethod', 
                      '배송방법', 
                      <Select options={deliveryMethodOptions} placeholder="배송방법을 선택하세요" />,
                      1,
                      [{ required: true, message: '배송방법을 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ deliveryMethod: 'SEQUENCIAL' });
                        message.success('일반배송(순차배송)으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'deliveryCompanyCode', 
                      '택배사 코드', 
                      <Input placeholder={fieldPlaceholders['택배사 코드']} />,
                      1,
                      [{ required: true, message: '택배사 코드를 입력해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ deliveryCompanyCode: 'KGB' });
                        message.success('택배사 코드를 KGB로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'deliveryChargeType', 
                      '배송비종류', 
                      <Select options={deliveryChargeTypeOptions} placeholder="배송비종류를 선택하세요" />,
                      1,
                      [{ required: true, message: '배송비종류를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ deliveryChargeType: 'FREE' });
                        message.success('무료배송으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'deliveryCharge', 
                      '기본배송비', 
                      <Space.Compact style={{ width: '100%' }}>
                        <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['기본배송비']} />
                        <Button disabled style={{ pointerEvents: 'none' }}>원</Button>
                      </Space.Compact>,
                      1,
                      [{ required: true, message: '기본배송비를 입력해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ deliveryCharge: 0 });
                        message.success('기본배송비를 0원으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'freeShipOverAmount', 
                      '무료배송을 위한 조건 금액', 
                      <Space.Compact style={{ width: '100%' }}>
                        <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['무료배송을 위한 조건 금액']} />
                        <Button disabled style={{ pointerEvents: 'none' }}>원</Button>
                      </Space.Compact>,
                      1,
                      [],
                      undefined,
                      () => {
                        form.setFieldsValue({ freeShipOverAmount: 0 });
                        message.success('조건부 무료배송 금액을 0원으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'deliveryChargeOnReturn', 
                      '초도반품배송비', 
                      <Space.Compact style={{ width: '100%' }}>
                        <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['초도반품배송비']} />
                        <Button disabled style={{ pointerEvents: 'none' }}>원</Button>
                      </Space.Compact>,
                      1,
                      [{ required: true, message: '초도반품배송비를 입력해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ deliveryChargeOnReturn: 0 });
                        message.success('초도반품배송비를 0원으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'remoteAreaDeliverable', 
                      '도서산간 배송여부', 
                      <Select options={remoteAreaDeliverableOptions} placeholder="도서산간 배송여부를 선택하세요" />,
                      1,
                      [{ required: true, message: '도서산간 배송여부를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ remoteAreaDeliverable: 'N' });
                        message.success('도서산간 배송안함으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'unionDeliveryType', 
                      '묶음 배송여부', 
                      <Select options={unionDeliveryTypeOptions} placeholder="묶음 배송여부를 선택하세요" />,
                      1,
                      [{ required: true, message: '묶음 배송여부를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ unionDeliveryType: 'UNION_DELIVERY' });
                        message.success('묶음 배송 가능으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'outboundShippingPlaceCode', 
                      '출고지주소코드', 
                      <InputNumber style={{ width: '100%' }} placeholder={fieldPlaceholders['출고지주소코드']} />,
                      1,
                      [{ required: true, message: '출고지주소코드를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingCode = productData?.outboundShippingPlaceCode;
                        if (existingCode) {
                          form.setFieldsValue({ outboundShippingPlaceCode: existingCode });
                          message.success('기존 출고지주소코드를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 출고지주소코드 정보가 없습니다.');
                        }
                      }
                    )}
                  </Descriptions>
                )}
                    </FormSection>
                  );
                }}
              </Form.Item>
              <Form.Item shouldUpdate={(prevValues, currentValues) => 
                prevValues.returnChargeName !== currentValues.returnChargeName ||
                prevValues.deliveryChargeOnReturn !== currentValues.deliveryChargeOnReturn ||
                prevValues.returnCharge !== currentValues.returnCharge
              } noStyle>
                {() => {
                  const returnChargeName = form.getFieldValue('returnChargeName') || productData?.returnChargeName || '-';
                  const deliveryChargeOnReturn = form.getFieldValue('deliveryChargeOnReturn') || productData?.deliveryChargeOnReturn || 0;
                  const returnCharge = form.getFieldValue('returnCharge') || productData?.returnCharge || 0;
                  const summary = `반품지(${returnChargeName}) / 초도반품비(${deliveryChargeOnReturn ? `${deliveryChargeOnReturn.toLocaleString()}원` : '-'}) / 반품배송비(${returnCharge ? `${returnCharge.toLocaleString()}원` : '-'})`;
                  
                  return (
                    <FormSection
                      id="return"
                      title="반품/교환"
                      required
                      helpText="반품/교환 정보"
                      summary={summary}
                      defaultCollapsed={true}
                    >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('returnCenterCode', '반품지센터코드')}
                    {renderDescriptionItem('returnChargeName', '반품지담당자명')}
                    {renderDescriptionItem('companyContactNumber', '반품지연락처')}
                    {renderDescriptionItem('returnZipCode', '반품지우편번호')}
                    {renderDescriptionItem('returnAddress', '반품지주소')}
                    {renderDescriptionItem('returnAddressDetail', '반품지주소상세')}
                    {renderDescriptionItem('returnCharge', '반품배송비', 'number')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'returnCenterCode', 
                      '반품지센터코드', 
                      <Input placeholder={fieldPlaceholders['반품지센터코드']} />,
                      1,
                      [{ required: true, message: '반품지센터코드를 입력해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ returnCenterCode: 'NO_RETURN_CENTERCODE' });
                        message.success('반품지센터코드를 NO_RETURN_CENTERCODE로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'returnChargeName', 
                      '반품지담당자명', 
                      <Input placeholder={fieldPlaceholders['반품지담당자명']} />,
                      1,
                      [{ required: true, message: '반품지담당자명을 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingName = productData?.returnChargeName;
                        if (existingName) {
                          form.setFieldsValue({ returnChargeName: existingName });
                          message.success('기존 반품지담당자명을 자동 입력했습니다.');
                        } else {
                          message.warning('기존 반품지담당자명 정보가 없습니다.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'companyContactNumber', 
                      '반품지연락처', 
                      <Input placeholder={fieldPlaceholders['반품지연락처']} />,
                      1,
                      [{ required: true, message: '반품지연락처를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingContact = productData?.companyContactNumber;
                        if (existingContact) {
                          form.setFieldsValue({ companyContactNumber: existingContact });
                          message.success('기존 반품지연락처를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 반품지연락처 정보가 없습니다.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'returnZipCode', 
                      '반품지우편번호', 
                      <Input placeholder={fieldPlaceholders['반품지우편번호']} />,
                      1,
                      [{ required: true, message: '반품지우편번호를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingZipCode = productData?.returnZipCode;
                        if (existingZipCode) {
                          form.setFieldsValue({ returnZipCode: existingZipCode });
                          message.success('기존 반품지우편번호를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 반품지우편번호 정보가 없습니다.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'returnAddress', 
                      '반품지주소', 
                      <Input placeholder={fieldPlaceholders['반품지주소']} />,
                      1,
                      [{ required: true, message: '반품지주소를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingAddress = productData?.returnAddress;
                        if (existingAddress) {
                          form.setFieldsValue({ returnAddress: existingAddress });
                          message.success('기존 반품지주소를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 반품지주소 정보가 없습니다.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'returnAddressDetail', 
                      '반품지주소상세', 
                      <Input placeholder={fieldPlaceholders['반품지주소상세']} />,
                      1,
                      [{ required: true, message: '반품지주소상세를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingAddressDetail = productData?.returnAddressDetail;
                        if (existingAddressDetail) {
                          form.setFieldsValue({ returnAddressDetail: existingAddressDetail });
                          message.success('기존 반품지주소상세를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 반품지주소상세 정보가 없습니다.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'returnCharge', 
                      '반품배송비', 
                      <Space.Compact style={{ width: '100%' }}>
                        <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['반품배송비']} />
                        <Button disabled style={{ pointerEvents: 'none' }}>원</Button>
                      </Space.Compact>,
                      1,
                      [{ required: true, message: '반품배송비를 입력해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ returnCharge: 0 });
                        message.success('반품배송비를 0원으로 자동 설정했습니다.');
                      }
                    )}
                  </Descriptions>
                )}
                    </FormSection>
                  );
                }}
              </Form.Item>
              <FormSection
                id="product-image"
                title="상품이미지"
                required
                helpText="상품 이미지"
                defaultCollapsed={false}
              >
                {readOnly ? (
                  <div style={{ padding: '16px 0' }}>
                    {(() => {
                      const images = form.getFieldValue('images') || [];
                      const representationImages = images.filter((img: any) => img?.imageType === 'REPRESENTATION');
                      const additionalImages = images.filter((img: any) => img?.imageType !== 'REPRESENTATION');
                      
                      return (
                        <>
                          <div style={{ marginBottom: '24px' }}>
                            <Divider orientation="left">대표이미지</Divider>
                            {representationImages.length === 0 ? (
                              <Text type="secondary">등록된 대표이미지가 없습니다.</Text>
                            ) : (
                              <div style={{ marginBottom: '16px' }}>
                                {representationImages.map((_image: any, index: number) => {
                                  const originalIndex = images.findIndex((img: any) => img === _image);
                                  return (
                                    <div key={index} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                                      <Descriptions column={2} bordered>
                                        {renderDescriptionItem(['images', originalIndex, 'imageOrder'], '이미지표시순서')}
                                        {renderDescriptionItem(['images', originalIndex, 'imageType'], '이미지타입')}
                                        {renderDescriptionItem(['images', originalIndex, 'cdnPath'], '쿠팡CDN경로')}
                                        {renderDescriptionItem(['images', originalIndex, 'vendorPath'], '업체이미지경로')}
                                      </Descriptions>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <div style={{ marginBottom: '24px' }}>
                            <Divider orientation="left">추가이미지 ({additionalImages.length}/9)</Divider>
                            {additionalImages.length === 0 ? (
                              <Text type="secondary">등록된 추가이미지가 없습니다.</Text>
                            ) : (
                              <div style={{ marginBottom: '16px' }}>
                                {additionalImages.map((_image: any, index: number) => {
                                  const originalIndex = images.findIndex((img: any) => img === _image);
                                  return (
                                    <div key={index} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                                      <Descriptions column={2} bordered>
                                        {renderDescriptionItem(['images', originalIndex, 'imageOrder'], '이미지표시순서')}
                                        {renderDescriptionItem(['images', originalIndex, 'imageType'], '이미지타입')}
                                        {renderDescriptionItem(['images', originalIndex, 'cdnPath'], '쿠팡CDN경로')}
                                        {renderDescriptionItem(['images', originalIndex, 'vendorPath'], '업체이미지경로')}
                                      </Descriptions>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <Form.List name="images">
                    {(imageFields, { add: addImage, remove: removeImage }) => {
                      const representationFields = imageFields.filter((field) => {
                        const imageType = form.getFieldValue(['images', field.name, 'imageType']);
                        return imageType === 'REPRESENTATION';
                      });
                      const additionalFields = imageFields.filter((field) => {
                        const imageType = form.getFieldValue(['images', field.name, 'imageType']);
                        return imageType !== 'REPRESENTATION';
                      });
                      
                      return (
                        <>
                          <div style={{ marginBottom: '24px' }}>
                            <Divider orientation="left">대표이미지 <span className="form-section-required"></span></Divider>
                            {representationFields.length === 0 ? (
                              <Text type="secondary">등록된 대표이미지가 없습니다.</Text>
                            ) : (
                              <div style={{ marginBottom: '16px' }}>
                                {representationFields.map((imageField) => (
                                  <div key={imageField.key} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
                                      <Text strong>대표이미지</Text>
                                      <Button type="link" danger size="small" icon={<DeleteOutlined />} onClick={() => removeImage(imageField.name)}>
                                        삭제
                                      </Button>
                                    </div>
                                    <Form.Item name={[imageField.name, 'imageOrder']} label={renderLabelWithHelp('이미지표시순서', undefined, true)} required>
                                      <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['이미지표시순서']} />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'imageType']} label={renderLabelWithHelp('이미지타입', undefined, true)} required>
                                      <Select 
                                        options={[
                                          { label: '정사각형 대표이미지', value: 'REPRESENTATION' },
                                          { label: '기타이미지', value: 'DETAIL' },
                                          { label: '중고상태 이미지', value: 'USED_PRODUCT' },
                                        ]} 
                                        placeholder="이미지타입을 선택하세요"
                                      />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'cdnPath']} label={renderLabelWithHelp('쿠팡CDN경로', undefined, false)}>
                                      <Input placeholder={fieldPlaceholders['쿠팡CDN경로']} />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'vendorPath']} label={renderLabelWithHelp('업체이미지경로', undefined, false)}>
                                      <Input placeholder={fieldPlaceholders['업체이미지경로']} />
                                    </Form.Item>
                                  </div>
                                ))}
                              </div>
                            )}
                            <Form.Item>
                              <Button 
                                type="dashed" 
                                onClick={() => {
                                  const newImage = { imageType: 'REPRESENTATION', imageOrder: 0 };
                                  addImage(newImage);
                                }} 
                                block 
                                icon={<PlusOutlined />}
                              >
                                대표이미지 추가
                              </Button>
                            </Form.Item>
                          </div>
                          <div style={{ marginBottom: '24px' }}>
                            <Divider orientation="left">추가이미지 ({additionalFields.length}/9)</Divider>
                            {additionalFields.length === 0 ? (
                              <Text type="secondary">등록된 추가이미지가 없습니다.</Text>
                            ) : (
                              <div style={{ marginBottom: '16px' }}>
                                {additionalFields.map((imageField) => (
                                  <div key={imageField.key} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
                                      <Text strong>이미지 {imageField.name + 1}</Text>
                                      <Button type="link" danger size="small" icon={<DeleteOutlined />} onClick={() => removeImage(imageField.name)}>
                                        삭제
                                      </Button>
                                    </div>
                                    <Form.Item name={[imageField.name, 'imageOrder']} label={renderLabelWithHelp('이미지표시순서', undefined, true)} required>
                                      <InputNumber min={0} style={{ width: '100%' }} placeholder={fieldPlaceholders['이미지표시순서']} />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'imageType']} label={renderLabelWithHelp('이미지타입', undefined, true)} required>
                                      <Select 
                                        options={[
                                          { label: '정사각형 대표이미지', value: 'REPRESENTATION' },
                                          { label: '기타이미지', value: 'DETAIL' },
                                          { label: '중고상태 이미지', value: 'USED_PRODUCT' },
                                        ]} 
                                        placeholder="이미지타입을 선택하세요"
                                      />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'cdnPath']} label={renderLabelWithHelp('쿠팡CDN경로', undefined, false)}>
                                      <Input placeholder={fieldPlaceholders['쿠팡CDN경로']} />
                                    </Form.Item>
                                    <Form.Item name={[imageField.name, 'vendorPath']} label={renderLabelWithHelp('업체이미지경로', undefined, false)}>
                                      <Input placeholder={fieldPlaceholders['업체이미지경로']} />
                                    </Form.Item>
                                  </div>
                                ))}
                              </div>
                            )}
                            <Form.Item>
                              <Button 
                                type="dashed" 
                                onClick={() => {
                                  const newImage = { imageType: 'DETAIL', imageOrder: additionalFields.length + 1 };
                                  addImage(newImage);
                                }} 
                                block 
                                icon={<PlusOutlined />}
                                disabled={additionalFields.length >= 9}
                              >
                                추가이미지 추가
                              </Button>
                            </Form.Item>
                          </div>
                        </>
                      );
                    }}
                  </Form.List>
                )}
              </FormSection>
              <FormSection
                id="contents"
                title="상세설명"
                required
                helpText="상품 상세 설명"
                defaultCollapsed={true}
              >
                {readOnly ? (
                  <div style={{ padding: '16px 0' }}>
                    <Divider orientation="left">상세 컨텐츠</Divider>
                    {(() => {
                      const contents = form.getFieldValue('contents') || [];
                      if (contents.length === 0) {
                        return <Text type="secondary">등록된 컨텐츠가 없습니다.</Text>;
                      }
                      return (
                        <div style={{ marginBottom: '16px' }}>
                          {contents.map((content: any, index: number) => {
                            const contentDetails = content?.contentDetails || [];
                            const firstImage = contentDetails.find((detail: any) => detail?.detailType === 'IMAGE');
                            
                            // 이미지 태그에서 src 추출 및 URL 처리
                            const imageTag = firstImage?.content || '';
                            const imageSrc = getImageUrl(imageTag);
                            
                            return (
                              <div key={index} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                                <Descriptions column={2} bordered>
                                  {renderDescriptionItem(['contents', index, 'contentsType'], '컨텐츠 타입')}
                                  {imageSrc && (
                                    <Descriptions.Item label="이미지 미리보기">
                                      <img 
                                        src={imageSrc} 
                                        alt={`컨텐츠 ${index + 1}`}
                                        style={{ maxWidth: '200px', maxHeight: '200px', objectFit: 'contain' }}
                                        onError={(e) => {
                                          console.error('[ProductUpdateModal] 이미지 로드 실패:', imageSrc, '원본 태그:', imageTag);
                                          (e.target as HTMLImageElement).style.display = 'none';
                                        }}
                                        onLoad={() => {
                                          console.log('[ProductUpdateModal] 이미지 로드 성공:', imageSrc);
                                        }}
                                      />
                                    </Descriptions.Item>
                                  )}
                                </Descriptions>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div style={{ padding: '16px 0' }}>
                    <Button 
                      type="primary" 
                      onClick={() => setContentModalVisible(true)}
                      icon={<PlusOutlined />}
                    >
                      수정하기
                    </Button>
                  </div>
                )}
              </FormSection>
              {/* 상세설명 편집 팝업 */}
              <Modal
                title="상세설명 편집"
                open={contentModalVisible}
                onCancel={() => setContentModalVisible(false)}
                width={1200}
                footer={null}
                style={{ top: 20 }}
              >
                <div style={{ padding: '16px 0' }}>
                  <div style={{ marginBottom: '16px', display: 'flex', gap: '8px' }}>
                    <Button 
                      type="primary"
                      onClick={() => {
                        const contents = form.getFieldValue('contents') || [];
                        const newContent = {
                          contentsType: 'IMAGE',
                          contentDetails: [{ detailType: 'IMAGE', content: '' }]
                        };
                        form.setFieldsValue({
                          contents: [...contents, newContent]
                        });
                        message.success('이미지 컨텐츠가 추가되었습니다.');
                      }}
                    >
                      이미지 추가
                    </Button>
                    <Button
                      onClick={() => {
                        const contents = form.getFieldValue('contents') || [];
                        const newContent = {
                          contentsType: 'HTML',
                          contentDetails: [{ detailType: 'TEXT', content: '' }]
                        };
                        form.setFieldsValue({
                          contents: [...contents, newContent]
                        });
                        message.success('텍스트(HTML) 컨텐츠가 추가되었습니다.');
                      }}
                    >
                      텍스트(HTML) 추가
                    </Button>
                  </div>
                  
                  <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f5f5f5', borderRadius: '4px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>컨텐츠의 순서를 바꾸시려면 왼쪽의</span>
                      <span style={{ fontSize: '16px' }}>⋮⋮</span>
                      <span>를 원하는 위치로 끌어다 놓으세요.(드래그 앤 드롭)</span>
                    </div>
                  </div>
                  
                  <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Space>
                      <Button 
                        onClick={() => {
                          message.info('전체 다운로드 기능은 준비 중입니다.');
                        }}
                      >
                        전체 다운로드
                      </Button>
                      <Button 
                        danger
                        onClick={() => {
                          form.setFieldsValue({ contents: [] });
                          message.success('모든 컨텐츠가 삭제되었습니다.');
                        }}
                      >
                        전체 삭제
                      </Button>
                    </Space>
                    <Space>
                      <Button.Group>
                        <Button 
                          type={imageSizeMode === 'actual' ? 'default' : 'primary'}
                          onClick={() => setImageSizeMode('actual')}
                        >
                          실제크기
                        </Button>
                        <Button 
                          type={imageSizeMode === 'reduced' ? 'default' : 'primary'}
                          onClick={() => setImageSizeMode('reduced')}
                        >
                          축소크기
                        </Button>
                      </Button.Group>
                    </Space>
                  </div>
                  
                  <Form.List name="contents">
                    {(contentFields, { remove: removeContent }) => {
                      const contents = form.getFieldValue('contents') || [];
                      return (
                        <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                          {contentFields.map((field, index) => {
                            const content = contents[index];
                            const contentDetails = content?.contentDetails || [];
                            const firstImage = contentDetails.find((detail: any) => detail?.detailType === 'IMAGE');
                            
                            return (
                              <div 
                                key={field.key} 
                                style={{ 
                                  marginBottom: '16px', 
                                  padding: '16px', 
                                  border: '1px solid #d9d9d9', 
                                  borderRadius: '6px',
                                  backgroundColor: '#fff',
                                  display: 'flex',
                                  gap: '12px'
                                }}
                              >
                                <div style={{ 
                                  display: 'flex', 
                                  flexDirection: 'column', 
                                  alignItems: 'center', 
                                  cursor: 'move',
                                  padding: '8px 4px',
                                  color: '#999'
                                }}>
                                  <div>⋮</div>
                                  <div style={{ margin: '4px 0' }}>⋮</div>
                                  <div>⋮</div>
                                </div>
                                
                                <div style={{ flex: 1 }}>
                                  <div style={{ marginBottom: '12px' }}>
                                    <Form.Item 
                                      name={[field.name, 'contentsType']}
                                      style={{ margin: 0 }}
                                      rules={[{ required: true, message: '컨텐츠 타입을 선택해주세요' }]}
                                    >
                                      <Select 
                                        options={[
                                          { label: '이미지', value: 'IMAGE' },
                                          { label: '이미지(공백없음)', value: 'IMAGE_NO_SPACE' },
                                          { label: '텍스트', value: 'TEXT' },
                                          { label: '이미지-텍스트', value: 'IMAGE_TEXT' },
                                          { label: '텍스트-이미지', value: 'TEXT_IMAGE' },
                                          { label: '이미지-이미지', value: 'IMAGE_IMAGE' },
                                          { label: '텍스트-텍스트', value: 'TEXT_TEXT' },
                                          { label: '제목', value: 'TITLE' },
                                          { label: 'HTML', value: 'HTML' },
                                        ]} 
                                        placeholder="컨텐츠타입을 선택하세요"
                                        style={{ width: '200px' }}
                                      />
                                    </Form.Item>
                                  </div>
                                  
                                  {firstImage && (() => {
                                    // 이미지 태그에서 src 추출 및 URL 처리
                                    const imageTag = firstImage.content || '';
                                    const imageSrc = getImageUrl(imageTag);
                                    
                                    if (imageSrc) {
                                      return (
                                        <div style={{ marginBottom: '12px' }}>
                                          <img 
                                            src={imageSrc} 
                                            alt={`컨텐츠 ${index + 1}`}
                                            style={{ 
                                              maxWidth: imageSizeMode === 'actual' ? '100%' : '400px',
                                              maxHeight: imageSizeMode === 'actual' ? 'auto' : '300px',
                                              objectFit: 'contain',
                                              border: '1px solid #e8e8e8',
                                              borderRadius: '4px',
                                              backgroundColor: '#fafafa'
                                            }}
                                            onError={(e) => {
                                              console.error('[ProductUpdateModal] 이미지 로드 실패:', imageSrc);
                                              (e.target as HTMLImageElement).style.display = 'none';
                                            }}
                                            onLoad={() => {
                                              console.log('[ProductUpdateModal] 이미지 로드 성공:', imageSrc);
                                            }}
                                          />
                                        </div>
                                      );
                                    }
                                    return null;
                                  })()}
                                  
                                  <Form.List name={[field.name, 'contentDetails']}>
                                    {(detailFields, { add: addDetail, remove: removeDetail }) => (
                                      <>
                                        {detailFields.map((detailField) => {
                                          const detail = contentDetails[detailField.name];
                                          const isImage = detail?.detailType === 'IMAGE';
                                          
                                          return (
                                            <div 
                                              key={detailField.key} 
                                              style={{ 
                                                marginBottom: '12px', 
                                                padding: '12px', 
                                                border: '1px solid #e8e8e8', 
                                                borderRadius: '4px',
                                                backgroundColor: '#fafafa'
                                              }}
                                            >
                                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', alignItems: 'center' }}>
                                                <Text type="secondary" style={{ fontSize: '12px' }}>
                                                  {isImage ? '이미지' : '텍스트'}
                                                </Text>
                                                <Button 
                                                  type="link" 
                                                  danger 
                                                  size="small" 
                                                  icon={<DeleteOutlined />} 
                                                  onClick={() => removeDetail(detailField.name)}
                                                >
                                                  삭제
                                                </Button>
                                              </div>
                                              
                                              <Form.Item 
                                                name={[detailField.name, 'detailType']} 
                                                style={{ marginBottom: '8px' }} 
                                                rules={[{ required: true, message: '세부타입을 선택해주세요' }]}
                                              >
                                                <Select 
                                                  options={[
                                                    { label: '이미지', value: 'IMAGE' },
                                                    { label: '텍스트', value: 'TEXT' },
                                                  ]} 
                                                  placeholder="세부타입을 선택하세요"
                                                  style={{ width: '100%' }}
                                                />
                                              </Form.Item>
                                              
                                              {isImage ? (
                                                <>
                                                  <Form.Item 
                                                    name={[detailField.name, 'content']} 
                                                    style={{ marginBottom: '8px' }} 
                                                    rules={[{ required: true, message: '이미지 태그를 입력해주세요' }]}
                                                  >
                                                    <TextArea 
                                                      rows={2}
                                                      placeholder="이미지 태그를 입력하세요 (예: &lt;img src=&quot;//image.coupangcdn.com/image/vendor_inventory/...&quot; /&gt;)" 
                                                      style={{ resize: 'none', fontFamily: 'monospace' }}
                                                    />
                                                  </Form.Item>
                                                  {detail?.content && (() => {
                                                    // 이미지 태그에서 src 추출 및 URL 처리
                                                    const imageTag = detail.content || '';
                                                    const imageSrc = getImageUrl(imageTag);
                                                    
                                                    if (imageSrc) {
                                                      return (
                                                        <div style={{ marginTop: '8px' }}>
                                                          <img 
                                                            src={imageSrc} 
                                                            alt="미리보기"
                                                            style={{ 
                                                              maxWidth: imageSizeMode === 'actual' ? '100%' : '400px',
                                                              maxHeight: imageSizeMode === 'actual' ? 'auto' : '300px',
                                                              objectFit: 'contain',
                                                              border: '1px solid #e8e8e8',
                                                              borderRadius: '4px',
                                                              backgroundColor: '#fafafa'
                                                            }}
                                                            onError={(e) => {
                                                              console.error('[ProductUpdateModal] 이미지 로드 실패:', imageSrc, '원본 태그:', imageTag);
                                                              (e.target as HTMLImageElement).style.display = 'none';
                                                            }}
                                                            onLoad={() => {
                                                              console.log('[ProductUpdateModal] 이미지 로드 성공:', imageSrc);
                                                            }}
                                                          />
                                                        </div>
                                                      );
                                                    }
                                                    return null;
                                                  })()}
                                                </>
                                              ) : (
                                                <Form.Item 
                                                  name={[detailField.name, 'content']} 
                                                  style={{ margin: 0 }} 
                                                  rules={[{ required: true, message: '내용을 입력해주세요' }]}
                                                >
                                                  <TextArea 
                                                    rows={3} 
                                                    placeholder="텍스트 내용을 입력하세요" 
                                                    style={{ resize: 'none' }} 
                                                  />
                                                </Form.Item>
                                              )}
                                            </div>
                                          );
                                        })}
                                        
                                        <Button 
                                          type="dashed" 
                                          size="small" 
                                          onClick={() => {
                                            const currentType = form.getFieldValue(['contents', field.name, 'contentsType']);
                                            const defaultDetailType = currentType?.includes('IMAGE') ? 'IMAGE' : 'TEXT';
                                            addDetail({ detailType: defaultDetailType, content: '' });
                                          }} 
                                          block 
                                          icon={<PlusOutlined />} 
                                          style={{ marginTop: '8px' }}
                                        >
                                          항목 추가
                                        </Button>
                                      </>
                                    )}
                                  </Form.List>
                                </div>
                                
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                  <Button 
                                    type="link"
                                    onClick={() => {
                                      // 수정 기능 (필요시 구현)
                                    }}
                                  >
                                    수정
                                  </Button>
                                  <Button 
                                    type="link" 
                                    danger 
                                    icon={<DeleteOutlined />} 
                                    onClick={() => {
                                      removeContent(field.name);
                                      message.success('컨텐츠가 삭제되었습니다.');
                                    }}
                                  >
                                    삭제
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                          
                          {contentFields.length === 0 && (
                            <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                              <Text type="secondary">등록된 컨텐츠가 없습니다. 위의 버튼을 클릭하여 컨텐츠를 추가하세요.</Text>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  </Form.List>
                  
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <Button onClick={() => setContentModalVisible(false)}>
                      취소
                    </Button>
                    <Button 
                      type="primary"
                      onClick={() => {
                        form.validateFields(['contents']).then(() => {
                          setContentModalVisible(false);
                          message.success('상세설명이 저장되었습니다.');
                        }).catch(() => {
                          message.error('입력값을 확인해주세요.');
                        });
                      }}
                    >
                      저장
                    </Button>
                  </div>
                </div>
              </Modal>
              <FormSection
                id="product-main-info"
                title="상품 주요 정보"
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('brand', '브랜드')}
                    {renderDescriptionItem('manufacture', '제조사')}
                    {renderDescriptionItem('generalProductName', '제품명')}
                    {renderDescriptionItem('productGroup', '상품군')}
                    {renderDescriptionItem('bundleInfo', '번들상품 구분')}
                    {renderDescriptionItem('saleStartedAt', '판매시작일시', 'date')}
                    {renderDescriptionItem('saleEndedAt', '판매종료일시', 'date')}
                    {renderDescriptionItem('vendorUserId', '실사용자아이디(쿠팡 WING 아이디)')}
                    {renderDescriptionItem('requested', '자동승인요청여부', 'boolean')}
                    {renderDescriptionItem('offerCondition', '상품상태')}
                    {renderDescriptionItem('offerDescription', '중고상품 상세설명')}
                    {renderDescriptionItem('extraInfoMessage', '주문제작 안내 메시지')}
                  </Descriptions>
                ) : (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderFormFieldInDescriptions(
                      'brand', 
                      '브랜드', 
                      <Input 
                        placeholder={fieldPlaceholders['브랜드']}
                        onChange={(e) => {
                          const brand = e.target.value;
                          const generalProductName = form.getFieldValue('generalProductName');
                          const currentDisplayProductName = form.getFieldValue('displayProductName');
                          const brandAndProduct = brand && generalProductName ? `${brand} ${generalProductName}`.trim() : '';
                          
                          if (brand && generalProductName && (!currentDisplayProductName || currentDisplayProductName === brandAndProduct)) {
                            form.setFieldsValue({
                              displayProductName: brandAndProduct,
                            });
                          }
                        }}
                      />,
                      1,
                      [],
                      undefined,
                      () => {
                        const brand = form.getFieldValue('brand');
                        const generalProductName = form.getFieldValue('generalProductName');
                        const currentDisplayProductName = form.getFieldValue('displayProductName');
                        
                        if (brand && generalProductName && !currentDisplayProductName) {
                          form.setFieldsValue({
                            displayProductName: `${brand} ${generalProductName}`.trim(),
                          });
                          message.success('브랜드와 제품명을 조합하여 노출상품명을 자동 생성했습니다.');
                        } else if (!brand || !generalProductName) {
                          message.warning('브랜드와 제품명을 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'manufacture', 
                      '제조사', 
                      <Input placeholder={fieldPlaceholders['제조사']} />,
                      1,
                      [],
                      undefined,
                      () => {
                        const brand = form.getFieldValue('brand');
                        if (brand) {
                          form.setFieldsValue({ manufacture: brand });
                          message.success('브랜드를 제조사로 자동 입력했습니다.');
                        } else {
                          message.warning('브랜드를 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'generalProductName', 
                      '제품명', 
                      <Input 
                        placeholder={fieldPlaceholders['제품명']}
                        onChange={(e) => {
                          const generalProductName = e.target.value;
                          const brand = form.getFieldValue('brand');
                          const currentDisplayProductName = form.getFieldValue('displayProductName');
                          const brandAndProduct = brand && generalProductName ? `${brand} ${generalProductName}`.trim() : '';
                          
                          if (brand && generalProductName && (!currentDisplayProductName || currentDisplayProductName === brandAndProduct)) {
                            form.setFieldsValue({
                              displayProductName: brandAndProduct,
                            });
                          }
                        }}
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'productGroup', 
                      '상품군', 
                      <Input placeholder={fieldPlaceholders['상품군']} />,
                      1,
                      [],
                      undefined,
                      () => {
                        const productName = form.getFieldValue('generalProductName');
                        if (productName) {
                          const productGroupMatch = productName.match(/([가-힣]+(?:오일|크림|로션|세럼|토너|클렌징|마스크|에센스|스킨|젤|파우더|립|아이|선크림|미스트|에이드|워터|에멀전|젤리|밤))/);
                          const productGroup = productGroupMatch ? productGroupMatch[1] : '';
                          if (productGroup) {
                            form.setFieldsValue({ productGroup });
                            message.success('제품명에서 상품군을 자동으로 추출했습니다.');
                          } else {
                            message.info('상품군을 자동으로 추출할 수 없습니다.');
                          }
                        } else {
                          message.warning('제품명을 먼저 입력해주세요.');
                        }
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      ['bundleInfo', 'bundleType'], 
                      '번들상품 구분', 
                      <Select 
                        options={[
                          { label: '단일구성상품', value: 'SINGLE' },
                          { label: '혼합구성상품', value: 'AB' },
                        ]} 
                        placeholder="번들상품 구분을 선택하세요"
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'saleStartedAt', 
                      '판매시작일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매시작일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매시작일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleStartedAt: dayjs() });
                        message.success('판매시작일시를 현재 시간으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'saleEndedAt', 
                      '판매종료일시', 
                      <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} placeholder="판매종료일시를 선택하세요" />,
                      1,
                      [{ required: true, message: '판매종료일시를 선택해주세요.' }],
                      undefined,
                      () => {
                        form.setFieldsValue({ saleEndedAt: dayjs('2099-01-01 23:59:59') });
                        message.success('판매종료일시를 2099년으로 자동 설정했습니다.');
                      }
                    )}
                    {renderFormFieldInDescriptions(
                      'vendorUserId', 
                      '실사용자아이디(쿠팡 WING 아이디)', 
                      <Input placeholder={fieldPlaceholders['실사용자아이디']} />,
                      1,
                      [{ required: true, message: '실사용자아이디를 입력해주세요.' }],
                      undefined,
                      () => {
                        const existingUserId = productData?.vendorUserId;
                        if (existingUserId) {
                          form.setFieldsValue({ vendorUserId: existingUserId });
                          message.success('기존 실사용자아이디를 자동 입력했습니다.');
                        } else {
                          message.warning('기존 실사용자아이디 정보가 없습니다.');
                        }
                      }
                    )}
                    <Descriptions.Item label={renderLabelWithHelp('자동승인요청여부')} span={1}>
                      <Form.Item name="requested" style={{ marginBottom: 0 }} valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Descriptions.Item>
                    {renderFormFieldInDescriptions(
                      'offerCondition', 
                      '상품상태', 
                      <Select 
                        options={[
                          { label: '신상품', value: 'NEW' },
                          { label: '중고상품', value: 'USED' },
                        ]} 
                        placeholder="상품상태를 선택하세요"
                      />
                    )}
                    {renderFormFieldInDescriptions(
                      'offerDescription', 
                      '중고상품 상세설명', 
                      <TextArea 
                        rows={3} 
                        maxLength={700}
                        placeholder={fieldPlaceholders['중고상품 상세설명']} 
                      />,
                      1,
                      [],
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        offerCondition을 중고로 입력한 경우에만 작성합니다. (700자 제한)
                      </Text>
                    )}
                    {renderFormFieldInDescriptions('extraInfoMessage', '주문제작 안내 메시지', <TextArea rows={3} placeholder={fieldPlaceholders['주문제작 안내 메시지']} />)}
                  </Descriptions>
                )}
              </FormSection>
              <FormSection
                id="search-tag"
                title="검색어"
                helpText="검색어 정보"
                summary={(() => {
                  const searchTags = form.getFieldValue('searchTags') || productData?.items?.[0]?.searchTags || [];
                  return searchTags.length > 0 ? searchTags.map((tag: string) => `#${tag}`).join(' ') : undefined;
                })()}
                defaultCollapsed={true}
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    {renderDescriptionItem('searchTags', '검색어')}
                  </Descriptions>
                ) : (
                  <div style={{ padding: '16px 0' }}>
                    <Form.Item name="searchTags" label={renderLabelWithHelp('검색어')}>
                      <Select
                        mode="tags"
                        placeholder={fieldPlaceholders['검색어']}
                        maxCount={20}
                        tokenSeparators={[',']}
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  </div>
                )}
              </FormSection>
              <FormSection
                id="search-filter"
                title="검색필터"
              >
                {readOnly ? (
                  <Descriptions column={2} bordered style={{ padding: '16px 0' }}>
                    <Descriptions.Item label="검색필터">
                      <Text type="secondary">검색필터 정보</Text>
                    </Descriptions.Item>
                  </Descriptions>
                ) : (
                  <div style={{ padding: '16px 0' }}>
                    <Alert
                      message="검색필터"
                      description="검색필터 설정 기능은 준비 중입니다."
                      type="info"
                      showIcon
                    />
                  </div>
                )}
              </FormSection>
              <FormSection
                id="notice-category"
                title="상품정보제공고시"
                required
                helpText="상품 고시 정보"
                summary={(() => {
                  const notices = form.getFieldValue('notices') || productData?.items?.[0]?.notices || [];
                  return notices.length > 0 ? notices[0]?.noticeCategoryName || '기타 재화' : '기타 재화';
                })()}
                defaultCollapsed={true}
              >
                {readOnly ? (
                  <div style={{ padding: '16px 0' }}>
                    <Divider orientation="left">상품고시정보</Divider>
                    {(() => {
                      const notices = form.getFieldValue('notices') || [];
                      if (notices.length === 0) {
                        return <Text type="secondary">등록된 상품고시정보가 없습니다.</Text>;
                      }
                      const tableData = notices.map((notice: any, index: number) => ({
                        key: index,
                        noticeCategoryDetailName: notice.noticeCategoryDetailName || '',
                        content: notice.content || '',
                      }));
                      return (
                        <Table
                          dataSource={tableData}
                          columns={[
                            {
                              title: '고시정보 명',
                              dataIndex: 'noticeCategoryDetailName',
                              key: 'noticeCategoryDetailName',
                              width: 300,
                            },
                            {
                              title: '내용',
                              dataIndex: 'content',
                              key: 'content',
                            },
                          ]}
                          pagination={false}
                          size="small"
                          style={{ marginBottom: '16px' }}
                        />
                      );
                    })()}
                  </div>
                ) : (
                  <div style={{ padding: '16px 0' }}>
                    <Divider orientation="left">상품고시정보</Divider>
                    <Form.List name="notices">
                      {(noticeFields, { add: addNotice, remove: removeNotice }) => {
                        console.log('[ProductUpdateModal] Form.List notices 렌더링:', {
                          noticeFieldsLength: noticeFields.length,
                          formValue: form.getFieldValue('notices'),
                        });
                        
                        const tableData = noticeFields.map((noticeField) => {
                          const noticeValue = form.getFieldValue(['notices', noticeField.name]);
                          return {
                            key: noticeField.key,
                            field: noticeField,
                            noticeCategoryDetailName: noticeValue?.noticeCategoryDetailName || '',
                            content: noticeValue?.content || '',
                          };
                        });
                        
                        return (
                        <>
                          <Table
                            dataSource={tableData}
                            columns={[
                              {
                                title: '고시정보 명',
                                dataIndex: 'noticeCategoryDetailName',
                                key: 'noticeCategoryDetailName',
                                width: 300,
                                render: (_text: string, record: any) => (
                                  <Form.Item
                                    name={[record.field.name, 'noticeCategoryDetailName']}
                                    style={{ margin: 0 }}
                                    rules={[{ required: true, message: '고시정보 명을 입력해주세요' }]}
                                  >
                                    <Input placeholder="예: 종류, 소재, 치수" />
                                  </Form.Item>
                                ),
                              },
                              {
                                title: '내용',
                                dataIndex: 'content',
                                key: 'content',
                                render: (_text: string, record: any) => {
                                  const noticeCategoryDetailName = form.getFieldValue(['notices', record.field.name, 'noticeCategoryDetailName']) || '';
                                  const placeholders: Record<string, string> = {
                                    '종류': '직접 입력해주세요',
                                    '소재': '올바른 상품 정보를 입력해 주세요. 예: 라벨 & 상세이미지와 동일하게 기재해주세요',
                                    '치수': '올바른 상품 정보를 입력해 주세요. 예: 예) 41x3x3cm (mm, cm 단위만 사용 가능합니다)',
                                    '제조자(수입자)': '올바른 상품 정보를 입력해 주세요. 예: 예) CPLB/쿠팡 (수입상품의 경우 수입자도 함께 기재해주세요)',
                                    '제조국': '올바른 상품 정보를 입력해 주세요. 예: 한글로 기재해주세요 (2개 이상의 국가일 경우 모두 기재해주세요)',
                                    '취급시 주의사항': '직접 입력해주세요',
                                    '품질보증기준': '올바른 상품 정보를 입력해 주세요. 예: 예) 제품 이상 시 공정거래위원회 고시 소비자분쟁해결기준에 의거 보상합니다.',
                                    'A/S 책임자와 전화번호': '직접 입력해주세요',
                                  };
                                  const placeholder = placeholders[noticeCategoryDetailName] || '올바른 상품 정보를 입력해 주세요';
                                  
                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                                        <Form.Item
                                          name={[record.field.name, 'content']}
                                          style={{ margin: 0, flex: 1 }}
                                          rules={[{ required: true, message: '내용을 입력해주세요' }]}
                                        >
                                          <TextArea 
                                            rows={2} 
                                            placeholder={placeholder}
                                            style={{ resize: 'none' }}
                                          />
                                        </Form.Item>
                                        <Button 
                                          type="link" 
                                          danger 
                                          size="small" 
                                          icon={<DeleteOutlined />} 
                                          onClick={() => removeNotice(record.field.name)}
                                          style={{ marginTop: '4px', flexShrink: 0 }}
                                        >
                                          삭제
                                        </Button>
                                      </div>
                                      <Form.Item
                                        name={[record.field.name, 'useDetailPage']}
                                        valuePropName="checked"
                                        style={{ margin: 0 }}
                                      >
                                        <Checkbox>상품 상세페이지 참조</Checkbox>
                                      </Form.Item>
                                      <Form.Item name={[record.field.name, 'noticeCategoryName']} style={{ display: 'none' }}>
                                        <Input />
                                      </Form.Item>
                                    </div>
                                  );
                                },
                              },
                            ]}
                            pagination={false}
                            size="small"
                            style={{ marginBottom: '16px' }}
                          />
                          <Form.Item>
                            <Button type="dashed" onClick={() => addNotice()} block icon={<PlusOutlined />}>
                              상품고시정보 추가
                            </Button>
                          </Form.Item>
                        </>
                        );
                      }}
                    </Form.List>
                  </div>
                )}
              </FormSection>
              <FormSection
                id="required-document"
                title="구비서류"
                defaultCollapsed={true}
              >
                {readOnly ? (
                  <div style={{ padding: '16px 0' }}>
                    {(() => {
                      const requiredDocuments = form.getFieldValue('requiredDocuments') || [];
                      if (requiredDocuments.length === 0) {
                        return <Text type="secondary">등록된 구비서류가 없습니다.</Text>;
                      }
                      return (
                        <div style={{ marginBottom: '16px' }}>
                          {requiredDocuments.map((_doc: any, index: number) => (
                            <div key={index} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                              <Descriptions column={2} bordered>
                                {renderDescriptionItem(['requiredDocuments', index, 'templateName'], '구비서류템플릿명')}
                                {renderDescriptionItem(['requiredDocuments', index, 'documentPath'], '구비서류 쿠팡CDN경로')}
                                {renderDescriptionItem(['requiredDocuments', index, 'vendorDocumentPath'], '구비서류벤더경로')}
                              </Descriptions>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div style={{ padding: '16px 0' }}>
                    <Form.List name="requiredDocuments">
                      {(fields, { add, remove }) => (
                        <>
                          {fields.map((field) => (
                            <div key={field.key} style={{ marginBottom: '16px', padding: '16px', border: '1px solid #d9d9d9', borderRadius: '6px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
                                <Text strong>구비 서류 {field.name + 1}</Text>
                                <Button type="link" danger size="small" icon={<DeleteOutlined />} onClick={() => remove(field.name)}>
                                  삭제
                                </Button>
                              </div>
                              <Form.Item name={[field.name, 'templateName']} label={renderLabelWithHelp('구비서류템플릿명')}>
                                <Input placeholder={fieldPlaceholders['구비서류템플릿명']} />
                              </Form.Item>
                              <Form.Item name={[field.name, 'documentPath']} label={renderLabelWithHelp('구비서류 쿠팡CDN경로')}>
                                <Input placeholder={fieldPlaceholders['구비서류 쿠팡CDN경로']} />
                              </Form.Item>
                              <Form.Item name={[field.name, 'vendorDocumentPath']} label={renderLabelWithHelp('구비서류벤더경로')}>
                                <Input placeholder={fieldPlaceholders['구비서류벤더경로']} />
                              </Form.Item>
                            </div>
                          ))}
                          <Form.Item>
                            <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                              구비 서류 추가
                            </Button>
                          </Form.Item>
                        </>
                      )}
                    </Form.List>
                  </div>
                )}
              </FormSection>
            </div>
          </Form>
        </div>
      </Modal>
    );
  };
  
  export default ProductUpdateModal;
