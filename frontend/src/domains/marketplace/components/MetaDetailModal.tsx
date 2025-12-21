import React from 'react';
import { Modal, Button, Descriptions, Typography } from 'antd';

const { Text } = Typography;

interface MetaDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
}

const MetaDetailModal: React.FC<MetaDetailModalProps> = ({
  visible,
  onClose,
  data,
}) => {
  // 객체를 Descriptions 형식으로 변환하는 함수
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
                    {typeof item === 'object' ? (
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

  if (!data) {
    return null;
  }

  return (
    <Modal
      title="메타정보 상세"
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
          {renderDescriptions(data)}
        </Descriptions>
      </div>
    </Modal>
  );
};

export default MetaDetailModal;


