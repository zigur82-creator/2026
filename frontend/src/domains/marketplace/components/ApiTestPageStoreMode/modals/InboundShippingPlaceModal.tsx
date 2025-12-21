/**
 * 반품지 추가/수정 모달
 */
import React, { useState, useEffect } from 'react';
import { Modal, Form, Input, Select, Tabs, Button, message } from 'antd';
import { Typography } from 'antd';
import type { PlaceAddressFields } from '../types';
import { DEFAULT_PLACE_ADDRESS_FIELDS } from '../constants';
import { buildPlaceAddressesJson } from '../utils';
import { apiClient } from '../../../../../shared/api/client';
import { transformCoupangRequestBody, createCoupangRequestHeaders } from '../../../../../shared/utils/coupang';
import { getDeliveryCompanyName } from '../../../../../shared/utils/deliveryCompany';
import { getInboundApis } from '../constants';
import { getBaseUrl } from '../utils';
import type { MarketplaceSetting } from '../../../api/marketplaceSetting';
import type { StoreDetail, UserInfo } from '../types';

const { Text } = Typography;

interface InboundShippingPlaceModalProps {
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

const InboundShippingPlaceModal: React.FC<InboundShippingPlaceModalProps> = ({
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
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('address');

  useEffect(() => {
    if (visible && mode === 'edit' && initialData) {
      form.setFieldsValue({
        returnCenterCode: initialData.returnCenterCode,
        shippingPlaceName: initialData.shippingPlaceName,
        usable: initialData.usable !== false,
        global: initialData.global === true,
        deliverCode: initialData.deliverCode,
        contractNumber: initialData.contractNumber,
        contractCustomerNumber: initialData.contractCustomerNumber,
        vendorCreditFee05kg: initialData.vendorCreditFee05kg?.units || initialData.vendorCreditFee05kg,
        vendorCreditFee10kg: initialData.vendorCreditFee10kg?.units || initialData.vendorCreditFee10kg,
        vendorCreditFee20kg: initialData.vendorCreditFee20kg?.units || initialData.vendorCreditFee20kg,
        vendorCashFee05kg: initialData.vendorCashFee05kg?.units || initialData.vendorCashFee05kg,
        vendorCashFee10kg: initialData.vendorCashFee10kg?.units || initialData.vendorCashFee10kg,
        vendorCashFee20kg: initialData.vendorCashFee20kg?.units || initialData.vendorCashFee20kg,
        consumerCashFee05kg: initialData.consumerCashFee05kg?.units || initialData.consumerCashFee05kg,
        consumerCashFee10kg: initialData.consumerCashFee10kg?.units || initialData.consumerCashFee10kg,
        consumerCashFee20kg: initialData.consumerCashFee20kg?.units || initialData.consumerCashFee20kg,
        returnFee05kg: initialData.returnFee05kg?.units || initialData.returnFee05kg,
        returnFee10kg: initialData.returnFee10kg?.units || initialData.returnFee10kg,
        returnFee20kg: initialData.returnFee20kg?.units || initialData.returnFee20kg,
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
      setActiveTab('address');
    }
  }, [visible, mode, initialData, form, setPlaceAddressFields]);

  const handleSave = async () => {
    try {
      if (!selectedStore || !selectedStoreDetail) {
        message.error('스토어 정보가 없습니다.');
        return;
      }

      const values = await form.validateFields();
      setLoading(true);
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);

      // 숫자 값을 변환하는 헬퍼 함수
      const parseNumber = (value: any): number | undefined => {
        if (value === undefined || value === null || value === '') return undefined;
        const num = typeof value === 'string' ? parseFloat(value) : Number(value);
        return isNaN(num) ? undefined : num;
      };

      if (mode === 'create') {
        // 반품지 생성
        const createApi = getInboundApis().create;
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

        // goodsflowInfoOpenApiDto 객체 구성 (반품지 생성 시 필수)
        const goodsflowInfo: any = {};

        // 택배사 코드 (필수)
        if (!values.deliverCode) {
          message.error('택배사 코드를 선택해주세요.');
          setLoading(false);
          return;
        }
        goodsflowInfo.deliverCode = values.deliverCode;
        goodsflowInfo.deliverName = getDeliveryCompanyName(values.deliverCode);

        // 택배사 계약코드 (필수)
        if (!values.contractNumber) {
          message.error('택배사 계약코드를 입력해주세요.');
          setLoading(false);
          return;
        }
        goodsflowInfo.contractNumber = values.contractNumber;

        // 업체코드 (우체국 택배 이용 시만)
        if (values.deliverCode === 'EPOST' && values.contractCustomerNumber) {
          goodsflowInfo.contractCustomerNumber = values.contractCustomerNumber;
        }

        // 각 요금 필드를 숫자로 변환하여 추가 (0보다 큰 값만, 모두 필수)
        const feeFields = [
          'vendorCreditFee05kg', 'vendorCreditFee10kg', 'vendorCreditFee20kg',
          'vendorCashFee05kg', 'vendorCashFee10kg', 'vendorCashFee20kg',
          'consumerCashFee05kg', 'consumerCashFee10kg', 'consumerCashFee20kg',
          'returnFee05kg', 'returnFee10kg', 'returnFee20kg'
        ];

        // CouMoney 객체 형식으로 변환
        for (const field of feeFields) {
          const fee = parseNumber(values[field]);
          if (fee === undefined || fee <= 0) {
            message.error(`${field}에 0보다 큰 값을 입력해주세요.`);
            setLoading(false);
            return;
          }
          goodsflowInfo[field] = {
            currencyCode: 'KRW',
            units: Math.floor(fee),
            nanos: 0
          };
        }

        // placeAddresses 유효성 검사
        if (!placeAddressFields.companyContactNumber || placeAddressFields.companyContactNumber.trim() === '') {
          setActiveTab('address');
          message.error('전화번호를 입력해주세요.');
          setLoading(false);
          return;
        }
        if (!placeAddressFields.returnZipCode || placeAddressFields.returnZipCode.trim() === '') {
          setActiveTab('address');
          message.error('우편번호를 입력해주세요.');
          setLoading(false);
          return;
        }
        if (!placeAddressFields.returnAddress || placeAddressFields.returnAddress.trim() === '') {
          setActiveTab('address');
          message.error('주소를 입력해주세요.');
          setLoading(false);
          return;
        }
        if (!placeAddressFields.returnAddressDetail || placeAddressFields.returnAddressDetail.trim() === '') {
          setActiveTab('address');
          message.error('상세주소를 입력해주세요.');
          setLoading(false);
          return;
        }

        const placeAddresses = buildPlaceAddressesJson(placeAddressFields);
        if (!placeAddresses || placeAddresses.length === 0) {
          setActiveTab('address');
          message.error('주소 정보를 입력해주세요.');
          setLoading(false);
          return;
        }
        const firstAddress = placeAddresses[0];
        if (!firstAddress.companyContactNumber) {
          setActiveTab('address');
          message.error('전화번호(companyContactNumber)가 설정되지 않았습니다.');
          setLoading(false);
          return;
        }

        const requestBody: any = {
          vendorId: selectedStoreDetail?.company_code || '',
          userId: userInfo?.username || userInfo?.email || '',
          shippingPlaceName: values.shippingPlaceName,
          goodsflowInfoOpenApiDto: goodsflowInfo,
          placeAddresses: placeAddresses,
        };

        const transformedBody = transformCoupangRequestBody(requestBody);

        await apiClient.post(proxyUrl, transformedBody, {
          headers: requestHeaders,
          timeout: 90000
        });

        message.success('반품지가 생성되었습니다.');
        onSuccess();
        onCancel();
        form.resetFields();
      } else {
        // 반품지 수정
        const updateApi = getInboundApis().update;
        const apiPath = updateApi.path
          .replace('{vendorId}', selectedStoreDetail?.company_code || '')
          .replace('{returnCenterCode}', String(values.returnCenterCode));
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

        const goodsflowInfo: any = {};

        // 택배사 코드 추가
        if (values.deliverCode) {
          goodsflowInfo.deliverCode = values.deliverCode;
        }

        // 각 요금 필드를 숫자로 변환하여 추가 (0보다 큰 값만)
        const fee05kg = parseNumber(values.vendorCreditFee05kg);
        if (fee05kg !== undefined && fee05kg > 0) {
          goodsflowInfo.vendorCreditFee05kg = fee05kg;
        }
        const fee10kg = parseNumber(values.vendorCreditFee10kg);
        if (fee10kg !== undefined && fee10kg > 0) {
          goodsflowInfo.vendorCreditFee10kg = fee10kg;
        }
        const fee20kg = parseNumber(values.vendorCreditFee20kg);
        if (fee20kg !== undefined && fee20kg > 0) {
          goodsflowInfo.vendorCreditFee20kg = fee20kg;
        }

        const cashFee05kg = parseNumber(values.vendorCashFee05kg);
        if (cashFee05kg !== undefined && cashFee05kg > 0) {
          goodsflowInfo.vendorCashFee05kg = cashFee05kg;
        }
        const cashFee10kg = parseNumber(values.vendorCashFee10kg);
        if (cashFee10kg !== undefined && cashFee10kg > 0) {
          goodsflowInfo.vendorCashFee10kg = cashFee10kg;
        }
        const cashFee20kg = parseNumber(values.vendorCashFee20kg);
        if (cashFee20kg !== undefined && cashFee20kg > 0) {
          goodsflowInfo.vendorCashFee20kg = cashFee20kg;
        }

        const consumerFee05kg = parseNumber(values.consumerCashFee05kg);
        if (consumerFee05kg !== undefined && consumerFee05kg > 0) {
          goodsflowInfo.consumerCashFee05kg = consumerFee05kg;
        }
        const consumerFee10kg = parseNumber(values.consumerCashFee10kg);
        if (consumerFee10kg !== undefined && consumerFee10kg > 0) {
          goodsflowInfo.consumerCashFee10kg = consumerFee10kg;
        }
        const consumerFee20kg = parseNumber(values.consumerCashFee20kg);
        if (consumerFee20kg !== undefined && consumerFee20kg > 0) {
          goodsflowInfo.consumerCashFee20kg = consumerFee20kg;
        }

        const returnFee05kg = parseNumber(values.returnFee05kg);
        if (returnFee05kg !== undefined && returnFee05kg > 0) {
          goodsflowInfo.returnFee05kg = returnFee05kg;
        }
        const returnFee10kg = parseNumber(values.returnFee10kg);
        if (returnFee10kg !== undefined && returnFee10kg > 0) {
          goodsflowInfo.returnFee10kg = returnFee10kg;
        }
        const returnFee20kg = parseNumber(values.returnFee20kg);
        if (returnFee20kg !== undefined && returnFee20kg > 0) {
          goodsflowInfo.returnFee20kg = returnFee20kg;
        }

        const requestBody: any = {
          vendorId: selectedStoreDetail?.company_code || '',
          userId: userInfo?.username || userInfo?.email || '',
          returnCenterCode: values.returnCenterCode,
          shippingPlaceName: values.shippingPlaceName || null,
          usable: values.usable !== false,
          placeAddresses: buildPlaceAddressesJson(placeAddressFields),
        };

        // goodsflowInfoOpenApiDto 추가 조건
        const hasDeliverCode = !!goodsflowInfo.deliverCode;
        const feeKeys = Object.keys(goodsflowInfo).filter(key => key !== 'deliverCode');

        const allFeesValid = feeKeys.length > 0 && feeKeys.every(key => {
          const value = goodsflowInfo[key];
          if (value === undefined || value === null || value === '') return false;
          const numValue = typeof value === 'string' ? parseFloat(value) : Number(value);
          return !isNaN(numValue) && numValue > 0;
        });

        if (hasDeliverCode && allFeesValid && feeKeys.length > 0) {
          requestBody.goodsflowInfoOpenApiDto = goodsflowInfo;
        }

        const transformedBody = transformCoupangRequestBody(requestBody);

        await apiClient.put(proxyUrl, transformedBody, {
          headers: requestHeaders,
          timeout: 90000
        });

        message.success('반품지가 수정되었습니다.');
        onSuccess();
        onCancel();
        form.resetFields();
      }
    } catch (error: any) {
      console.error('반품지 저장 실패:', error);
      if (error.errorFields && error.errorFields.length > 0) {
        const firstError = error.errorFields[0];
        message.error(firstError.errors?.[0] || '입력 정보를 확인해주세요.');
      } else {
        message.error(error.response?.data?.message || '반품지 저장에 실패했습니다.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={mode === 'create' ? '반품지 추가' : '반품지 수정'}
      open={visible}
      onCancel={onCancel}
      onOk={handleSave}
      okText="저장"
      cancelText="취소"
      centered
      width={800}
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical">
        {/* 상단 액션바: 반품지 기본 정보 */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: mode === 'edit' ? '1fr 1fr 1fr 1fr' : '1fr 1fr 1fr',
          gap: '16px',
          marginBottom: '16px',
          padding: '12px',
          backgroundColor: '#fafafa',
          borderRadius: '4px'
        }}>
          {mode === 'edit' && (
            <Form.Item
              name="returnCenterCode"
              label="반품지 코드"
              rules={[{ required: true, message: '반품지 코드를 입력해주세요.' }]}
              style={{ marginBottom: 0 }}
            >
              <Input disabled />
            </Form.Item>
          )}
          <Form.Item
            name="shippingPlaceName"
            label={
              <span>
                반품지 이름 <span style={{ color: '#ff4d4f' }}>*</span>
              </span>
            }
            rules={[{ required: true, message: '반품지 이름을 입력해주세요.' }]}
            style={{ marginBottom: 0 }}
          >
            <Input placeholder="반품지 이름을 입력하세요" maxLength={50} />
          </Form.Item>
          <Form.Item
            name="usable"
            label="사용 가능 여부"
            initialValue={true}
            style={{ marginBottom: 0 }}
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
            style={{ marginBottom: 0 }}
          >
            <Select>
              <Select.Option value={false}>국내</Select.Option>
              <Select.Option value={true}>해외</Select.Option>
            </Select>
          </Form.Item>
        </div>

        {/* 탭 레이아웃 */}
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'address',
              label: '반품지 주소',
              children: (
                <div style={{ padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        주소 타입 <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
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
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        국가 코드 <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
                      <Input
                        value={placeAddressFields.countryCode}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, countryCode: e.target.value }))}
                        placeholder="KR"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        전화번호 <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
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
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        우편번호 <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
                      <Input
                        value={placeAddressFields.returnZipCode}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnZipCode: e.target.value }))}
                        placeholder="12345"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        주소 <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
                      <Input
                        value={placeAddressFields.returnAddress}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddress: e.target.value }))}
                        placeholder="서울시 강남구"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                  </div>
                  <div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      상세주소 <span style={{ color: '#ff4d4f' }}>*</span>
                    </Text>
                    <Input
                      value={placeAddressFields.returnAddressDetail}
                      onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddressDetail: e.target.value }))}
                      placeholder="테헤란로 123"
                      style={{ marginTop: '4px' }}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'goodsflow',
              label: '굿스플로 택배 연동 정보',
              children: (
                <div style={{ padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                  <Form.Item
                    name="deliverCode"
                    label={
                      <span>
                        택배사 코드 <span style={{ color: '#ff4d4f' }}>*</span>
                      </span>
                    }
                    rules={mode === 'create' ? [{ required: true, message: '택배사 코드를 선택해주세요.' }] : []}
                  >
                    <Select
                      placeholder="택배사 선택"
                      onChange={(value) => {
                        // 택배사 코드 선택 시 모든 요금 필드를 1000원으로 기본값 설정
                        if (value && mode === 'create') {
                          const defaultFee = 1000;
                          form.setFieldsValue({
                            vendorCreditFee05kg: defaultFee,
                            vendorCreditFee10kg: defaultFee,
                            vendorCreditFee20kg: defaultFee,
                            vendorCashFee05kg: defaultFee,
                            vendorCashFee10kg: defaultFee,
                            vendorCashFee20kg: defaultFee,
                            consumerCashFee05kg: defaultFee,
                            consumerCashFee10kg: defaultFee,
                            consumerCashFee20kg: defaultFee,
                            returnFee05kg: defaultFee,
                            returnFee10kg: defaultFee,
                            returnFee20kg: defaultFee,
                          });
                        }
                      }}
                    >
                      <Select.Option value="HYUNDAI">롯데택배</Select.Option>
                      <Select.Option value="KGB">로젠택배</Select.Option>
                      <Select.Option value="EPOST">우체국</Select.Option>
                      <Select.Option value="HANJIN">한진택배</Select.Option>
                      <Select.Option value="CJGLS">CJ대한통운</Select.Option>
                      <Select.Option value="ILYANG">일양택배</Select.Option>
                    </Select>
                  </Form.Item>

                  <Form.Item
                    name="contractNumber"
                    label={
                      <span>
                        택배사 계약코드 <span style={{ color: '#ff4d4f' }}>*</span>
                      </span>
                    }
                    rules={mode === 'create' ? [{ required: true, message: '택배사 계약코드를 입력해주세요.' }] : []}
                  >
                    <Input placeholder="택배사 계약코드" />
                  </Form.Item>
                  <div style={{ marginBottom: '25px', paddingTop: '16px', borderTop: '1px solid #e8e8e8', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    {[
                      { fee: 1000, color: '#e6f7ff' },
                      { fee: 2500, color: '#f6ffed' },
                      { fee: 5000, color: '#fffbe6' },
                      { fee: 7500, color: '#fff7e6' },
                    ].map(({ fee, color }) => (
                      <Button
                        key={fee}
                        type="default"
                        size="small"
                        style={{ backgroundColor: color, borderColor: color }}
                        onClick={() => {
                          form.setFieldsValue({
                            vendorCreditFee05kg: fee,
                            vendorCreditFee10kg: fee,
                            vendorCreditFee20kg: fee,
                            vendorCashFee05kg: fee,
                            vendorCashFee10kg: fee,
                            vendorCashFee20kg: fee,
                            consumerCashFee05kg: fee,
                            consumerCashFee10kg: fee,
                            consumerCashFee20kg: fee,
                            returnFee05kg: fee,
                            returnFee10kg: fee,
                            returnFee20kg: fee,
                          });
                          message.success(`모든 요금이 ${fee.toLocaleString()}원으로 설정되었습니다.`);
                        }}
                      >
                        {fee.toLocaleString()}원
                      </Button>
                    ))}
                  </div>
                  <Form.Item
                    noStyle
                    shouldUpdate={(prevValues, currentValues) => prevValues.deliverCode !== currentValues.deliverCode}
                  >
                    {({ getFieldValue }) => {
                      const deliverCode = getFieldValue('deliverCode');
                      if (deliverCode === 'EPOST') {
                        return (
                          <Form.Item
                            name="contractCustomerNumber"
                            label="업체코드 (우체국 택배 이용 시)"
                          >
                            <Input placeholder="업체코드" />
                          </Form.Item>
                        );
                      }
                      return null;
                    }}
                  </Form.Item>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 신용요금 5kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCreditFee05kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 신용요금 5kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 신용요금 10kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCreditFee10kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 신용요금 10kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 신용요금 20kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCreditFee20kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 신용요금 20kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 현금요금 5kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCashFee05kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 현금요금 5kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 현금요금 10kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCashFee10kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 현금요금 10kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        판매자 현금요금 20kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="vendorCashFee20kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '판매자 현금요금 20kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        착불 5kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="consumerCashFee05kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '착불 5kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        착불 10kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="consumerCashFee10kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '착불 10kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        착불 20kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="consumerCashFee20kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '착불 20kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        반품비 5kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="returnFee05kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '반품비 5kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        반품비 10kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="returnFee10kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '반품비 10kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        반품비 20kg{mode === 'create' && <span style={{ color: '#ff4d4f' }}> *</span>}
                      </Text>
                      <Form.Item
                        name="returnFee20kg"
                        style={{ marginBottom: 0, marginTop: '4px' }}
                        rules={mode === 'create' ? [{ required: true, message: '반품비 20kg를 입력해주세요.' }, { type: 'number', min: 0.01, message: '0보다 큰 값을 입력해주세요.' }] : []}
                        normalize={(value) => value ? Number(value) : undefined}
                      >
                        <Input type="number" placeholder="0" min={0} />
                      </Form.Item>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Form>
    </Modal>
  );
};

export default InboundShippingPlaceModal;

