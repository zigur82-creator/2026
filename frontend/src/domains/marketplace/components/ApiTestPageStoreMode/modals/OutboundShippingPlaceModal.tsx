/**
 * 출고지 추가/수정 모달
 */
import React from 'react';
import { Modal, Form, Input, Select, Divider, message } from 'antd';
import { Typography } from 'antd';
import type { PlaceAddressFields } from '../types';
import { DEFAULT_PLACE_ADDRESS_FIELDS } from '../constants';
import { buildPlaceAddressesJson } from '../utils';
import { apiClient } from '../../../../../shared/api/client';
import { transformCoupangRequestBody, createCoupangRequestHeaders } from '../../../../../shared/utils/coupang';
import { getOutboundApis } from '../constants';
import { getBaseUrl } from '../utils';
import type { MarketplaceSetting } from '../../../api/marketplaceSetting';
import type { StoreDetail, UserInfo } from '../types';

const { Text } = Typography;

interface OutboundShippingPlaceModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  onCancel: () => void;
  onSuccess: () => void;
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  userInfo: UserInfo | null;
  initialData?: any;
  placeAddressFields: PlaceAddressFields;
  setPlaceAddressFields: React.Dispatch<React.SetStateAction<PlaceAddressFields>>;
}

const OutboundShippingPlaceModal: React.FC<OutboundShippingPlaceModalProps> = ({
  visible,
  mode,
  onCancel,
  onSuccess,
  selectedStore,
  selectedStoreDetail,
  userInfo,
  initialData,
  placeAddressFields,
  setPlaceAddressFields,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (visible && mode === 'edit' && initialData) {
      form.setFieldsValue({
        outboundShippingPlaceCode: initialData.outboundShippingPlaceCode,
        shippingPlaceName: initialData.shippingPlaceName,
        usable: initialData.usable !== false,
        global: initialData.global === true,
      });
      if (initialData.placeAddresses && initialData.placeAddresses.length > 0) {
        const addr = initialData.placeAddresses[0];
        setPlaceAddressFields({
          addressType: addr.addressType || 'JIBUN',
          countryCode: addr.countryCode || 'KR',
          companyContactNumber: addr.companyContactNumber || '',
          phoneNumber2: addr.phoneNumber2 || '',
          returnZipCode: addr.returnZipCode || '',
          returnAddress: addr.returnAddress || '',
          returnAddressDetail: addr.returnAddressDetail || '',
        });
      }
    } else if (visible && mode === 'create') {
      form.resetFields();
      setPlaceAddressFields(DEFAULT_PLACE_ADDRESS_FIELDS);
    }
  }, [visible, mode, initialData, form, setPlaceAddressFields]);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);

      if (mode === 'create') {
        const createApi = getOutboundApis().create;
        const apiPath = createApi.path.replace('{vendorId}', selectedStoreDetail?.company_code || '');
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

        const requestBody: any = {
          vendorId: selectedStoreDetail?.company_code || '',
          userId: userInfo?.username || userInfo?.email || '',
          shippingPlaceName: values.shippingPlaceName,
          usable: values.usable !== false,
          global: values.global === true,
          placeAddresses: buildPlaceAddressesJson(placeAddressFields),
        };

        const transformedBody = transformCoupangRequestBody(requestBody);

        await apiClient.post(proxyUrl, transformedBody, { headers: requestHeaders });
        message.success('출고지가 생성되었습니다.');
        onSuccess();
        onCancel();
        form.resetFields();
      } else {
        const updateApi = getOutboundApis().update;
        const apiPath = updateApi.path
          .replace('{vendorId}', selectedStoreDetail?.company_code || '')
          .replace('{outboundShippingPlaceCode}', String(values.outboundShippingPlaceCode));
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

        const requestBody: any = {
          vendorId: selectedStoreDetail?.company_code || '',
          userId: userInfo?.username || userInfo?.email || '',
          outboundShippingPlaceCode: Number(values.outboundShippingPlaceCode),
          shippingPlaceName: values.shippingPlaceName,
          usable: values.usable !== false,
          global: values.global === true,
          placeAddresses: buildPlaceAddressesJson(placeAddressFields),
        };

        const transformedBody = transformCoupangRequestBody(requestBody);

        await apiClient.put(proxyUrl, transformedBody, { headers: requestHeaders });
        message.success('출고지가 수정되었습니다.');
        onSuccess();
        onCancel();
        form.resetFields();
      }
    } catch (error: any) {
      console.error('출고지 저장 실패:', error);
      message.error(error.response?.data?.message || '출고지 저장에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={mode === 'create' ? '출고지 추가' : '출고지 수정'}
      open={visible}
      onCancel={onCancel}
      onOk={handleSave}
      okText="저장"
      cancelText="취소"
      centered
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical">
        {mode === 'edit' && (
          <Form.Item
            name="outboundShippingPlaceCode"
            label="출고지 코드"
            rules={[{ required: true, message: '출고지 코드를 입력해주세요.' }]}
          >
            <Input disabled />
          </Form.Item>
        )}
        <Form.Item
          name="shippingPlaceName"
          label="출고지 이름"
          rules={[{ required: true, message: '출고지 이름을 입력해주세요.' }]}
        >
          <Input placeholder="출고지 이름을 입력하세요" maxLength={50} />
        </Form.Item>
        <Form.Item
          name="usable"
          label="사용 가능 여부"
          initialValue={true}
        >
          <Select>
            <Select.Option value={true}>사용 가능</Select.Option>
            <Select.Option value={false}>사용 불가</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item
          name="global"
          label="국내/해외"
          initialValue={false}
        >
          <Select>
            <Select.Option value={false}>국내</Select.Option>
            <Select.Option value={true}>해외</Select.Option>
          </Select>
        </Form.Item>
        <Divider>출고지 주소</Divider>
        <div style={{ padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>주소 타입 *</Text>
              <Select
                value={placeAddressFields.addressType}
                onChange={(value) => setPlaceAddressFields(prev => ({ ...prev, addressType: value }))}
                style={{ width: '100%', marginTop: '4px' }}
              >
                <Select.Option value="JIBUN">지번</Select.Option>
                <Select.Option value="ROADNAME">도로명</Select.Option>
                <Select.Option value="OVERSEA">해외</Select.Option>
              </Select>
            </div>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>국가 코드 *</Text>
              <Input
                value={placeAddressFields.countryCode}
                onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, countryCode: e.target.value }))}
                placeholder="KR"
                style={{ marginTop: '4px' }}
              />
            </div>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>전화번호 *</Text>
              <Input
                value={placeAddressFields.companyContactNumber}
                onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, companyContactNumber: e.target.value }))}
                placeholder="02-1234-5678"
                style={{ marginTop: '4px' }}
              />
            </div>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>보조 전화번호</Text>
              <Input
                value={placeAddressFields.phoneNumber2}
                onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, phoneNumber2: e.target.value }))}
                placeholder="선택사항"
                style={{ marginTop: '4px' }}
              />
            </div>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>우편번호 *</Text>
              <Input
                value={placeAddressFields.returnZipCode}
                onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnZipCode: e.target.value }))}
                placeholder="12345"
                style={{ marginTop: '4px' }}
              />
            </div>
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>주소 *</Text>
              <Input
                value={placeAddressFields.returnAddress}
                onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddress: e.target.value }))}
                placeholder="서울시 강남구"
                style={{ marginTop: '4px' }}
              />
            </div>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: '12px' }}>상세주소 *</Text>
            <Input
              value={placeAddressFields.returnAddressDetail}
              onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddressDetail: e.target.value }))}
              placeholder="테헤란로 123"
              style={{ marginTop: '4px' }}
            />
          </div>
        </div>
      </Form>
    </Modal>
  );
};

export default OutboundShippingPlaceModal;

