/**
 * 반품비 상세 모달
 */
import React from 'react';
import { Modal, Button, Tag, Descriptions, Empty, Divider } from 'antd';
import { Typography } from 'antd';
import { getDeliveryCompanyName } from '../../../../../shared/utils/deliveryCompany';

const { Text } = Typography;

interface ReturnFeeDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
}

// 배송비 포맷팅 함수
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
  }
  
  return String(fee);
};

const ReturnFeeDetailModal: React.FC<ReturnFeeDetailModalProps> = ({
  visible,
  onClose,
  data,
}) => {
  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>반품비 상세</span>
          <Tag color="blue">반품비</Tag>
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
      {data ? (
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
          <Descriptions.Item label="반품지 코드">
            <Text code>{data.returnCenterCode || '-'}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="반품지명">
            <Text>{data.shippingPlaceName || '-'}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="택배사">
            <div>
              <Text strong>{getDeliveryCompanyName(data.deliverCode)}</Text>
              <Text type="secondary" style={{ marginLeft: '8px', fontSize: '12px' }}>
                ({data.deliverCode || '-'})
              </Text>
            </div>
          </Descriptions.Item>
          <Descriptions.Item label="굿스플로 상태">
            {data.goodsflowStatus || '-'}
          </Descriptions.Item>
          <Divider orientation="left" plain style={{ margin: '16px 0' }}>
            <Text strong>업체 귀책 반품비 (신용)</Text>
          </Divider>
          <Descriptions.Item label="~5kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCreditFee05kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~10kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCreditFee10kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~20kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCreditFee20kg)}
            </Text>
          </Descriptions.Item>
          <Divider orientation="left" plain style={{ margin: '16px 0' }}>
            <Text strong>업체 귀책 반품비 (현금)</Text>
          </Divider>
          <Descriptions.Item label="~5kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCashFee05kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~10kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCashFee10kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~20kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.vendorCashFee20kg)}
            </Text>
          </Descriptions.Item>
          <Divider orientation="left" plain style={{ margin: '16px 0' }}>
            <Text strong>고객 귀책 반품비 (현금)</Text>
          </Divider>
          <Descriptions.Item label="~5kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.consumerCashFee05kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~10kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.consumerCashFee10kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~20kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.consumerCashFee20kg)}
            </Text>
          </Descriptions.Item>
          <Divider orientation="left" plain style={{ margin: '16px 0' }}>
            <Text strong>반품비 (고객 부담)</Text>
          </Divider>
          <Descriptions.Item label="~5kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.returnFee05kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~10kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.returnFee10kg)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="~20kg">
            <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
              {formatDeliveryFee(data.returnFee20kg)}
            </Text>
          </Descriptions.Item>
          {data.usable !== undefined && (
            <Descriptions.Item label="사용 가능 여부">
              <Tag color={data.usable ? 'green' : 'red'}>
                {data.usable ? '사용 가능' : '사용 불가'}
              </Tag>
            </Descriptions.Item>
          )}
          {data.createdAt && (
            <Descriptions.Item label="생성일">
              {new Date(data.createdAt).toLocaleString('ko-KR', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </Descriptions.Item>
          )}
        </Descriptions>
      ) : (
        <Empty description="반품비 정보가 없습니다." />
      )}
    </Modal>
  );
};

export default ReturnFeeDetailModal;

