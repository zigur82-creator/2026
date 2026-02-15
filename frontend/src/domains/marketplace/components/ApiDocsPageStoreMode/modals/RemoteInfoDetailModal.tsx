/**
 * 도서산간 배송비 상세 모달 (출고지 전용)
 */
import React from 'react';
import { Modal, Button, Tag, Descriptions, Empty } from 'antd';
import { Typography } from 'antd';
import { getDeliveryCompanyName } from '../../../../../shared/utils/deliveryCompany';

const { Text } = Typography;

interface RemoteInfoDetailModalProps {
  visible: boolean;
  onClose: () => void;
  remoteInfos: any[];
}

const RemoteInfoDetailModal: React.FC<RemoteInfoDetailModalProps> = ({
  visible,
  onClose,
  remoteInfos,
}) => {
  // 배송비 객체를 숫자로 변환하는 함수
  const formatDeliveryFee = (fee: any): string => {
    if (fee === null || fee === undefined) return '-';

    if (typeof fee === 'number') {
      return `${fee.toLocaleString()}원`;
    }

    if (typeof fee === 'object' && fee !== null) {
      if (fee.units !== undefined && fee.nanos !== undefined) {
        const total = fee.units + (fee.nanos / 1000000000);
        return `${Math.round(total).toLocaleString()}원`;
      }
      if (fee.units !== undefined) {
        const amount = typeof fee.units === 'number' ? fee.units : parseInt(fee.units) || 0;
        return `${amount.toLocaleString()}원`;
      }
      const numericValue = Object.values(fee).find(v => typeof v === 'number') as number | undefined;
      if (numericValue !== undefined) {
        return `${numericValue.toLocaleString()}원`;
      }
      return '-';
    }

    if (typeof fee === 'string') {
      const numValue = parseFloat(fee);
      if (!isNaN(numValue)) {
        return `${Math.round(numValue).toLocaleString()}원`;
      }
    }

    return '-';
  };

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>도서산간 배송비 상세</span>
          <Tag color="blue">{remoteInfos.length}개</Tag>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={[
        <Button key="close" type="primary" onClick={onClose}>
          닫기
        </Button>
      ]}
      centered
      width={700}
    >
      {remoteInfos.length > 0 ? (
        <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {remoteInfos.map((remoteInfo: any, index: number) => (
            <div
              key={remoteInfo.remoteInfoId || index}
              style={{
                marginBottom: index < remoteInfos.length - 1 ? '24px' : 0,
                padding: '16px',
                backgroundColor: '#fafafa',
                borderRadius: '8px',
                border: '1px solid #d9d9d9'
              }}
            >
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                marginBottom: '16px',
                paddingBottom: '12px',
                borderBottom: '2px solid #e8e8e8'
              }}>
                <Text strong style={{ fontSize: '16px' }}>
                  배송정보 {index + 1}
                  {remoteInfo.remoteInfoId && (
                    <Text type="secondary" style={{ fontSize: '12px', marginLeft: '8px' }}>
                      (ID: {remoteInfo.remoteInfoId})
                    </Text>
                  )}
                </Text>
              </div>
              
              <Descriptions
                bordered
                column={2}
                size="small"
                labelStyle={{ 
                  backgroundColor: '#f5f5f5',
                  fontWeight: 600,
                  width: '160px'
                }}
              >
                {remoteInfo.remoteInfoId !== undefined && (
                  <Descriptions.Item label="배송정보 ID">
                    <Text code>{remoteInfo.remoteInfoId}</Text>
                  </Descriptions.Item>
                )}
                {remoteInfo.deliveryCode && (
                  <Descriptions.Item label="택배사">
                    <div>
                      <Text strong>{getDeliveryCompanyName(remoteInfo.deliveryCode)}</Text>
                      <Text type="secondary" style={{ marginLeft: '8px', fontSize: '12px' }}>
                        ({remoteInfo.deliveryCode})
                      </Text>
                    </div>
                  </Descriptions.Item>
                )}
                {remoteInfo.jeju !== undefined && (
                  <Descriptions.Item label="제주 지역 배송비">
                    <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
                      {formatDeliveryFee(remoteInfo.jeju)}
                    </Text>
                  </Descriptions.Item>
                )}
                {remoteInfo.notJeju !== undefined && (
                  <Descriptions.Item label="제주외 지역 배송비">
                    <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
                      {formatDeliveryFee(remoteInfo.notJeju)}
                    </Text>
                  </Descriptions.Item>
                )}
                {remoteInfo.usable !== undefined && (
                  <Descriptions.Item label="유효 여부">
                    <Tag color={remoteInfo.usable ? 'green' : 'red'}>
                      {remoteInfo.usable ? '유효' : '무효'}
                    </Tag>
                  </Descriptions.Item>
                )}
                {Object.keys(remoteInfo).map((key) => {
                  const excludedKeys = ['remoteInfoId', 'deliveryCode', 'jeju', 'notJeju', 'usable'];
                  if (excludedKeys.includes(key)) return null;
                  
                  const value = remoteInfo[key];
                  if (value === null || value === undefined || value === '') return null;
                  
                  return (
                    <Descriptions.Item 
                      key={key} 
                      label={key}
                      span={typeof value === 'object' ? 2 : 1}
                    >
                      {typeof value === 'object' ? (
                        <pre style={{ 
                          margin: 0,
                          fontSize: '12px',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word'
                        }}>
                          {JSON.stringify(value, null, 2)}
                        </pre>
                      ) : typeof value === 'boolean' ? (
                        <Tag color={value ? 'green' : 'red'}>
                          {value ? 'true' : 'false'}
                        </Tag>
                      ) : (
                        String(value)
                      )}
                    </Descriptions.Item>
                  );
                })}
              </Descriptions>
            </div>
          ))}
        </div>
      ) : (
        <Empty description="도서산간 배송비 정보가 없습니다." />
      )}
    </Modal>
  );
};

export default RemoteInfoDetailModal;

