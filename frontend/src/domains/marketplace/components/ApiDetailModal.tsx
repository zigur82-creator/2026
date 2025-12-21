import React, { useState, useEffect, useRef } from 'react';
import { Modal, Button, Descriptions, Divider, Typography, Empty, Tag, FloatButton } from 'antd';
import { VerticalAlignTopOutlined, UpOutlined, DownOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface ApiDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
  type: 'outbound' | 'inbound' | 'meta'; // 출고지, 반품지, 메타정보
}

const ApiDetailModal: React.FC<ApiDetailModalProps> = ({
  visible,
  onClose,
  data,
  type,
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
      default:
        return '상세 정보';
    }
  };

  // 빈 데이터 처리
  if (!data) {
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

  // 메타정보는 자동 렌더링
  if (type === 'meta') {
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
        title={getTitle()}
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

