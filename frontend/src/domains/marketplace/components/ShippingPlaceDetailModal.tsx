import React from 'react';
import { Modal, Button, Descriptions, Divider, Typography, Empty } from 'antd';

const { Text } = Typography;

interface ShippingPlaceDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
  type: 'outbound' | 'inbound'; // 출고지 또는 반품지
}

const ShippingPlaceDetailModal: React.FC<ShippingPlaceDetailModalProps> = ({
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
      // 숫자를 찾을 수 없으면 빈 값 반환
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

  if (!data) {
    return (
      <Modal
        title={type === 'outbound' ? '출고지 상세' : '반품지 상세'}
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
        <Empty description={`${type === 'outbound' ? '출고지' : '반품지'} 정보가 없습니다.`} />
      </Modal>
    );
  }

  const isOutbound = type === 'outbound';
  const codeKey = isOutbound ? 'outboundShippingPlaceCode' : 'returnCenterCode';
  const codeLabel = isOutbound ? '출고지 코드' : '반품지 코드';
  const nameLabel = isOutbound ? '출고지명' : '반품지명';

  return (
    <Modal
      title={isOutbound ? '출고지 상세' : '반품지 상세'}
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

export default ShippingPlaceDetailModal;


