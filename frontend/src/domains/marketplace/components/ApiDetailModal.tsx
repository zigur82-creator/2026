import React, { useState, useEffect, useRef } from 'react';
import { Modal, Button, Descriptions, Divider, Typography, Empty, Tag, FloatButton, Spin, Collapse, Tooltip, Image, Table } from 'antd';
import { VerticalAlignTopOutlined, UpOutlined, DownOutlined, QuestionCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface ApiDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
  type: 'outbound' | 'inbound' | 'meta' | 'product'; // 출고지, 반품지, 메타정보, 상품
  loading?: boolean;
}

const ApiDetailModal: React.FC<ApiDetailModalProps> = ({
  visible,
  onClose,
  data,
  type,
  loading = false,
}) => {
  // 금액 객체를 숫자로 변환하는 함수
  const formatFee = (fee: any): string => {
    if (fee === null || fee === undefined) return '-';
    
    // 숫자인 경우
    if (typeof fee === 'number') {
      return `${fee.toLocaleString()}원`;
    }
    
    // 객체인 경우 (currencyCode, units, nanos 구조)
    if (typeof fee === 'object' && fee !== null) {
      if (fee.units !== undefined && fee.nanos !== undefined) {
        const total = fee.units + (fee.nanos / 1000000000);
        return `${Math.round(total).toLocaleString()}원`;
      }
      // units만 있는 경우
      if (fee.units !== undefined) {
        const amount = typeof fee.units === 'number' ? fee.units : parseInt(fee.units) || 0;
        return `${amount.toLocaleString()}원`;
      }
      // 객체의 값 중 숫자를 찾아서 표시
      const numericValue = Object.values(fee).find(v => typeof v === 'number') as number | undefined;
      if (numericValue !== undefined) {
        return `${numericValue.toLocaleString()}원`;
      }
      return '-';
    }
    
    // 문자열인 경우 숫자로 변환 시도
    if (typeof fee === 'string') {
      const numValue = parseFloat(fee);
      if (!isNaN(numValue)) {
        return `${Math.round(numValue).toLocaleString()}원`;
      }
    }
    
    return '-';
  };

  // 주소 정보 포맷팅
  const formatAddress = (placeAddresses: any[]): string => {
    if (!placeAddresses || !Array.isArray(placeAddresses) || placeAddresses.length === 0) {
      return '-';
    }
    const firstAddress = placeAddresses[0];
    const fullAddress = [
      firstAddress.returnZipCode || '',
      firstAddress.returnAddress || '',
      firstAddress.returnAddressDetail || '',
    ]
      .filter(Boolean)
      .join(' ');
    return fullAddress || '-';
  };

  // 객체를 Descriptions 형식으로 변환하는 함수 (메타정보용)
  const renderDescriptions = (obj: any, parentKey: string = ''): React.ReactNode[] => {
    if (!obj || typeof obj !== 'object') {
      return [];
    }

    const items: React.ReactNode[] = [];

    Object.keys(obj).forEach((key) => {
      const value = obj[key];
      const fullKey = parentKey ? `${parentKey}.${key}` : key;
      
      if (value === null || value === undefined) {
        items.push(
          <Descriptions.Item key={fullKey} label={key}>
            <Text type="secondary">-</Text>
          </Descriptions.Item>
        );
      } else if (Array.isArray(value)) {
        items.push(
          <Descriptions.Item key={fullKey} label={key}>
            <Text>{`[${value.length}개 항목]`}</Text>
            {value.length > 0 && (
              <div style={{ marginTop: '8px', paddingLeft: '16px' }}>
                {value.map((item, index) => (
                  <div key={index} style={{ marginBottom: '8px' }}>
                    {typeof item === 'object' && item !== null ? (
                      <Descriptions
                        bordered
                        column={1}
                        size="small"
                        labelStyle={{
                          backgroundColor: '#f5f5f5',
                          fontWeight: 600,
                          width: '150px',
                        }}
                      >
                        {renderDescriptions(item, `${fullKey}[${index}]`)}
                      </Descriptions>
                    ) : (
                      <Text>{String(item)}</Text>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Descriptions.Item>
        );
      } else if (typeof value === 'object') {
        items.push(
          <Descriptions.Item key={fullKey} label={key}>
            <Descriptions
              bordered
              column={1}
              size="small"
              labelStyle={{
                backgroundColor: '#f5f5f5',
                fontWeight: 600,
                width: '150px',
              }}
            >
              {renderDescriptions(value, fullKey)}
            </Descriptions>
          </Descriptions.Item>
        );
      } else {
        items.push(
          <Descriptions.Item key={fullKey} label={key}>
            <Text>{String(value)}</Text>
          </Descriptions.Item>
        );
      }
    });

    return items;
  };

  // 제목 가져오기
  const getTitle = (): string => {
    switch (type) {
      case 'outbound':
        return '출고지 상세';
      case 'inbound':
        return '반품지 상세';
      case 'meta':
        return '메타정보 상세';
      case 'product':
        return '상품 상세 정보';
      default:
        return '상세 정보';
    }
  };

  // 도움말 텍스트 가져오기
  const getHelpText = (): string => {
    switch (type) {
      case 'outbound':
        return '출고지 정보를 확인할 수 있습니다.';
      case 'inbound':
        return '반품지 정보를 확인할 수 있습니다.';
      case 'meta':
        return '카테고리 메타정보를 확인할 수 있습니다.';
      case 'product':
        return '등록된 상품의 상세 정보를 확인할 수 있습니다.';
      default:
        return '상세 정보를 확인할 수 있습니다.';
    }
  };

  // 타이틀 컴포넌트 렌더링
  const renderTitle = () => {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span>{getTitle()}</span>
        <Tooltip title={getHelpText()}>
          <QuestionCircleOutlined style={{ color: '#8c8c8c', cursor: 'help' }} />
        </Tooltip>
      </div>
    );
  };

  // FormSection 헬퍼 컴포넌트 (쿠팡 스타일)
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

  // 상품 상세 정보 렌더링
  if (type === 'product') {
    const productScrollRef = useRef<HTMLDivElement>(null);

    // 모달이 열릴 때 스크롤을 맨 위로 이동
    useEffect(() => {
      if (visible && productScrollRef.current) {
        productScrollRef.current.scrollTop = 0;
      }
    }, [visible, data]);

    // items 배열 비교 분석 (공통 필드와 다른 필드 분리)
    const [commonItemFields, setCommonItemFields] = useState<string[]>([]);
    const [, setDifferentItemFields] = useState<string[]>([]); // 옵션별로 다른 필드 목록 (참고용, 현재 미사용)
    const [commonItemData, setCommonItemData] = useState<any>(null);
    const [commonAttributes, setCommonAttributes] = useState<any[]>([]);

    useEffect(() => {
      if (data?.items && data.items.length > 0) {
        const items = data.items;
        const firstItem = items[0];
        
        if (items.length === 1) {
          // 옵션이 1개만 있으면 모든 필드가 공통
          const allKeys = Object.keys(firstItem || {});
          setCommonItemFields(allKeys.filter(key => 
            !['sellerProductItemId', 'vendorItemId', 'itemId', 'itemName'].includes(key)
          ));
          setDifferentItemFields(['sellerProductItemId', 'vendorItemId', 'itemId', 'itemName'].filter(key => firstItem.hasOwnProperty(key)));
          setCommonItemData(firstItem);
          // 옵션이 1개일 때는 모든 속성을 공통 속성으로 설정
          setCommonAttributes(firstItem.attributes || []);
        } else {
          // 여러 옵션이 있으면 비교
          const allKeys = new Set<string>();
          items.forEach((item: any) => {
            Object.keys(item || {}).forEach(key => allKeys.add(key));
          });

          const differences: string[] = [];
          const commonFields: string[] = [];

          // 중복 속성 추출 로직
          const findCommonAttributes = () => {
            if (items.length === 0) return [];
            
            // 첫 번째 옵션의 모든 속성을 기준으로 비교
            const firstAttrs = firstItem.attributes || [];
            const commonAttrs: any[] = [];
            
            firstAttrs.forEach((firstAttr: any) => {
              // 모든 옵션에 동일한 속성이 있는지 확인
              let isCommon = true;
              for (let i = 1; i < items.length; i++) {
                const itemAttrs = items[i].attributes || [];
                const found = itemAttrs.find((attr: any) => 
                  attr.attributeTypeName === firstAttr.attributeTypeName &&
                  attr.attributeValueName === firstAttr.attributeValueName &&
                  attr.exposed === firstAttr.exposed
                );
                if (!found) {
                  isCommon = false;
                  break;
                }
              }
              if (isCommon) {
                commonAttrs.push(firstAttr);
              }
            });
            
            return commonAttrs;
          };

          const commonAttrs = findCommonAttributes();
          setCommonAttributes(commonAttrs);

          allKeys.forEach(key => {
            if (key === 'attributes') {
              // attributes는 항상 differences에 포함 (중복 속성은 별도로 관리)
              differences.push(key);
            } else if (['sellerProductItemId', 'vendorItemId', 'itemId', 'itemName'].includes(key)) {
              differences.push(key);
            } else {
              const firstValue = firstItem[key];
              let allSame = true;
              for (let i = 1; i < items.length; i++) {
                if (JSON.stringify(firstValue) !== JSON.stringify(items[i][key])) {
                  allSame = false;
                  break;
                }
              }
              if (allSame) {
                commonFields.push(key);
              } else {
                differences.push(key);
              }
            }
          });

          setCommonItemFields(commonFields);
          setDifferentItemFields(differences); // 옵션별로 다른 필드 목록 (참고용)
          setCommonItemData(firstItem);
        }
      } else {
        setCommonItemFields([]);
        setDifferentItemFields([]);
        setCommonItemData(null);
        setCommonAttributes([]);
      }
    }, [data]);

    // 이미지 URL 생성 헬퍼 함수
    const getImageUrl = (cdnPath: string) => {
      if (!cdnPath) return '';
      if (cdnPath.startsWith('http')) return cdnPath;
      return `https://image6.coupangcdn.com/image/${cdnPath}`;
    };

    // 숫자 값 포맷팅 헬퍼 함수 (천단위 구분자)
    const formatNumber = (value: any): string | React.ReactNode => {
      if (value === null || value === undefined) return '-';
      if (typeof value === 'number') {
        return value.toLocaleString();
      }
      return value;
    };

    // 컨텐츠 타입을 "타입 (설명)" 형식으로 변환
    const formatContentsType = (contentsType: string): string => {
      const typeMap: Record<string, string> = {
        'IMAGE': '이미지',
        'IMAGE_NO_SPACE': '이미지(공백없음)',
        'TEXT': '텍스트',
        'IMAGE_TEXT': '이미지-텍스트',
        'TEXT_IMAGE': '텍스트-이미지',
        'IMAGE_IMAGE': '이미지-이미지',
        'TEXT_TEXT': '텍스트-텍스트',
        'TITLE': '제목',
        'HTML': 'HTML',
      };
      const description = typeMap[contentsType] || contentsType;
      return `${contentsType} (${description})`;
    };

    // 항목별 도움말 텍스트
    const fieldHelpTexts: Record<string, string> = {
      '등록상품ID': '상품 생성 시, 결과 값으로 획득한 ID',
      '상태': '등록상품상태 (심사중/임시저장/승인대기중/승인완료/부분승인완료/승인반려/상품삭제)',
      '판매자ID': '쿠팡에서 업체에게 발급한 고유 코드',
      '노출카테고리코드': '카테고리 목록 조회 API 또는 카테고리 정보 excel을 다운받아 노출카테고리코드 확인 가능',
      '카테고리ID': '카테고리 ID',
      '상품ID': '상품 ID',
      '등록상품명': '발주서에 사용되는 상품명',
      '노출상품명': '실제 쿠팡 판매페이지에서 노출될 상품명이나 실제 노출 시 변경될 수 있으며 브랜드, 제품명, 상품군의 변경에 의해 변경됩니다',
      '브랜드': '브랜드명은 한글/영어 표준이름 입력',
      '제품명': '구매옵션 정보(사이즈, 색상 등)를 포함하지 않는 상품명. 모델명 추가 기입 가능',
      '상품군': '상품의 그룹으로 노출카테고리의 최하위명을 참고하여 입력',
      '제조사': '제조사명',
      '원산지': '원산지',
      '상품상태': '상품 생성 후에는 offerCondition 변경 불가능',
      '판매시작일시': '판매 시작 일시 (yyyy-MM-dd\'T\'HH:mm:ss 형식)',
      '판매종료일시': '판매 종료 일시 (yyyy-MM-dd\'T\'HH:mm:ss 형식, *2099년 까지 길게 선택 가능)',
      'MD ID': 'MD ID',
      'MD 이름': 'MD 이름',
      '등록타입': '등록 타입',
      '역할코드': '역할 코드',
      '상태코드': '상태 코드',
      '실사용자아이디': '업체(Vendor)에 소속된 사용자아이디',
      '자동승인요청여부': '자동승인요청여부',
      '주문제작 안내 메시지': '배송 방법을 \'주문제작\'으로 선택했을 경우, 고객에게 안내할 메시지',
      '배송방법': '일반배송(순차배송)/신선냉동/주문제작/구매대행/설치배송 또는 판매자 직접 전달',
      '택배사 코드': '택배사 코드',
      '배송비종류': '무료배송/유료배송/착불배송/조건부 무료배송',
      '기본배송비': '유료배송 또는 조건부 무료배송 시, 편도 배송비 금액',
      '조건부 무료배송 금액': '예시: 10,000원 이상 조건부 무료배송을 설정하기 원할 경우 배송비종류를 \'조건부 무료배송\'으로 설정 후 입력',
      '초도반품배송비': '무료배송인 경우 반품시 소비자가 지불하는 배송비',
      '도서산간 배송여부': '도서산간 배송여부 (Y/N)',
      '묶음 배송여부': '묶음 배송 가능/불가능 (묶음 배송 조건 출고지 정보 필수 입력)',
      '출고지주소코드': '묶음 배송 선택할 경우 필수, 출고지 조회 API를 통해 조회 가능',
      '배송추가요금': '배송 추가 요금',
      '번들포장배송': '번들 포장 배송',
      '반품지센터코드': '쿠팡 Wing에서 배송지 등록 후 확인',
      '반품지담당자명': '쿠팡 Wing에서 배송지 등록 후 확인',
      '반품지연락처': '쿠팡 Wing에서 배송지 등록 후 확인',
      '반품배송비': '반품회수시 편도 배송비',
      '반품지우편번호': '쿠팡 Wing에서 배송지 등록 후 확인',
      '반품지주소': '쿠팡 Wing에서 배송지 등록 후 확인',
      '반품지주소상세': '쿠팡 Wing에서 배송지 등록 후 확인',
      '번들상품 구분': 'SINGLE: 단일구성상품 (기본값), AB: 혼합구성상품',
      // 옵션 항목 필드
      'sellerProductItemId': '업체상품옵션아이디',
      'vendorItemId': '옵션아이디 (임시저장 상태일 경우 값이 null, 상품 승인완료 시에 값이 표시됨)',
      'itemId': '아이템 ID',
      'itemName': '업체상품옵션명',
      'originalPrice': '할인율기준가 (할인율(%)표시를 위한 할인전 금액)',
      'salePrice': '판매가격 (최초 업체상품 등록시 판매가격은 상품 승인 요청 전에만 가능)',
      'supplyPrice': '공급가격',
      'maximumBuyCount': '판매가능수량 (최초 업체상품 등록시 판매수량은 상품 승인 요청 전에만 가능)',
      'maximumBuyForPerson': '인당 최대 구매 수량 (제한이 없을 경우 0)',
      'maximumBuyForPersonPeriod': '최대 구매 수량 기간 (1인당 해당 상품을 구매할 수 있는 주기 설정, 제한이 없을 경우 1)',
      'outboundShippingTimeDay': '기준출고일(일) (주문일(D-Day) 이후 배송을 위한 출고예정일자를 일 단위로 입력)',
      'unitCount': '단위 수량',
      'adultOnly': '19세이상 구입 가능 상품 여부',
      'freePriceType': '무료 가격 타입',
      'taxType': '과세여부 (TAX: 과세, FREE: 비과세)',
      'parallelImported': '병행수입여부',
      'overseasPurchased': '해외구매대행여부',
      'pccNeeded': 'PCC(개인통관부호) 필수/비필수 여부',
      'bestPriceGuaranteed3P': '최저가 보장 여부',
      'externalVendorSku': '판매자상품코드 (업체고유의 item 코드값)',
      'barcode': '바코드',
      'emptyBarcode': '바코드 없음 여부',
      'emptyBarcodeReason': '바코드 없음 사유 (100자 제한)',
      'saleAgentCommission': '판매 대행 수수료',
      'modelNo': '모델번호',
      'isAutoGenerated': '자동생성옵션 여부',
      '이미지': '상품 이미지 목록',
      '상품고시정보': '상품 고시 정보 목록',
      '속성': '카테고리 기준으로 정해진 옵션을 입력하는 객체의 목록',
      '컨텐츠목록': '상품 상세 컨텐츠 목록',
      '인증정보': '상품 인증 정보',
      '검색어': '검색어 목록',
      '상품인증정보': '상품 인증 정보 목록',
      '인증정보Type': '카테고리 메타정보 조회 API를 통해 등록가능한 Type을 구할 수 있다. 인증대상이 아닌 카테고리일 경우: NOT_REQUIRED',
      '상품인증정보코드': '인증기관에서 발급받은 코드',
      '인증정보 첨부파일': '이동통신사전승낙서 및 인증대리점 인증서 등록 시 사용',
    };

    // 항목명에 도움말을 포함한 label 렌더링
    const renderLabelWithHelp = (label: string) => {
      const helpText = fieldHelpTexts[label];
      if (!helpText) {
        return label;
      }
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span>{label}</span>
          <Tooltip title={helpText}>
            <QuestionCircleOutlined style={{ color: '#8c8c8c', cursor: 'help', fontSize: '12px' }} />
          </Tooltip>
        </div>
      );
    };

    // Collapse 항목 키 생성
    const collapseItems: any[] = [
      {
        key: 'basic',
        label: '기본 정보',
        children: (
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={renderLabelWithHelp('등록상품ID')}>{formatNumber(data?.sellerProductId)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('상태')}>
              <Tag color={data?.statusName === '승인완료' ? 'success' : 'default'}>
                {data?.statusName}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('판매자ID')}>{data?.vendorId}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('노출카테고리코드')}>{formatNumber(data?.displayCategoryCode)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('카테고리ID')}>{formatNumber(data?.categoryId)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('상품ID')}>{formatNumber(data?.productId)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('등록상품명')} span={2}>{data?.sellerProductName}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('노출상품명')} span={2}>{data?.displayProductName}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('브랜드')}>{data?.brand}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('제품명')}>{data?.generalProductName}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('상품군')}>{data?.productGroup}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('제조사')}>{data?.manufacture || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('원산지')}>{data?.productOrigin || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('상품상태')}>{data?.offerCondition || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('판매시작일시')}>{data?.saleStartedAt}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('판매종료일시')}>{data?.saleEndedAt}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('MD ID')}>{data?.mdId || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('MD 이름')}>{data?.mdName || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('등록타입')}>{data?.registrationType || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('역할코드')}>{formatNumber(data?.roleCode)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('상태코드')}>{data?.status || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('실사용자아이디')}>{data?.vendorUserId || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('자동승인요청여부')}>{data?.requested !== undefined ? (data.requested ? '예' : '아니오') : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('주문제작 안내 메시지')} span={2}>{data?.extraInfoMessage || '-'}</Descriptions.Item>
          </Descriptions>
        ),
      },
      {
        key: 'delivery',
        label: '배송 정보',
        children: (
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={renderLabelWithHelp('배송방법')}>{data?.deliveryMethod}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('택배사 코드')}>{data?.deliveryCompanyCode || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('배송비종류')}>{data?.deliveryChargeType}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('기본배송비')}>{data?.deliveryCharge ? `${data.deliveryCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('조건부 무료배송 금액')}>{data?.freeShipOverAmount ? `${data.freeShipOverAmount.toLocaleString()}원` : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('초도반품배송비')}>{data?.deliveryChargeOnReturn ? `${data.deliveryChargeOnReturn.toLocaleString()}원` : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('도서산간 배송여부')}>{data?.remoteAreaDeliverable}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('묶음 배송여부')}>{data?.unionDeliveryType}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('출고지주소코드')}>{formatNumber(data?.outboundShippingPlaceCode)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('배송추가요금')}>{data?.deliverySurcharge ? `${data.deliverySurcharge.toLocaleString()}원` : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('번들포장배송')}>{data?.bundlePackingDelivery ? `${data.bundlePackingDelivery.toLocaleString()}원` : '-'}</Descriptions.Item>
          </Descriptions>
        ),
      },
      {
        key: 'return',
        label: '반품 정보',
        children: (
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={renderLabelWithHelp('반품지센터코드')}>{formatNumber(data?.returnCenterCode)}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품지담당자명')}>{data?.returnChargeName || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품지연락처')}>{data?.companyContactNumber || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품배송비')}>{data?.returnCharge ? `${data.returnCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품지우편번호')}>{data?.returnZipCode || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품지주소')} span={2}>{data?.returnAddress || '-'}</Descriptions.Item>
            <Descriptions.Item label={renderLabelWithHelp('반품지주소상세')} span={2}>{data?.returnAddressDetail || '-'}</Descriptions.Item>
          </Descriptions>
        ),
      },
      {
        key: 'bundle',
        label: '번들상품 정보',
        children: (
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={renderLabelWithHelp('번들상품 구분')}>{data?.bundleInfo?.bundleType || '-'}</Descriptions.Item>
          </Descriptions>
        ),
      },
      // 공통 필드 섹션 (옵션이 2개 이상일 때만 표시)
      ...(data?.items && data.items.length > 1 && commonItemData && (commonItemFields.length > 0 || commonAttributes.length > 0) ? [{
        key: 'commonItemFields',
        label: `옵션 공통 정보 (${commonItemFields.length + (commonAttributes.length > 0 ? 1 : 0)}개 필드)`,
        children: (
          <Descriptions column={2} bordered size="small">
            {commonItemFields.map((key) => {
              const value = commonItemData[key];
              if (key === 'images') {
                // 이미지를 imageOrder로 정렬
                const sortedImages = [...(value || [])].sort((a: any, b: any) => {
                  const orderA = a.imageOrder ?? 0;
                  const orderB = b.imageOrder ?? 0;
                  return orderA - orderB;
                });
                return (
                  <Descriptions.Item key={key} label={renderLabelWithHelp('이미지')} span={2}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {sortedImages.map((img: any, imgIdx: number) => {
                        const imageUrl = getImageUrl(img.cdnPath || img.vendorPath || '');
                        return (
                          <div key={imgIdx} style={{ textAlign: 'center' }}>
                            <Image
                              src={imageUrl}
                              alt={`${img.imageType} ${imgIdx + 1}`}
                              style={{ maxWidth: '150px', maxHeight: '150px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                              preview={{
                                src: imageUrl,
                              }}
                              fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                            />
                            <div style={{ fontSize: '12px', marginTop: '4px' }}>
                              {img.imageOrder !== null && img.imageOrder !== undefined ? formatNumber(img.imageOrder) : formatNumber(imgIdx + 1)} ({img.imageType})
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Descriptions.Item>
                );
              }
              if (key === 'notices') {
                return (
                  <Descriptions.Item key={key} label={renderLabelWithHelp('상품고시정보')} span={2}>
                    <div>
                      {(value || []).map((notice: any, noticeIdx: number) => (
                        <div key={noticeIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                          <div><strong>{notice.noticeCategoryName}</strong> &gt; {notice.noticeCategoryDetailName}</div>
                          <div style={{ marginTop: '4px' }}>{notice.content}</div>
                        </div>
                      ))}
                    </div>
                  </Descriptions.Item>
                );
              }
              if (key === 'attributes') {
                // 검색옵션만 표시 (구매옵션은 각 옵션별로 다름)
                const noneAttributes = (value || []).filter((attr: any) => attr.exposed !== 'EXPOSED');
                if (noneAttributes.length > 0) {
                  return (
                    <Descriptions.Item key={key} label={renderLabelWithHelp('검색옵션')} span={2}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {noneAttributes.map((attr: any, attrIdx: number) => {
                          const displayText = attr.attributeValueName 
                            ? `${attr.attributeTypeName}: ${attr.attributeValueName}`
                            : attr.attributeTypeName;
                          return (
                            <Tag key={attrIdx} color="default">
                              {displayText}
                            </Tag>
                          );
                        })}
                      </div>
                    </Descriptions.Item>
                  );
                }
                return null;
              }
              if (key === 'contents') {
                return (
                  <Descriptions.Item key={key} label={renderLabelWithHelp('컨텐츠목록')} span={2}>
                    <div>
                      {(value || []).map((content: any, contentIdx: number) => (
                        <div key={contentIdx} style={{ marginBottom: '12px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                          <div>{formatContentsType(content.contentsType)}</div>
                          {content.contentDetails && content.contentDetails.map((detail: any, detailIdx: number) => (
                            <div key={detailIdx} style={{ marginTop: '4px' }}>
                              {detail.detailType === 'IMAGE' ? (
                                <Image
                                  src={getImageUrl(detail.content)}
                                  alt={`Content ${contentIdx}-${detailIdx}`}
                                  style={{ maxWidth: '300px', maxHeight: '300px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                                  preview={{
                                    src: getImageUrl(detail.content),
                                  }}
                                  fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                />
                              ) : (
                                <div dangerouslySetInnerHTML={{ __html: detail.content }} />
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </Descriptions.Item>
                );
              }
              if (key === 'certifications') {
                return (
                  <Descriptions.Item key={key} label={renderLabelWithHelp('상품인증정보')} span={2}>
                    <div>
                      {(value || []).map((cert: any, certIdx: number) => (
                        <div key={certIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                          <div><strong>인증타입:</strong> {cert.certificationType}</div>
                          <div><strong>인증코드:</strong> {cert.certificationCode || '-'}</div>
                          {cert.certificationAttachments && cert.certificationAttachments.length > 0 && (
                            <div style={{ marginTop: '4px' }}>
                              <strong>첨부파일:</strong>
                              {cert.certificationAttachments.map((attach: any, attachIdx: number) => (
                                <div key={attachIdx} style={{ marginLeft: '16px' }}>
                                  {attach.vendorPath && <div>업체경로: {attach.vendorPath}</div>}
                                  {attach.cdnPath && <div>CDN경로: {attach.cdnPath}</div>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </Descriptions.Item>
                );
              }
              if (key === 'searchTags') {
                return (
                  <>
                    <Descriptions.Item key={key} label={renderLabelWithHelp('검색어')} span={2}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {(value || []).map((tag: string, tagIdx: number) => (
                          <Tag key={tagIdx}>{tag}</Tag>
                        ))}
                      </div>
                    </Descriptions.Item>
                    {/* 공통 속성 표시 (검색어 다음에) */}
                    {commonAttributes.length > 0 && (
                      <Descriptions.Item key="commonAttributes" label={renderLabelWithHelp('속성')} span={2}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {commonAttributes.map((attr: any, attrIdx: number) => {
                            const displayText = attr.attributeValueName 
                              ? `${attr.attributeTypeName}: ${attr.attributeValueName}`
                              : attr.attributeTypeName;
                            return (
                              <Tag key={attrIdx} color={attr.exposed === 'EXPOSED' ? 'blue' : 'default'}>
                                {displayText}
                              </Tag>
                            );
                          })}
                        </div>
                      </Descriptions.Item>
                    )}
                  </>
                );
              }
              if (key === 'extraProperties') {
                if (value) {
                  return (
                    <Descriptions.Item key={key} label="업체상품옵션추가정보" span={2}>
                      <pre style={{ backgroundColor: '#f5f5f5', padding: '8px', borderRadius: '4px', overflow: 'auto' }}>
                        {JSON.stringify(value, null, 2)}
                      </pre>
                    </Descriptions.Item>
                  );
                }
                return null;
              }
              return (
                <Descriptions.Item key={key} label={renderLabelWithHelp(key)}>
                  {value === null || value === undefined ? '-' : 
                   typeof value === 'boolean' ? (value ? '예' : '아니오') :
                   typeof value === 'number' ? formatNumber(value) :
                   typeof value === 'object' ? JSON.stringify(value, null, 2) :
                   String(value)}
                </Descriptions.Item>
              );
            })}
            {/* 검색어가 없을 경우 공통 속성만 표시 */}
            {!commonItemFields.includes('searchTags') && commonAttributes.length > 0 && (
              <Descriptions.Item key="commonAttributes" label={renderLabelWithHelp('속성')} span={2}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {commonAttributes.map((attr: any, attrIdx: number) => {
                    const displayText = attr.attributeValueName 
                      ? `${attr.attributeTypeName}: ${attr.attributeValueName}`
                      : attr.attributeTypeName;
                    return (
                      <Tag key={attrIdx} color={attr.exposed === 'EXPOSED' ? 'blue' : 'default'}>
                        {displayText}
                      </Tag>
                    );
                  })}
                </div>
              </Descriptions.Item>
            )}
          </Descriptions>
        ),
      }] : []),
      {
        key: 'items',
        label: `옵션 목록 (${data?.items?.length || 0}개)`,
        children: (
          <div>
            {data?.items?.map((item: any, index: number) => {
              // 다른 필드만 필터링 (attributes는 별도 처리하므로 제외)
              const isMultipleItems = data.items && data.items.length > 1;
              // 모든 필드를 가져오되, 공통 필드와 특수 필드는 제외
              const allItemKeys = Object.keys(item || {});
              const excludedKeys = ['images', 'notices', 'attributes', 'contents', 'certifications', 'extraProperties', 'searchTags'];
              const differentKeys = isMultipleItems
                ? allItemKeys.filter(key => 
                    !excludedKeys.includes(key) && 
                    !commonItemFields.includes(key) &&
                    item.hasOwnProperty(key)
                  )
                : allItemKeys.filter(key => !excludedKeys.includes(key));
              
              return (
                <Collapse
                  key={index}
                  style={{ marginBottom: 8 }}
                  defaultActiveKey={[]}
                  items={[
                    {
                      key: `item-${index}`,
                      label: `${item.itemName || `옵션 ${index + 1}`} - ${item.salePrice?.toLocaleString() || 0}원`,
                      children: (
                        <Descriptions column={2} bordered size="small">
                          {differentKeys.map((key) => {
                            const value = item[key];
                            return (
                              <Descriptions.Item key={key} label={renderLabelWithHelp(key)}>
                                {value === null || value === undefined ? '-' : 
                                 typeof value === 'boolean' ? (value ? '예' : '아니오') :
                                 typeof value === 'number' ? formatNumber(value) :
                                 typeof value === 'object' ? JSON.stringify(value, null, 2) :
                                 String(value)}
                              </Descriptions.Item>
                            );
                          })}
                          {item.attributes && item.attributes.length > 0 && (() => {
                            // 중복 속성 제거 (공통 속성에 포함된 것은 제외)
                            const uniqueAttributes = item.attributes.filter((attr: any) => {
                              return !commonAttributes.some((commonAttr: any) =>
                                commonAttr.attributeTypeName === attr.attributeTypeName &&
                                commonAttr.attributeValueName === attr.attributeValueName &&
                                commonAttr.exposed === attr.exposed
                              );
                            });
                            
                            if (uniqueAttributes.length > 0) {
                              return (
                                <Descriptions.Item label={renderLabelWithHelp('속성')} span={2}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                    {uniqueAttributes.map((attr: any, attrIdx: number) => {
                                      const displayText = attr.attributeValueName 
                                        ? `${attr.attributeTypeName}: ${attr.attributeValueName}`
                                        : attr.attributeTypeName;
                                      return (
                                        <Tag key={attrIdx} color={attr.exposed === 'EXPOSED' ? 'blue' : 'default'}>
                                          {displayText}
                                        </Tag>
                                      );
                                    })}
                                  </div>
                                </Descriptions.Item>
                              );
                            }
                            return null;
                          })()}
                          {!isMultipleItems && item.images && item.images.length > 0 && (() => {
                            // 이미지를 imageOrder로 정렬
                            const sortedImages = [...item.images].sort((a: any, b: any) => {
                              const orderA = a.imageOrder ?? 0;
                              const orderB = b.imageOrder ?? 0;
                              return orderA - orderB;
                            });
                            return (
                              <Descriptions.Item label={renderLabelWithHelp('이미지')} span={2}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                  {sortedImages.map((img: any, imgIdx: number) => {
                                    const imageUrl = getImageUrl(img.cdnPath || img.vendorPath || '');
                                    return (
                                      <div key={imgIdx} style={{ textAlign: 'center' }}>
                                        <Image
                                          src={imageUrl}
                                          alt={`${img.imageType} ${imgIdx + 1}`}
                                          style={{ maxWidth: '150px', maxHeight: '150px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                                          preview={{
                                            src: imageUrl,
                                          }}
                                          fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                        />
                                        <div style={{ fontSize: '12px', marginTop: '4px' }}>
                                          {img.imageOrder !== null && img.imageOrder !== undefined ? formatNumber(img.imageOrder) : formatNumber(imgIdx + 1)} ({img.imageType})
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </Descriptions.Item>
                            );
                          })()}
                          {!isMultipleItems && item.notices && item.notices.length > 0 && (
                            <Descriptions.Item label={renderLabelWithHelp('상품고시정보')} span={2}>
                              <div>
                                {item.notices.map((notice: any, noticeIdx: number) => (
                                  <div key={noticeIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div><strong>{notice.noticeCategoryName}</strong> &gt; {notice.noticeCategoryDetailName}</div>
                                    <div style={{ marginTop: '4px' }}>{notice.content}</div>
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {!isMultipleItems && item.contents && item.contents.length > 0 && (
                            <Descriptions.Item label={renderLabelWithHelp('컨텐츠목록')} span={2}>
                              <div>
                                {item.contents.map((content: any, contentIdx: number) => (
                                  <div key={contentIdx} style={{ marginBottom: '12px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div>{formatContentsType(content.contentsType)}</div>
                                    {content.contentDetails && content.contentDetails.map((detail: any, detailIdx: number) => (
                                      <div key={detailIdx} style={{ marginTop: '4px' }}>
                                        {detail.detailType === 'IMAGE' ? (
                                          <Image
                                            src={getImageUrl(detail.content)}
                                            alt={`Content ${contentIdx}-${detailIdx}`}
                                            style={{ maxWidth: '300px', maxHeight: '300px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                                            preview={{
                                              src: getImageUrl(detail.content),
                                            }}
                                            fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                          />
                                        ) : (
                                          <div dangerouslySetInnerHTML={{ __html: detail.content }} />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {!isMultipleItems && item.certifications && item.certifications.length > 0 && (
                            <Descriptions.Item label={renderLabelWithHelp('상품인증정보')} span={2}>
                              <div>
                                {item.certifications.map((cert: any, certIdx: number) => (
                                  <div key={certIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div><strong>인증타입:</strong> {cert.certificationType}</div>
                                    <div><strong>인증코드:</strong> {cert.certificationCode || '-'}</div>
                                    {cert.certificationAttachments && cert.certificationAttachments.length > 0 && (
                                      <div style={{ marginTop: '4px' }}>
                                        <strong>첨부파일:</strong>
                                        {cert.certificationAttachments.map((attach: any, attachIdx: number) => (
                                          <div key={attachIdx} style={{ marginLeft: '16px' }}>
                                            {attach.vendorPath && <div>업체경로: {attach.vendorPath}</div>}
                                            {attach.cdnPath && <div>CDN경로: {attach.cdnPath}</div>}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {/* extraProperties 표시 (공통 필드가 아닐 경우에만) */}
                          {item.extraProperties && (!isMultipleItems || !commonItemFields.includes('extraProperties')) && (
                            <Descriptions.Item label="업체상품옵션추가정보" span={2}>
                              <pre style={{ backgroundColor: '#f5f5f5', padding: '8px', borderRadius: '4px', overflow: 'auto' }}>
                                {JSON.stringify(item.extraProperties, null, 2)}
                              </pre>
                            </Descriptions.Item>
                          )}
                          {/* searchTags 표시 (공통 필드가 아닐 경우에만) */}
                          {item.searchTags && item.searchTags.length > 0 && (!isMultipleItems || !commonItemFields.includes('searchTags')) && (
                            <Descriptions.Item label={renderLabelWithHelp('검색어')} span={2}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                {item.searchTags.map((tag: string, tagIdx: number) => (
                                  <Tag key={tagIdx}>{tag}</Tag>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {/* images, notices, contents, certifications도 옵션이 여러 개일 때 각 옵션에 표시 (공통 필드가 아닐 경우에만) */}
                          {isMultipleItems && item.images && item.images.length > 0 && !commonItemFields.includes('images') && (() => {
                            const sortedImages = [...item.images].sort((a: any, b: any) => {
                              const orderA = a.imageOrder ?? 0;
                              const orderB = b.imageOrder ?? 0;
                              return orderA - orderB;
                            });
                            return (
                              <Descriptions.Item label={renderLabelWithHelp('이미지')} span={2}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                  {sortedImages.map((img: any, imgIdx: number) => {
                                    const imageUrl = getImageUrl(img.cdnPath || img.vendorPath || '');
                                    return (
                                      <div key={imgIdx} style={{ textAlign: 'center' }}>
                                        <Image
                                          src={imageUrl}
                                          alt={`${img.imageType} ${imgIdx + 1}`}
                                          style={{ maxWidth: '150px', maxHeight: '150px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                                          preview={{
                                            src: imageUrl,
                                          }}
                                          fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                        />
                                        <div style={{ fontSize: '12px', marginTop: '4px' }}>
                                          {img.imageOrder !== null && img.imageOrder !== undefined ? formatNumber(img.imageOrder) : formatNumber(imgIdx + 1)} ({img.imageType})
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </Descriptions.Item>
                            );
                          })()}
                          {isMultipleItems && item.notices && item.notices.length > 0 && !commonItemFields.includes('notices') && (
                            <Descriptions.Item label={renderLabelWithHelp('상품고시정보')} span={2}>
                              <div>
                                {item.notices.map((notice: any, noticeIdx: number) => (
                                  <div key={noticeIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div><strong>{notice.noticeCategoryName}</strong> &gt; {notice.noticeCategoryDetailName}</div>
                                    <div style={{ marginTop: '4px' }}>{notice.content}</div>
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {isMultipleItems && item.contents && item.contents.length > 0 && !commonItemFields.includes('contents') && (
                            <Descriptions.Item label={renderLabelWithHelp('컨텐츠목록')} span={2}>
                              <div>
                                {item.contents.map((content: any, contentIdx: number) => (
                                  <div key={contentIdx} style={{ marginBottom: '12px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div>{formatContentsType(content.contentsType)}</div>
                                    {content.contentDetails && content.contentDetails.map((detail: any, detailIdx: number) => (
                                      <div key={detailIdx} style={{ marginTop: '4px' }}>
                                        {detail.detailType === 'IMAGE' ? (
                                          <Image
                                            src={getImageUrl(detail.content)}
                                            alt={`Content ${contentIdx}-${detailIdx}`}
                                            style={{ maxWidth: '300px', maxHeight: '300px', border: '1px solid #d9d9d9', borderRadius: '4px', cursor: 'pointer' }}
                                            preview={{
                                              src: getImageUrl(detail.content),
                                            }}
                                            fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                          />
                                        ) : (
                                          <div dangerouslySetInnerHTML={{ __html: detail.content }} />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                          {isMultipleItems && item.certifications && item.certifications.length > 0 && !commonItemFields.includes('certifications') && (
                            <Descriptions.Item label={renderLabelWithHelp('상품인증정보')} span={2}>
                              <div>
                                {item.certifications.map((cert: any, certIdx: number) => (
                                  <div key={certIdx} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                                    <div><strong>인증타입:</strong> {cert.certificationType}</div>
                                    <div><strong>인증코드:</strong> {cert.certificationCode || '-'}</div>
                                    {cert.certificationAttachments && cert.certificationAttachments.length > 0 && (
                                      <div style={{ marginTop: '4px' }}>
                                        <strong>첨부파일:</strong>
                                        {cert.certificationAttachments.map((attach: any, attachIdx: number) => (
                                          <div key={attachIdx} style={{ marginLeft: '16px' }}>
                                            {attach.vendorPath && <div>업체경로: {attach.vendorPath}</div>}
                                            {attach.cdnPath && <div>CDN경로: {attach.cdnPath}</div>}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </Descriptions.Item>
                          )}
                        </Descriptions>
                      ),
                    },
                  ]}
                />
              );
            })}
          </div>
        ),
      },
    ];

    // 상품고시정보 추가
    if (data?.notices && data.notices.length > 0) {
      collapseItems.push({
        key: 'notices',
        label: `상품고시정보 (${data.notices.length}개)`,
        children: (
          <div>
            {data.notices.map((notice: any, index: number) => (
              <div key={index} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label="카테고리명">{notice.noticeCategoryName}</Descriptions.Item>
                  <Descriptions.Item label="카테고리상세명">{notice.noticeCategoryDetailName}</Descriptions.Item>
                  <Descriptions.Item label="내용">{notice.content}</Descriptions.Item>
                </Descriptions>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 속성(attributes) 추가
    if (data?.attributes && data.attributes.length > 0) {
      collapseItems.push({
        key: 'attributes',
        label: `옵션목록(속성) (${data.attributes.length}개)`,
        children: (
          <div>
            {data.attributes.map((attr: any, index: number) => (
              <div key={index} style={{ marginBottom: '8px', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label="옵션타입명">{attr.attributeTypeName}</Descriptions.Item>
                  <Descriptions.Item label="옵션값">{attr.attributeValueName || '-'}</Descriptions.Item>
                  <Descriptions.Item label="구매옵션/검색옵션">
                    <Tag color={attr.exposed === 'EXPOSED' ? 'blue' : 'default'}>
                      {attr.exposed === 'EXPOSED' ? '구매옵션' : '검색옵션'}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="수정 여부">
                    <Tag color={attr.editable ? 'green' : 'red'}>
                      {attr.editable ? '수정가능' : '수정불가'}
                    </Tag>
                  </Descriptions.Item>
                </Descriptions>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 컨텐츠목록 추가
    if (data?.contents && data.contents.length > 0) {
      collapseItems.push({
        key: 'contents',
        label: `컨텐츠목록 (${data.contents.length}개)`,
        children: (
          <div>
            {data.contents.map((content: any, index: number) => (
              <div key={index} style={{ marginBottom: '16px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label="컨텐츠타입">{formatContentsType(content.contentsType)}</Descriptions.Item>
                  {content.contentDetails && content.contentDetails.length > 0 && (
                    <Descriptions.Item label="상세컨텐츠">
                      <div>
                        {content.contentDetails.map((detail: any, detailIdx: number) => (
                          <div key={detailIdx} style={{ marginTop: '8px' }}>
                            <div><strong>세부타입:</strong> {detail.detailType}</div>
                            {detail.detailType === 'IMAGE' ? (
                              <Image
                                src={getImageUrl(detail.content)}
                                alt={`Content ${index}-${detailIdx}`}
                                style={{ maxWidth: '400px', maxHeight: '400px', border: '1px solid #d9d9d9', borderRadius: '4px', marginTop: '8px', cursor: 'pointer' }}
                                preview={{
                                  src: getImageUrl(detail.content),
                                }}
                                fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                              />
                            ) : (
                              <div style={{ marginTop: '8px', padding: '8px', backgroundColor: '#f5f5f5', borderRadius: '4px' }}>
                                <div dangerouslySetInnerHTML={{ __html: detail.content }} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </Descriptions.Item>
                  )}
                </Descriptions>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 상품인증정보 추가
    if (data?.certifications && data.certifications.length > 0) {
      collapseItems.push({
        key: 'certifications',
        label: `상품인증정보 (${data.certifications.length}개)`,
        children: (
          <div>
            {data.certifications.map((cert: any, index: number) => (
              <div key={index} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label={renderLabelWithHelp('인증정보Type')}>{cert.certificationType}</Descriptions.Item>
                  <Descriptions.Item label={renderLabelWithHelp('상품인증정보코드')}>{cert.certificationCode || '-'}</Descriptions.Item>
                  {cert.certificationAttachments && cert.certificationAttachments.length > 0 && (
                    <Descriptions.Item label={renderLabelWithHelp('인증정보 첨부파일')} span={2}>
                      <div>
                        {cert.certificationAttachments.map((attach: any, attachIdx: number) => (
                          <div key={attachIdx} style={{ marginBottom: '8px', padding: '8px', backgroundColor: '#f5f5f5', borderRadius: '4px' }}>
                            {attach.vendorPath && (
                              <div>
                                <strong>업체경로:</strong> {attach.vendorPath}
                                {attach.vendorPath.startsWith('http') && (
                                  <Image
                                    src={attach.vendorPath}
                                    alt={`Cert ${index}-${attachIdx}`}
                                    style={{ maxWidth: '200px', maxHeight: '200px', border: '1px solid #d9d9d9', borderRadius: '4px', marginTop: '4px', display: 'block', cursor: 'pointer' }}
                                    preview={{
                                      src: attach.vendorPath,
                                    }}
                                    fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                  />
                                )}
                              </div>
                            )}
                            {attach.cdnPath && (
                              <div>
                                <strong>CDN경로:</strong> {attach.cdnPath}
                                <Image
                                  src={getImageUrl(attach.cdnPath)}
                                  alt={`Cert ${index}-${attachIdx}`}
                                  style={{ maxWidth: '200px', maxHeight: '200px', border: '1px solid #d9d9d9', borderRadius: '4px', marginTop: '4px', display: 'block', cursor: 'pointer' }}
                                  preview={{
                                    src: getImageUrl(attach.cdnPath),
                                  }}
                                  fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3Ik1RnG4W+FgYxN"
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </Descriptions.Item>
                  )}
                </Descriptions>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 검색어 추가
    if (data?.searchTags && data.searchTags.length > 0) {
      collapseItems.push({
        key: 'searchTags',
        label: `검색어 (${data.searchTags.length}개)`,
        children: (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {data.searchTags.map((tag: string, index: number) => (
              <Tag key={index} color="blue" style={{ fontSize: '14px', padding: '4px 12px' }}>
                {tag}
              </Tag>
            ))}
          </div>
        ),
      });
    }

    // 구비 서류 추가
    if (data?.requiredDocuments && data.requiredDocuments.length > 0) {
      collapseItems.push({
        key: 'requiredDocuments',
        label: `구비 서류 (${data.requiredDocuments.length}개)`,
        children: (
          <div>
            {data.requiredDocuments.map((doc: any, index: number) => (
              <div key={index} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label="템플릿명">{doc.templateName || '-'}</Descriptions.Item>
                  <Descriptions.Item label="구비서류 쿠팡CDN경로">{doc.documentPath || '-'}</Descriptions.Item>
                  <Descriptions.Item label="구비서류벤더경로" span={2}>{doc.vendorDocumentPath || '-'}</Descriptions.Item>
                </Descriptions>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 다중 배송 정보 추가
    if (data?.multiShippingInfos && data.multiShippingInfos.length > 0) {
      collapseItems.push({
        key: 'multiShippingInfos',
        label: `다중 배송 정보 (${data.multiShippingInfos.length}개)`,
        children: (
          <div>
            {data.multiShippingInfos.map((info: any, index: number) => (
              <div key={index} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <pre style={{ backgroundColor: '#f5f5f5', padding: '8px', borderRadius: '4px', overflow: 'auto' }}>
                  {JSON.stringify(info, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 다중 반품 정보 추가
    if (data?.multiReturnInfos && data.multiReturnInfos.length > 0) {
      collapseItems.push({
        key: 'multiReturnInfos',
        label: `다중 반품 정보 (${data.multiReturnInfos.length}개)`,
        children: (
          <div>
            {data.multiReturnInfos.map((info: any, index: number) => (
              <div key={index} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                <pre style={{ backgroundColor: '#f5f5f5', padding: '8px', borderRadius: '4px', overflow: 'auto' }}>
                  {JSON.stringify(info, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        ),
      });
    }

    // 기타 필드 추가 (위에서 처리하지 않은 모든 필드)
    const processedKeys = [
      'sellerProductId', 'statusName', 'vendorId', 'displayCategoryCode', 'categoryId', 'productId',
      'sellerProductName', 'displayProductName', 'brand', 'generalProductName', 'productGroup',
      'manufacture', 'productOrigin', 'offerCondition', 'saleStartedAt', 'saleEndedAt',
      'mdId', 'mdName', 'registrationType', 'roleCode', 'status', 'vendorUserId', 'requested',
      'extraInfoMessage', 'deliveryMethod', 'deliveryCompanyCode', 'deliveryChargeType',
      'deliveryCharge', 'freeShipOverAmount', 'deliveryChargeOnReturn', 'remoteAreaDeliverable',
      'unionDeliveryType', 'outboundShippingPlaceCode', 'deliverySurcharge', 'bundlePackingDelivery',
      'returnCenterCode', 'returnChargeName', 'companyContactNumber', 'returnCharge',
      'returnZipCode', 'returnAddress', 'returnAddressDetail', 'bundleInfo',
      'items', 'notices', 'attributes', 'contents', 'certifications', 'searchTags',
      'requiredDocuments', 'multiShippingInfos', 'multiReturnInfos'
    ];
    
    const otherKeys = Object.keys(data || {}).filter(key => !processedKeys.includes(key));
    if (otherKeys.length > 0) {
      collapseItems.push({
        key: 'other',
        label: `기타 정보 (${otherKeys.length}개 필드)`,
        children: (
          <Descriptions column={2} bordered size="small">
            {otherKeys.map((key) => {
              const value = data[key];
              return (
                <Descriptions.Item key={key} label={key} span={2}>
                  {value === null || value === undefined ? '-' :
                   typeof value === 'boolean' ? (value ? '예' : '아니오') :
                   typeof value === 'number' ? value.toLocaleString() :
                   typeof value === 'object' ? (
                     <pre style={{ backgroundColor: '#f5f5f5', padding: '8px', borderRadius: '4px', overflow: 'auto', maxHeight: '200px' }}>
                       {JSON.stringify(value, null, 2)}
                     </pre>
                   ) :
                   String(value)}
                </Descriptions.Item>
              );
            })}
          </Descriptions>
        ),
      });
    }

    // 카테고리 경로 포맷팅
    const formatCategoryPath = (categoryCode?: number, categoryName?: string) => {
      if (categoryName) return categoryName;
      if (categoryCode) return `카테고리 코드: ${categoryCode}`;
      return '-';
    };

    // 판매방식 포맷팅
    const formatDeliveryMethod = (method?: string) => {
      if (!method) return '-';
      const methodMap: Record<string, string> = {
        'SEQUENCIAL': '판매자배송',
        'RFM': '로켓그로스',
      };
      return methodMap[method] || method;
    };

    // 배송비 종류 포맷팅
    const formatDeliveryChargeType = (type?: string) => {
      if (!type) return '-';
      const typeMap: Record<string, string> = {
        'FREE': '무료배송',
        'CHARGE': '유료배송',
        'CONDITIONAL_FREE': '조건부 무료배송',
      };
      return typeMap[type] || type;
    };

    // 옵션 테이블 컬럼 정의
    const getOptionTableColumns = () => {
      return [
        {
          title: '옵션명',
          dataIndex: 'itemName',
          key: 'itemName',
          width: 300,
          render: (text: string) => text || '-',
        },
        {
          title: '정상가 (원)',
          dataIndex: 'originalPrice',
          key: 'originalPrice',
          width: 141,
          align: 'right' as const,
          render: (value: number) => value ? value.toLocaleString() : '-',
        },
        {
          title: '판매가 (원)',
          dataIndex: 'salePrice',
          key: 'salePrice',
          width: 141,
          align: 'right' as const,
          render: (value: number) => value ? value.toLocaleString() : '-',
        },
        {
          title: '재고수량',
          dataIndex: 'maximumBuyCount',
          key: 'maximumBuyCount',
          width: 141,
          align: 'right' as const,
          render: (value: number) => value !== undefined && value !== null ? value.toLocaleString() : '-',
        },
        {
          title: '판매상태',
          dataIndex: 'status',
          key: 'status',
          width: 150,
          render: (status: string) => {
            if (!status) return '-';
            return <Tag color={status === 'APPROVED' ? 'success' : 'default'}>{status}</Tag>;
          },
        },
        {
          title: '판매자상품코드',
          dataIndex: 'externalVendorSku',
          key: 'externalVendorSku',
          width: 166,
          render: (text: string) => text || '-',
        },
        {
          title: '모델 번호',
          dataIndex: 'modelNo',
          key: 'modelNo',
          width: 141,
          render: (text: string) => text || '-',
        },
        {
          title: '상품 바코드',
          dataIndex: 'barcode',
          key: 'barcode',
          width: 240,
          render: (text: string) => text || '-',
        },
      ];
    };

    return (
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>상품 등록</span>
            <span className="required-label" style={{ fontSize: '12px', color: '#ff4d4f' }}>필수항목</span>
          </div>
        }
        open={visible}
        onCancel={onClose}
        footer={[
          <Button key="close" onClick={onClose}>
            닫기
          </Button>,
        ]}
        centered
        width={1400}
        className="product-detail-modal"
        styles={{
          body: { padding: '0', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
        }}
      >
        <style>
          {`
            /* 쿠팡 스타일 form-section */
            .product-detail-modal .form-section {
              margin-bottom: 16px;
              border: 1px solid #e8e8e8;
              border-radius: 4px;
              background: #fff;
            }
            .product-detail-modal .form-section-border {
              border: 1px solid #e8e8e8;
            }
            .product-detail-modal .form-section-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 16px 20px;
              border-bottom: 1px solid #e8e8e8;
              background: #fafafa;
              cursor: pointer;
            }
            .product-detail-modal .form-section-header:hover {
              background: #f5f5f5;
            }
            .product-detail-modal .form-section-title {
              display: flex;
              align-items: center;
              gap: 8px;
              font-size: 16px;
              font-weight: 600;
              color: #333;
              flex-wrap: wrap;
            }
            .product-detail-modal .form-section-required {
              color: #ff4d4f;
              margin-left: 4px;
            }
            .product-detail-modal .form-section-required::before {
              content: '*';
            }
            .product-detail-modal .form-section-help {
              margin-left: 8px;
              color: #8c8c8c;
              font-size: 14px;
              cursor: pointer;
            }
            .product-detail-modal .form-section-help:hover {
              color: #1890ff;
            }
            .product-detail-modal .form-section-btn-collapse {
              background: none;
              border: none;
              cursor: pointer;
              padding: 4px;
              display: flex;
              align-items: center;
              justify-content: center;
              color: #8c8c8c;
            }
            .product-detail-modal .form-section-btn-collapse:hover {
              color: #333;
            }
            .product-detail-modal .form-section-body {
              padding: 20px;
            }
            .product-detail-modal .form-section-footer {
              padding: 12px 20px;
              border-top: 1px solid #f0f0f0;
              background: #fafafa;
              font-size: 12px;
              color: #8c8c8c;
            }
            .product-detail-modal .form-section-summary {
              font-size: 12px;
              color: #8c8c8c;
              margin-top: 4px;
              width: 100%;
            }
            .product-detail-modal .wrapper {
              padding: 20px;
            }
            .product-detail-modal .ant-modal-body {
              overflow-y: auto;
            }
          `}
        </style>
        <Spin spinning={loading}>
          {!data && !loading ? (
            <Empty description="상품 정보가 없습니다." style={{ padding: '40px' }} />
          ) : data ? (
            <div 
              ref={productScrollRef}
              style={{ maxHeight: '90vh', overflowY: 'auto', padding: '0' }}
            >
              <div className="wrapper">
                {/* 판매방식 선택 */}
                <FormSection
                  id="sales-method"
                  title="판매방식 선택"
                  required
                  defaultCollapsed={false}
                >
                  <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                    <Tag color="default" style={{ padding: '8px 16px', fontSize: '14px' }}>
                      판매자배송
                    </Tag>
                    <Tag color="blue" style={{ padding: '8px 16px', fontSize: '14px' }}>
                      {formatDeliveryMethod(data.deliveryMethod)}
                    </Tag>
                  </div>
                </FormSection>

                {/* 노출상품명 */}
                <FormSection
                  id="display-product-name"
                  title="노출상품명"
                  required
                  helpText="실제 쿠팡 판매페이지에서 노출될 상품명입니다."
                  defaultCollapsed={false}
                >
                  <div style={{ width: '80%' }}>
                    <div style={{ 
                      padding: '12px', 
                      border: '1px solid #d9d9d9', 
                      borderRadius: '4px',
                      backgroundColor: '#fafafa',
                      fontSize: '14px'
                    }}>
                      {data.displayProductName || data.sellerProductName || '-'}
                    </div>
                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#8c8c8c' }}>
                      등록상품명(판매자관리용): {data.sellerProductName || '-'}
                    </div>
                  </div>
                </FormSection>

                {/* 카테고리 */}
                <FormSection
                  id="category"
                  title="카테고리"
                  required
                  helpText="카테고리 정보"
                  summary={formatCategoryPath(data.displayCategoryCode, data.categoryFullPath)}
                  defaultCollapsed={false}
                >
                  <div style={{ padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                    <div><strong>카테고리 코드:</strong> {data.displayCategoryCode || '-'}</div>
                    {data.categoryFullPath && (
                      <div style={{ marginTop: '8px' }}>
                        <strong>카테고리 경로:</strong> {data.categoryFullPath}
                      </div>
                    )}
                    {data.commissionRateByCategory && (
                      <div style={{ marginTop: '8px', color: '#1890ff' }}>
                        판매수수료: {data.commissionRateByCategory}% (VAT 별도, 정률)
                      </div>
                    )}
                  </div>
                </FormSection>

                {/* 옵션 */}
                <FormSection
                  id="options"
                  title="옵션"
                  required
                  helpText="상품 옵션 정보"
                  defaultCollapsed={false}
                >
                  {data.items && data.items.length > 0 ? (
                    <div>
                      <div style={{ marginBottom: '16px', fontSize: '14px', fontWeight: 600 }}>
                        옵션 목록 (총 <span style={{ color: '#0073e9' }}>{data.items.length}</span> 개)
                      </div>
                      <Table
                        columns={getOptionTableColumns()}
                        dataSource={data.items.map((item: any, index: number) => ({ ...item, key: index }))}
                        pagination={false}
                        scroll={{ x: 1200 }}
                        size="small"
                        bordered
                      />
                    </div>
                  ) : (
                    <Empty description="옵션이 없습니다." />
                  )}
                </FormSection>

                {/* 상품이미지 */}
                {commonItemData?.images && commonItemData.images.length > 0 && (
                  <FormSection
                    id="product-images"
                    title="상품이미지"
                    required
                    helpText="상품 이미지"
                    defaultCollapsed={false}
                  >
                    <div>
                      <div style={{ marginBottom: '16px', fontSize: '14px', fontWeight: 600 }}>
                        대표이미지
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                        {commonItemData.images
                          .filter((img: any) => img.imageType === 'REPRESENTATION')
                          .sort((a: any, b: any) => (a.imageOrder || 0) - (b.imageOrder || 0))
                          .map((img: any, idx: number) => {
                            const imageUrl = getImageUrl(img.cdnPath || img.vendorPath || '');
                            return (
                              <div key={idx} style={{ position: 'relative' }}>
                                <Image
                                  src={imageUrl}
                                  alt={`대표이미지 ${idx + 1}`}
                                  style={{ width: '140px', height: '140px', objectFit: 'contain', border: '1px solid #d9d9d9', borderRadius: '4px' }}
                                  preview={{ src: imageUrl }}
                                />
                              </div>
                            );
                          })}
                      </div>
                      {commonItemData.images.filter((img: any) => img.imageType === 'DETAIL').length > 0 && (
                        <>
                          <div style={{ marginTop: '24px', marginBottom: '16px', fontSize: '14px', fontWeight: 600 }}>
                            추가이미지 ({commonItemData.images.filter((img: any) => img.imageType === 'DETAIL').length}/9)
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                            {commonItemData.images
                              .filter((img: any) => img.imageType === 'DETAIL')
                              .sort((a: any, b: any) => (a.imageOrder || 0) - (b.imageOrder || 0))
                              .map((img: any, idx: number) => {
                                const imageUrl = getImageUrl(img.cdnPath || img.vendorPath || '');
                                return (
                                  <div key={idx} style={{ position: 'relative' }}>
                                    <Image
                                      src={imageUrl}
                                      alt={`추가이미지 ${idx + 1}`}
                                      style={{ width: '140px', height: '140px', objectFit: 'contain', border: '1px solid #d9d9d9', borderRadius: '4px' }}
                                      preview={{ src: imageUrl }}
                                    />
                                  </div>
                                );
                              })}
                          </div>
                        </>
                      )}
                    </div>
                  </FormSection>
                )}

                {/* 상세설명 */}
                {commonItemData?.contents && commonItemData.contents.length > 0 && (
                  <FormSection
                    id="contents"
                    title="상세설명"
                    required
                    helpText="상품 상세 설명"
                    defaultCollapsed={true}
                  >
                    <div>
                      {commonItemData.contents.map((content: any, idx: number) => (
                        <div key={idx} style={{ marginBottom: '16px' }}>
                          {content.contentDetails && content.contentDetails.map((detail: any, detailIdx: number) => (
                            <div key={detailIdx} style={{ marginBottom: '8px' }}>
                              {detail.detailType === 'IMAGE' ? (
                                <Image
                                  src={getImageUrl(detail.content)}
                                  alt={`상세이미지 ${idx}-${detailIdx}`}
                                  style={{ maxWidth: '100%', border: '1px solid #d9d9d9', borderRadius: '4px' }}
                                  preview={{ src: getImageUrl(detail.content) }}
                                />
                              ) : (
                                <div dangerouslySetInnerHTML={{ __html: detail.content }} />
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </FormSection>
                )}

                {/* 상품 주요 정보 */}
                <FormSection
                  id="product-meta-info"
                  title="상품 주요 정보"
                  required
                  summary={`${data.brand || '-'} / ${data.manufacture || '-'} / ${data.productOrigin || '-'} / ${data.taxType === 'TAX' ? '부가세 과세' : '부가세 비과세'}`}
                  defaultCollapsed={true}
                >
                  <Descriptions column={2} bordered size="small">
                    <Descriptions.Item label="브랜드">{data.brand || '-'}</Descriptions.Item>
                    <Descriptions.Item label="제조사">{data.manufacture || '-'}</Descriptions.Item>
                    <Descriptions.Item label="원산지">{data.productOrigin || '-'}</Descriptions.Item>
                    <Descriptions.Item label="상품상태">{data.offerCondition || '-'}</Descriptions.Item>
                    <Descriptions.Item label="과세여부">{data.taxType === 'TAX' ? '과세' : data.taxType === 'FREE' ? '비과세' : '-'}</Descriptions.Item>
                    <Descriptions.Item label="병행수입여부">{data.parallelImported === 'PARALLEL_IMPORTED' ? '병행수입' : data.parallelImported === 'NOT_PARALLEL_IMPORTED' ? '병행수입 아님' : '-'}</Descriptions.Item>
                    <Descriptions.Item label="해외구매대행여부">{data.overseasPurchased === 'OVERSEAS_PURCHASED' ? '해외구매대행' : data.overseasPurchased === 'NOT_OVERSEAS_PURCHASED' ? '해외구매대행 아님' : '-'}</Descriptions.Item>
                    <Descriptions.Item label="19세이상">{commonItemData?.adultOnly === 'ADULT_ONLY' ? '19세이상 구매 가능' : commonItemData?.adultOnly === 'EVERYONE' ? '미성년자 구매 가능' : '-'}</Descriptions.Item>
                  </Descriptions>
                </FormSection>

                {/* 검색어 */}
                {commonItemData?.searchTags && commonItemData.searchTags.length > 0 && (
                  <FormSection
                    id="search-tags"
                    title="검색어"
                    helpText="검색어 정보"
                    summary={commonItemData.searchTags.map((tag: string) => `#${tag}`).join(' ')}
                    defaultCollapsed={true}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {commonItemData.searchTags.map((tag: string, idx: number) => (
                        <Tag key={idx} color="blue" style={{ fontSize: '14px', padding: '4px 12px' }}>
                          #{tag}
                        </Tag>
                      ))}
                    </div>
                  </FormSection>
                )}

                {/* 상품정보제공고시 */}
                {commonItemData?.notices && commonItemData.notices.length > 0 && (
                  <FormSection
                    id="notices"
                    title="상품정보제공고시"
                    required
                    helpText="상품 고시 정보"
                    summary={commonItemData.notices[0]?.noticeCategoryName || '기타 재화'}
                    defaultCollapsed={true}
                  >
                    <div>
                      {commonItemData.notices.map((notice: any, idx: number) => (
                        <div key={idx} style={{ marginBottom: '12px', padding: '12px', border: '1px solid #d9d9d9', borderRadius: '4px' }}>
                          <div><strong>{notice.noticeCategoryName}</strong> &gt; {notice.noticeCategoryDetailName}</div>
                          <div style={{ marginTop: '8px' }}>{notice.content}</div>
                        </div>
                      ))}
                    </div>
                  </FormSection>
                )}

                {/* 배송 */}
                <FormSection
                  id="delivery"
                  title="배송"
                  required
                  helpText="배송 정보"
                  summary={`${data.deliveryMethod || '-'} / ${formatDeliveryChargeType(data.deliveryChargeType)} / ${data.deliveryCompanyCode || '-'} / ${data.deliveryCharge === 0 ? '무료배송' : data.deliveryCharge ? `${data.deliveryCharge.toLocaleString()}원` : '-'}`}
                  defaultCollapsed={true}
                >
                  <Descriptions column={2} bordered size="small">
                    <Descriptions.Item label="배송방법">{formatDeliveryMethod(data.deliveryMethod)}</Descriptions.Item>
                    <Descriptions.Item label="택배사 코드">{data.deliveryCompanyCode || '-'}</Descriptions.Item>
                    <Descriptions.Item label="배송비종류">{formatDeliveryChargeType(data.deliveryChargeType)}</Descriptions.Item>
                    <Descriptions.Item label="기본배송비">{data.deliveryCharge ? `${data.deliveryCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
                    <Descriptions.Item label="조건부 무료배송 금액">{data.freeShipOverAmount ? `${data.freeShipOverAmount.toLocaleString()}원` : '-'}</Descriptions.Item>
                    <Descriptions.Item label="초도반품배송비">{data.deliveryChargeOnReturn ? `${data.deliveryChargeOnReturn.toLocaleString()}원` : '-'}</Descriptions.Item>
                    <Descriptions.Item label="도서산간 배송여부">{data.remoteAreaDeliverable || '-'}</Descriptions.Item>
                    <Descriptions.Item label="묶음 배송여부">{data.unionDeliveryType || '-'}</Descriptions.Item>
                    <Descriptions.Item label="출고지주소코드">{data.outboundShippingPlaceCode || '-'}</Descriptions.Item>
                  </Descriptions>
                </FormSection>

                {/* 반품/교환 */}
                <FormSection
                  id="return"
                  title="반품/교환"
                  required
                  helpText="반품/교환 정보"
                  summary={`반품지(${data.returnChargeName || '-'}) / 초도반품비(${data.deliveryChargeOnReturn ? `${data.deliveryChargeOnReturn.toLocaleString()}원` : '-'}) / 반품배송비(${data.returnCharge ? `${data.returnCharge.toLocaleString()}원` : '-'})`}
                  defaultCollapsed={true}
                >
                  <Descriptions column={2} bordered size="small">
                    <Descriptions.Item label="반품지센터코드">{data.returnCenterCode || '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품지담당자명">{data.returnChargeName || '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품지연락처">{data.companyContactNumber || '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품배송비">{data.returnCharge ? `${data.returnCharge.toLocaleString()}원` : '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품지우편번호">{data.returnZipCode || '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품지주소" span={2}>{data.returnAddress || '-'}</Descriptions.Item>
                    <Descriptions.Item label="반품지주소상세" span={2}>{data.returnAddressDetail || '-'}</Descriptions.Item>
                  </Descriptions>
                </FormSection>
              </div>
            </div>
          ) : null}
        </Spin>
      </Modal>
    );
  }

  // 빈 데이터 처리
  if (!data) {
    return (
      <Modal
        title={renderTitle()}
        open={visible}
        onCancel={onClose}
        footer={[
          <Button key="close" type="primary" onClick={onClose}>
            닫기
          </Button>,
        ]}
        centered
        width={900}
      >
        <Empty description={`${getTitle().replace(' 상세', '')} 정보가 없습니다.`} />
      </Modal>
    );
  }

  // 필수 구매 옵션 추출 함수
  const getRequiredAttributes = (attributes: any[] = []): { directRequired: any[]; groupRequired: any[] } => {
    if (!Array.isArray(attributes)) {
      return { directRequired: [], groupRequired: [] };
    }
    
    // 직접 필수 옵션: required=MANDATORY, groupNumber=NONE, exposed=EXPOSED
    const directRequired = attributes.filter(
      (attr: any) =>
        attr.required === 'MANDATORY' &&
        attr.groupNumber === 'NONE' &&
        attr.exposed === 'EXPOSED'
    );
    
    // 그룹 필수 옵션: groupNumber가 있고, 같은 그룹에 2개 이상이면 그 중 하나는 필수
    const groupMap = new Map<string, any[]>();
    attributes.forEach((attr: any) => {
      if (attr.groupNumber && attr.groupNumber !== 'NONE' && attr.exposed === 'EXPOSED') {
        const groupKey = attr.groupNumber;
        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, []);
        }
        groupMap.get(groupKey)!.push(attr);
      }
    });
    
    const groupRequired: any[] = [];
    groupMap.forEach((groupAttrs) => {
      if (groupAttrs.length >= 2) {
        groupRequired.push(...groupAttrs);
      }
    });
    
    return { directRequired, groupRequired };
  };

  // null/undefined 값을 '-'로 변환하는 헬퍼 함수
  const formatValue = (value: any): string => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }
    return String(value);
  };

  // 메타정보는 자동 렌더링
  if (type === 'meta') {
    // 카테고리 추천 데이터인지 확인 (predictedCategoryId가 있으면 카테고리 추천)
    const isCategoryRecommendation = data?.predictedCategoryId !== undefined;
    
    if (isCategoryRecommendation) {
      // 카테고리 추천 데이터 렌더링
      return (
        <Modal
          title="카테고리 추천 상세"
          open={visible}
          onCancel={onClose}
          footer={[
            <Button key="close" type="primary" onClick={onClose}>
              닫기
            </Button>,
          ]}
          centered
          width={900}
        >
          <Descriptions
            bordered
            column={1}
            size="small"
            labelStyle={{
              backgroundColor: '#f5f5f5',
              fontWeight: 600,
              width: '200px',
            }}
          >
            <Descriptions.Item label="상품명">
              <Text>{formatValue(data?.productName)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="상품 상세설명">
              <Text>{formatValue(data?.productDescription)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="브랜드">
              <Text>{formatValue(data?.brand)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="판매자 상품코드">
              <Text>{formatValue(data?.sellerSkuCode)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="추천 카테고리 ID">
              <Text code>{formatValue(data?.predictedCategoryId)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="추천 카테고리명">
              <Text strong>{formatValue(data?.predictedCategoryName)}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="결과 타입">
              <Tag color={data?.autoCategorizationPredictionResultType === 'SUCCESS' ? 'success' : 'warning'}>
                {formatValue(data?.autoCategorizationPredictionResultType)}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="코멘트">
              <Text>{formatValue(data?.comment)}</Text>
            </Descriptions.Item>
            {data?.attributes && Array.isArray(data.attributes) && data.attributes.length > 0 && (
              <Descriptions.Item label="상품속성정보">
                <div>
                  {data.attributes.map((attr: any, index: number) => (
                    <div key={index} style={{ marginBottom: '4px' }}>
                      <Text strong>{attr.key}:</Text> <Text>{formatValue(attr.value)}</Text>
                    </div>
                  ))}
                </div>
              </Descriptions.Item>
            )}
          </Descriptions>
        </Modal>
      );
    }
    
    const attributes = data?.attributes || [];
    const { directRequired, groupRequired } = getRequiredAttributes(attributes);
    const hasRequiredAttributes = directRequired.length > 0 || groupRequired.length > 0;
    
    // 선택 옵션 추출 (OPTIONAL이고 EXPOSED인 것)
    const optionalAttributes = attributes.filter(
      (attr: any) =>
        attr.required === 'OPTIONAL' &&
        attr.exposed === 'EXPOSED'
    );
    
    // 검색 옵션 추출 (exposed='NONE'인 것)
    const searchAttributes = attributes.filter(
      (attr: any) => attr.exposed === 'NONE'
    );
    
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [alertExpanded, setAlertExpanded] = useState(true);
    
    // 옵션 클릭 시 스크롤 이동 함수
    const scrollToAttribute = (attributeName: string) => {
      const element = document.getElementById(`attribute-${attributeName}`);
      if (element && scrollContainerRef.current) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // 하이라이트 효과
        element.style.transition = 'background-color 0.3s';
        element.style.backgroundColor = '#e6f7ff';
        setTimeout(() => {
          element.style.backgroundColor = '';
        }, 2000);
      }
    };

    // 스크롤 위치 감지
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const handleScroll = () => {
        setShowScrollTop(container.scrollTop > 100);
      };

      container.addEventListener('scroll', handleScroll);
      // 초기 체크
      handleScroll();

      return () => {
        container.removeEventListener('scroll', handleScroll);
      };
    }, [visible, data]);

    // 최상단으로 이동
    const scrollToTop = () => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({
          top: 0,
          behavior: 'smooth',
        });
      }
    };

    return (
      <Modal
        title={renderTitle()}
        open={visible}
        onCancel={onClose}
        footer={[
          <Button key="close" type="primary" onClick={onClose}>
            닫기
          </Button>,
        ]}
        centered
        width={1000}
      >
        <div 
          ref={scrollContainerRef}
          style={{ 
            maxHeight: '70vh', 
            overflowY: 'auto',
            overflowX: 'hidden',
            paddingRight: '8px',
            position: 'relative',
          }}
          className="meta-info-scroll-container"
        >
          {/* 필수 구매 옵션 알림 */}
          {hasRequiredAttributes && (
            <div
              style={{
                marginBottom: '30px',
                padding: '12px 16px',
                backgroundColor: '#fffbe6',
                border: '1px solid #ffe58f',
                borderRadius: '6px',
                fontSize: '14px',
                lineHeight: '22px',
              }}
            >
              {/* 헤더 영역 - 항상 동일한 구조 */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center',
                gap: '8px',
                fontSize: '14px', 
                lineHeight: '22px',
                minHeight: '22px',
                padding: 0,
                margin: 0
              }}>
                <span style={{
                  fontSize: '15px',
                  lineHeight: '22px',
                  height: '22px',
                  color: '#faad14',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  ⚠️
                </span>
                <span style={{ 
                  fontSize: '15px', 
                  fontWeight: 500,
                  lineHeight: '22px',
                  height: '22px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  flex: 1
                }}>
                  필수 구매 옵션 안내
                </span>
                <Button
                  type="text"
                  size="small"
                  icon={alertExpanded ? <UpOutlined /> : <DownOutlined />}
                  onClick={() => setAlertExpanded(!alertExpanded)}
                  style={{ 
                    padding: 0, 
                    height: '22px',
                    width: '22px',
                    minWidth: '22px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                />
              </div>
              
              {/* 설명 영역 - display로 제어 */}
              {alertExpanded && (
                <div style={{ 
                  fontSize: '13px', 
                  lineHeight: '20px',
                  marginTop: '12px',
                  paddingTop: '12px',
                  borderTop: '1px solid #ffe58f'
                }}>
                  {directRequired.length > 0 && (
                    <div style={{ marginTop: '8px', marginBottom: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                        <Text style={{ 
                          color: '#000', 
                          whiteSpace: 'nowrap', 
                          minWidth: '120px', 
                          flexShrink: 0, 
                          fontSize: '13px', 
                          lineHeight: '20px',
                          display: 'inline-block'
                        }}>
                          필수옵션 ({directRequired.length}개)
                        </Text>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', flex: 1 }}>
                          {directRequired.map((attr: any, idx: number) => (
                            <Tag 
                              key={idx} 
                              color="red" 
                              className="option-tag-clickable"
                              style={{ 
                                whiteSpace: 'nowrap', 
                                cursor: 'pointer', 
                                fontSize: '13px', 
                                lineHeight: '20px',
                                margin: 0
                              }}
                              onClick={() => scrollToAttribute(attr.attributeTypeName)}
                            >
                              {attr.attributeTypeName} ({attr.dataType})
                            </Tag>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {optionalAttributes.length > 0 && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                        <Text strong style={{ 
                          color: '#000', 
                          whiteSpace: 'nowrap', 
                          minWidth: '100px', 
                          flexShrink: 0, 
                          fontSize: '13px', 
                          lineHeight: '20px',
                          display: 'inline-block'
                        }}>
                          선택옵션 ({optionalAttributes.length}개)
                        </Text>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', flex: 1 }}>
                          {optionalAttributes.map((attr: any, idx: number) => (
                            <Tag 
                              key={idx} 
                              color="default" 
                              className="option-tag-clickable"
                              style={{ 
                                whiteSpace: 'nowrap', 
                                cursor: 'pointer', 
                                fontSize: '13px', 
                                lineHeight: '20px',
                                margin: 0
                              }}
                              onClick={() => scrollToAttribute(attr.attributeTypeName)}
                            >
                              {attr.attributeTypeName} ({attr.dataType})
                            </Tag>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {searchAttributes.length > 0 && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                        <Text style={{ 
                          color: '#000', 
                          whiteSpace: 'nowrap', 
                          minWidth: '120px', 
                          flexShrink: 0, 
                          fontSize: '13px', 
                          lineHeight: '20px',
                          display: 'inline-block'
                        }}>
                          검색옵션 ({searchAttributes.length}개)
                        </Text>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', flex: 1 }}>
                          {searchAttributes.map((attr: any, idx: number) => (
                            <Tag 
                              key={idx} 
                              color="default" 
                              className="option-tag-clickable"
                              style={{ 
                                whiteSpace: 'nowrap', 
                                cursor: 'pointer', 
                                fontSize: '13px', 
                                lineHeight: '20px',
                                margin: 0
                              }}
                              onClick={() => scrollToAttribute(attr.attributeTypeName)}
                            >
                              {attr.attributeTypeName} ({attr.dataType})
                            </Tag>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {groupRequired.length > 0 && (
                    <div style={{ marginTop: '8px' }}>
                      <Text strong style={{ 
                        color: '#faad14', 
                        fontSize: '13px', 
                        lineHeight: '20px',
                        display: 'block'
                      }}>
                        그룹 필수 옵션 (각 그룹에서 1개 선택 필수):
                      </Text>
                      <div style={{ marginTop: '4px', marginLeft: '16px' }}>
                        {Array.from(new Set(groupRequired.map((a: any) => a.groupNumber))).map((groupNum: string | number) => {
                          const groupAttrs = groupRequired.filter((a: any) => a.groupNumber === groupNum);
                          return (
                            <div key={String(groupNum)} style={{ marginBottom: '8px' }}>
                              <Text type="secondary" style={{ 
                                fontSize: '13px', 
                                lineHeight: '20px',
                                display: 'inline-block'
                              }}>
                                그룹 {String(groupNum)}:
                              </Text>
                              {groupAttrs.map((attr: any, idx: number) => (
                                <Tag key={idx} color="orange" style={{ 
                                  marginLeft: '4px', 
                                  marginBottom: '4px', 
                                  fontSize: '13px', 
                                  lineHeight: '20px'
                                }}>
                                  {attr.attributeTypeName} ({attr.dataType})
                                </Tag>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* attributes 섹션 강화 */}
          {attributes.length > 0 && (
            <>
              <div style={{ marginBottom: '24px' }}>
                {attributes.map((attr: any, idx: number) => {
                  const isDirectRequired =
                    attr.required === 'MANDATORY' &&
                    attr.groupNumber === 'NONE' &&
                    attr.exposed === 'EXPOSED';
                  const isGroupRequired =
                    attr.groupNumber &&
                    attr.groupNumber !== 'NONE' &&
                    attr.exposed === 'EXPOSED' &&
                    groupRequired.some((g: any) => g.groupNumber === attr.groupNumber);

                  return (
                    <div
                      key={idx}
                      id={`attribute-${attr.attributeTypeName}`}
                      style={{
                        marginBottom: '16px',
                        padding: '16px',
                        border: isDirectRequired || isGroupRequired ? '2px solid #ff4d4f' : '1px solid #d9d9d9',
                        borderRadius: '6px',
                        backgroundColor: isDirectRequired || isGroupRequired ? '#fff1f0' : '#fff',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                        <Text strong style={{ fontSize: '15px' }}>
                          {attr.attributeTypeName}
                        </Text>
                        {isDirectRequired && (
                          <Tag color="red" style={{ marginLeft: '8px' }}>
                            필수
                          </Tag>
                        )}
                        {isGroupRequired && (
                          <Tag color="orange" style={{ marginLeft: '8px' }}>
                            그룹 필수 (그룹 {attr.groupNumber})
                          </Tag>
                        )}
                        {attr.exposed === 'EXPOSED' && (
                          <Tag color="blue" style={{ marginLeft: '8px' }}>
                            구매옵션
                          </Tag>
                        )}
                        {attr.exposed === 'NONE' && (
                          <Tag color="default" style={{ marginLeft: '8px' }}>
                            검색옵션
                          </Tag>
                        )}
                      </div>
                      <Descriptions
                        bordered
                        column={2}
                        size="small"
                        style={{ marginTop: '8px' }}
                        labelStyle={{
                          backgroundColor: '#f5f5f5',
                          fontWeight: 600,
                          width: '150px',
                          whiteSpace: 'nowrap',
                        }}
                        contentStyle={{
                          whiteSpace: 'nowrap',
                          wordBreak: 'keep-all',
                        }}
                      >
                        <Descriptions.Item label="필수여부">
                          <Text
                            style={{
                              color:
                                attr.required === 'MANDATORY'
                                  ? '#ff4d4f'
                                  : attr.required === 'OPTIONAL'
                                  ? '#52c41a'
                                  : '#999',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {attr.required === 'MANDATORY'
                              ? '필수'
                              : attr.required === 'OPTIONAL'
                              ? '선택'
                              : attr.required || '-'}
                          </Text>
                        </Descriptions.Item>
                        <Descriptions.Item label="데이터 타입">
                          <Text code style={{ whiteSpace: 'nowrap' }}>{attr.dataType || '-'}</Text>
                        </Descriptions.Item>
                        <Descriptions.Item label="기본 단위">
                          <Text style={{ whiteSpace: 'nowrap' }}>{attr.basicUnit || '-'}</Text>
                        </Descriptions.Item>
                        <Descriptions.Item label="사용 가능 단위">
                          <div style={{ whiteSpace: 'normal' }}>
                            {attr.usableUnits && attr.usableUnits.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                {attr.usableUnits.map((unit: string, uIdx: number) => (
                                  <Tag key={uIdx}>{unit}</Tag>
                                ))}
                              </div>
                            ) : (
                              <Text type="secondary">-</Text>
                            )}
                          </div>
                        </Descriptions.Item>
                        {attr.groupNumber && attr.groupNumber !== 'NONE' && (
                          <Descriptions.Item label="그룹 번호">
                            <Text code style={{ whiteSpace: 'nowrap' }}>{attr.groupNumber}</Text>
                          </Descriptions.Item>
                        )}
                        {attr.inputType && (
                          <Descriptions.Item label="입력 타입">
                            <Text code style={{ whiteSpace: 'nowrap' }}>{attr.inputType}</Text>
                          </Descriptions.Item>
                        )}
                        {attr.inputValues && attr.inputValues.length > 0 && (
                          <Descriptions.Item label="입력 가능 값" span={2}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', whiteSpace: 'normal' }}>
                              {attr.inputValues.map((value: string, vIdx: number) => (
                                <Tag key={vIdx} color="cyan">
                                  {value}
                                </Tag>
                              ))}
                            </div>
                          </Descriptions.Item>
                        )}
                      </Descriptions>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* 나머지 정보 */}
          <Descriptions
            bordered
            column={1}
            size="small"
            labelStyle={{
              backgroundColor: '#f5f5f5',
              fontWeight: 600,
              width: '200px',
            }}
          >
            {Object.keys(data || {})
              .filter((key) => key !== 'attributes')
              .map((key) => {
                const value = data[key];
                if (key === 'attributes') return null;
                return (
                  <Descriptions.Item key={key} label={key}>
                    {Array.isArray(value) ? (
                      <Text>{`[${value.length}개 항목]`}</Text>
                    ) : typeof value === 'object' && value !== null ? (
                      <Text>{JSON.stringify(value, null, 2)}</Text>
                    ) : (
                      <Text>{String(value)}</Text>
                    )}
                  </Descriptions.Item>
                );
              })}
          </Descriptions>
        </div>
        {/* 최상단 이동 버튼 */}
        {showScrollTop && (
          <FloatButton
            icon={<VerticalAlignTopOutlined />}
            type="primary"
            style={{
              right: 24,
              bottom: 24,
            }}
            onClick={scrollToTop}
            tooltip="맨 위로"
          />
        )}
      </Modal>
    );
  }

  // 출고지/반품지 렌더링
  const isOutbound = type === 'outbound';
  const codeKey = isOutbound ? 'outboundShippingPlaceCode' : 'returnCenterCode';
  const codeLabel = isOutbound ? '출고지 코드' : '반품지 코드';
  const nameLabel = isOutbound ? '출고지명' : '반품지명';

  return (
    <Modal
      title={getTitle()}
      open={visible}
      onCancel={onClose}
      footer={[
        <Button key="close" type="primary" onClick={onClose}>
          닫기
        </Button>,
      ]}
      centered
      width={900}
    >
      <div style={{ maxHeight: '70vh', overflowY: 'auto' }}>
        {/* 기본 정보 */}
        <Descriptions
          bordered
          column={1}
          size="small"
          labelStyle={{
            backgroundColor: '#f5f5f5',
            fontWeight: 600,
            width: '200px',
          }}
        >
          <Descriptions.Item label={codeLabel}>
            <Text code>{data[codeKey] || '-'}</Text>
          </Descriptions.Item>
          <Descriptions.Item label={nameLabel}>
            <Text strong>{data.shippingPlaceName || '-'}</Text>
          </Descriptions.Item>
          {data.placeAddresses && (
            <Descriptions.Item label="주소">
              <Text>{formatAddress(data.placeAddresses)}</Text>
            </Descriptions.Item>
          )}
          {data.placeAddresses?.[0]?.companyContactNumber && (
            <Descriptions.Item label="전화번호">
              <Text>{data.placeAddresses[0].companyContactNumber}</Text>
            </Descriptions.Item>
          )}
          {data.usable !== undefined && (
            <Descriptions.Item label="사용 가능">
              <Text style={{ color: data.usable ? '#52c41a' : '#ff4d4f' }}>
                {data.usable ? '사용 가능' : '사용 불가'}
              </Text>
            </Descriptions.Item>
          )}
          {isOutbound && data.global !== undefined && (
            <Descriptions.Item label="국내/해외">
              <Text>{data.global ? '해외' : '국내'}</Text>
            </Descriptions.Item>
          )}
          {(data.createDate || data.createdAt) && (
            <Descriptions.Item label="생성일">
              <Text>
                {(() => {
                  try {
                    const date = new Date(data.createDate || data.createdAt);
                    return date.toLocaleString('ko-KR', {
                      year: 'numeric',
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                  } catch {
                    return data.createDate || data.createdAt || '-';
                  }
                })()}
              </Text>
            </Descriptions.Item>
          )}
        </Descriptions>

        {/* 반품지만: 요금 정보 */}
        {!isOutbound && (
          <>
            <Divider orientation="left" style={{ marginTop: '24px', marginBottom: '16px' }}>
              <Text strong style={{ fontSize: '16px' }}>
                판매자 신용 요금
              </Text>
            </Divider>
            <Descriptions
              bordered
              column={2}
              size="small"
              labelStyle={{
                backgroundColor: '#f5f5f5',
                fontWeight: 600,
                width: '200px',
              }}
            >
              <Descriptions.Item label="2kg">
                <Text>{formatFee(data.vendorCreditFee02kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="5kg">
                <Text>{formatFee(data.vendorCreditFee05kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="10kg">
                <Text>{formatFee(data.vendorCreditFee10kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="20kg">
                <Text>{formatFee(data.vendorCreditFee20kg)}</Text>
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left" style={{ marginTop: '24px', marginBottom: '16px' }}>
              <Text strong style={{ fontSize: '16px' }}>
                판매자 현금 요금
              </Text>
            </Divider>
            <Descriptions
              bordered
              column={2}
              size="small"
              labelStyle={{
                backgroundColor: '#f5f5f5',
                fontWeight: 600,
                width: '200px',
              }}
            >
              <Descriptions.Item label="2kg">
                <Text>{formatFee(data.vendorCashFee02kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="5kg">
                <Text>{formatFee(data.vendorCashFee05kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="10kg">
                <Text>{formatFee(data.vendorCashFee10kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="20kg">
                <Text>{formatFee(data.vendorCashFee20kg)}</Text>
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left" style={{ marginTop: '24px', marginBottom: '16px' }}>
              <Text strong style={{ fontSize: '16px' }}>
                구매자 현금 요금 (착불)
              </Text>
            </Divider>
            <Descriptions
              bordered
              column={2}
              size="small"
              labelStyle={{
                backgroundColor: '#f5f5f5',
                fontWeight: 600,
                width: '200px',
              }}
            >
              <Descriptions.Item label="2kg">
                <Text>{formatFee(data.consumerCashFee02kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="5kg">
                <Text>{formatFee(data.consumerCashFee05kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="10kg">
                <Text>{formatFee(data.consumerCashFee10kg)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="20kg">
                <Text>{formatFee(data.consumerCashFee20kg)}</Text>
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left" style={{ marginTop: '24px', marginBottom: '16px' }}>
              <Text strong style={{ fontSize: '16px' }}>
                반품비
              </Text>
            </Divider>
            <Descriptions
              bordered
              column={2}
              size="small"
              labelStyle={{
                backgroundColor: '#f5f5f5',
                fontWeight: 600,
                width: '200px',
              }}
            >
              <Descriptions.Item label="2kg">
                <Text style={{ color: '#ff4d4f', fontWeight: 600 }}>
                  {formatFee(data.returnFee02kg)}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="5kg">
                <Text style={{ color: '#ff4d4f', fontWeight: 600 }}>
                  {formatFee(data.returnFee05kg)}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="10kg">
                <Text style={{ color: '#ff4d4f', fontWeight: 600 }}>
                  {formatFee(data.returnFee10kg)}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="20kg">
                <Text style={{ color: '#ff4d4f', fontWeight: 600 }}>
                  {formatFee(data.returnFee20kg)}
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </>
        )}
      </div>
    </Modal>
  );
};

export default ApiDetailModal;

