/**
 * 결제 관리 페이지
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button, Input, message, Modal, Form, Select, DatePicker, InputNumber, Tag, Space, Typography } from 'antd';
import {
  EditOutlined,
  SearchOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { paymentApi, type Payment, type PaymentUpdate } from '../api/payment';
import { apiClient } from '../../../shared/api/client';
import { PageLayout, PageHeader, TableActionBar, TableWrapper } from '../../../shared/components/layout';
import DataTable, { type Column } from '../../../shared/components/base/DataTable';
import ConnectionStatus from '../../../shared/components/base/ConnectionStatus';
import './PaymentList.css';

const { TextArea } = Input;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 20;

const PaymentList = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([null, null]);
  const [modalVisible, setModalVisible] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Payment | null>(null);
  const [form] = Form.useForm();
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [sortBy, setSortBy] = useState('CreatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // SSE 실시간 연결
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        const apiBaseUrl = apiClient.defaults.baseURL || 'http://localhost:8000';
        
        const allowedSortFields = ['Id', 'UserId', 'PlanId', 'PaymentMethod', 'PaymentStatus', 'Amount', 'PaymentDate', 'CreatedAt'];
        const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'CreatedAt';
        
        const params = new URLSearchParams({
          page: page.toString(),
          page_size: PAGE_SIZE.toString(),
          sort_by: validSortBy,
          sort_order: sortOrder || 'desc',
        });
        
        if (statusFilter !== 'all') {
          params.append('payment_status', statusFilter);
        }
        
        if (dateRange[0] && dateRange[1]) {
          params.append('start_date', dateRange[0].startOf('day').toISOString());
          params.append('end_date', dateRange[1].endOf('day').toISOString());
        }
        
        const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');
        // EventSource는 헤더를 설정할 수 없으므로 쿼리 파라미터로 토큰 전달
        if (token) {
          params.append('token', token);
        }
        const sseUrl = `${apiBaseUrl}/api/payments/sse?${params.toString()}`;
        
        eventSource = new EventSource(sseUrl);

        eventSource.onopen = () => {
          console.log('SSE 연결 성공 (결제 내역)');
          setSseConnected(true);
          if (reconnectTimeout) {
            clearTimeout(reconnectTimeout);
            reconnectTimeout = null;
          }
        };

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'heartbeat') {
              return;
            }
            
            if (data.success && data.data) {
              let items = data.data.items;
              
              // 클라이언트 사이드 검색 필터링
              if (searchText) {
                const lowerSearch = searchText.toLowerCase();
                items = items.filter((payment: Payment) =>
                  payment.user_name?.toLowerCase().includes(lowerSearch) ||
                  payment.user_email?.toLowerCase().includes(lowerSearch) ||
                  payment.plan_name?.toLowerCase().includes(lowerSearch) ||
                  payment.transaction_id?.toLowerCase().includes(lowerSearch) ||
                  payment.receipt_number?.toLowerCase().includes(lowerSearch)
                );
              }
              
              setPayments(items);
              setTotalCount(data.data.total_count);
              setLoading(false);
            } else if (data.error) {
              console.error('SSE 데이터 오류:', data.error);
              message.error(data.error);
            }
          } catch (err: any) {
            console.error('SSE 메시지 파싱 오류:', err);
          }
        };

        eventSource.onerror = (error) => {
          console.error('SSE 연결 오류:', error);
          setSseConnected(false);
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          reconnectTimeout = setTimeout(() => {
            connectSSE();
          }, 3000);
        };
      } catch (err: any) {
        console.error('SSE 연결 실패:', err);
        setSseConnected(false);
      }
    };

    const initTimer = setTimeout(() => {
      connectSSE();
    }, 500);

    return () => {
      clearTimeout(initTimer);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (eventSource) {
        console.log('SSE 연결 종료 (결제 내역)');
        eventSource.close();
        setSseConnected(false);
      }
    };
  }, [page, statusFilter, dateRange, sortBy, sortOrder, searchText]);

  const handleEdit = useCallback((payment: Payment) => {
    setEditingPayment(payment);
    form.setFieldsValue({
      payment_status: payment.payment_status,
      payment_date: payment.payment_date ? dayjs(payment.payment_date) : null,
      transaction_id: payment.transaction_id,
      receipt_number: payment.receipt_number,
      payment_details: payment.payment_details,
      failure_reason: payment.failure_reason,
      refund_amount: payment.refund_amount,
      refund_date: payment.refund_date ? dayjs(payment.refund_date) : null,
      refund_reason: payment.refund_reason,
      notes: payment.notes,
    });
    setModalVisible(true);
  }, [form]);

  const handleView = useCallback((payment: Payment) => {
    setViewingPayment(payment);
    setDetailModalVisible(true);
  }, []);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      if (editingPayment) {
        const updateData: PaymentUpdate = {
          payment_status: values.payment_status,
          payment_date: values.payment_date ? values.payment_date.toISOString() : undefined,
          transaction_id: values.transaction_id,
          receipt_number: values.receipt_number,
          payment_details: values.payment_details,
          failure_reason: values.failure_reason,
          refund_amount: values.refund_amount,
          refund_date: values.refund_date ? values.refund_date.toISOString() : undefined,
          refund_reason: values.refund_reason,
          notes: values.notes,
        };
        await paymentApi.updatePayment(editingPayment.id, updateData);
        message.success('결제 내역이 수정되었습니다.');
        setModalVisible(false);
        form.resetFields();
      }
    } catch (error: any) {
      console.error('결제 내역 저장 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || (editingPayment ? '결제 내역 수정에 실패했습니다.' : '결제 내역 생성에 실패했습니다.');
      message.error(errorMessage);
    }
  };

  const getStatusTag = (status: string) => {
    const statusConfig: Record<string, { color: string; text: string }> = {
      pending: { color: 'orange', text: '대기중' },
      completed: { color: 'green', text: '완료' },
      failed: { color: 'red', text: '실패' },
      refunded: { color: 'blue', text: '환불' },
      cancelled: { color: 'default', text: '취소' },
    };
    const config = statusConfig[status] || { color: 'default', text: status };
    return <Tag color={config.color}>{config.text}</Tag>;
  };

  const formatCurrency = (amount: number, currency: string = 'KRW') => {
    return new Intl.NumberFormat('ko-KR', {
      style: 'currency',
      currency: currency,
    }).format(amount);
  };

  const columns: Column<Payment>[] = [
    {
      key: 'id',
      title: 'ID',
      dataIndex: 'id',
      width: 80,
      align: 'center',
      render: (value, payment) => payment.id,
    },
    {
      key: 'user_name',
      title: '사용자',
      dataIndex: 'user_name',
      width: 200,
      align: 'center',
      render: (value, payment) => {
        if (!payment.user_name && !payment.user_email) return '-';
        return `${payment.user_name || '-'} (${payment.user_email || '-'})`;
      },
    },
    {
      key: 'plan_name',
      title: '요금제',
      dataIndex: 'plan_name',
      width: 120,
      align: 'center',
      render: (value, payment) => payment.plan_name || '-',
    },
    {
      key: 'amount',
      title: '금액',
      dataIndex: 'amount',
      width: 120,
      align: 'center',
      render: (value, payment) => formatCurrency(payment.amount, payment.currency),
    },
    {
      key: 'payment_method',
      title: '결제수단',
      dataIndex: 'payment_method',
      width: 100,
      align: 'center',
      render: (value, payment) => {
        const methodMap: Record<string, string> = {
          card: '카드',
          bank_transfer: '계좌이체',
          virtual_account: '가상계좌',
          etc: '기타',
        };
        return methodMap[payment.payment_method] || payment.payment_method;
      },
    },
    {
      key: 'payment_status',
      title: '상태',
      dataIndex: 'payment_status',
      width: 100,
      align: 'center',
      render: (value, payment) => getStatusTag(payment.payment_status),
    },
    {
      key: 'payment_date',
      title: '결제일',
      dataIndex: 'payment_date',
      width: 120,
      align: 'center',
      render: (value, payment) => payment.payment_date ? dayjs(payment.payment_date).format('YYYY-MM-DD HH:mm') : '-',
    },
    {
      key: 'transaction_id',
      title: '거래ID',
      dataIndex: 'transaction_id',
      width: 150,
      align: 'center',
      render: (value, payment) => (
        <Typography.Text
          copyable={payment.transaction_id ? { text: payment.transaction_id } : false}
          style={{ fontSize: '12px', textAlign: 'center' }}
        >
          {payment.transaction_id || '-'}
        </Typography.Text>
      ),
    },
    {
      key: 'actions',
      title: '작업',
      width: 150,
      align: 'center',
      render: (value, payment) => (
        <Space style={{ justifyContent: 'center', display: 'flex' }}>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleView(payment)}
          >
            상세
          </Button>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(payment)}
          >
            수정
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <PageLayout
      header={
        <PageHeader
          title="결제 관리"
          rightContent={
            <ConnectionStatus
              connected={sseConnected}
              connectedText="실시간 모니터링중"
              disconnectedText="연결끊김"
            />
          }
        />
      }
    >
      <TableActionBar>
        <div className="table-action-buttons" style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 120 }}
            >
              <Select.Option value="all">전체 상태</Select.Option>
              <Select.Option value="pending">대기중</Select.Option>
              <Select.Option value="completed">완료</Select.Option>
              <Select.Option value="failed">실패</Select.Option>
              <Select.Option value="refunded">환불</Select.Option>
              <Select.Option value="cancelled">취소</Select.Option>
            </Select>
            <RangePicker
              value={dateRange}
              onChange={(dates) => setDateRange(dates as [Dayjs | null, Dayjs | null])}
              format="YYYY-MM-DD"
              style={{ width: 240 }}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Input
              placeholder="사용자명, 이메일, 요금제명, 거래ID로 검색"
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 300 }}
              allowClear
            />
          </div>
        </div>
      </TableActionBar>
      <TableWrapper>
        <DataTable<Payment>
          columns={columns}
          dataSource={payments || []}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: totalCount,
            onChange: (newPage) => setPage(newPage),
            showSizeChanger: false,
          }}
          sort={{
            field: sortBy,
            order: sortOrder,
            onChange: (field, order) => {
              setSortBy(field);
              setSortOrder(order || 'desc');
            },
          }}
        />
      </TableWrapper>

      {/* 결제 수정 모달 */}
      <Modal
        title="결제 내역 수정"
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
        }}
        width={600}
        okText="저장"
        cancelText="취소"
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="payment_status"
            label="결제 상태"
            rules={[{ required: true, message: '결제 상태를 선택해주세요.' }]}
          >
            <Select>
              <Select.Option value="pending">대기중</Select.Option>
              <Select.Option value="completed">완료</Select.Option>
              <Select.Option value="failed">실패</Select.Option>
              <Select.Option value="refunded">환불</Select.Option>
              <Select.Option value="cancelled">취소</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="payment_date"
            label="결제일시"
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="transaction_id"
            label="거래 ID"
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="receipt_number"
            label="영수증 번호"
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="payment_details"
            label="결제 상세 정보 (JSON)"
          >
            <TextArea rows={3} placeholder='{"key": "value"}' />
          </Form.Item>
          <Form.Item
            name="failure_reason"
            label="실패 사유"
          >
            <TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="refund_amount"
            label="환불 금액"
          >
            <InputNumber style={{ width: '100%' }} min={0} step={1000} />
          </Form.Item>
          <Form.Item
            name="refund_date"
            label="환불일시"
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="refund_reason"
            label="환불 사유"
          >
            <TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="notes"
            label="비고"
          >
            <TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 결제 상세 모달 */}
      <Modal
        title="결제 내역 상세"
        open={detailModalVisible}
        onCancel={() => {
          setDetailModalVisible(false);
          setViewingPayment(null);
        }}
        footer={[
          <Button key="close" onClick={() => {
            setDetailModalVisible(false);
            setViewingPayment(null);
          }}>
            닫기
          </Button>,
        ]}
        width={700}
      >
        {viewingPayment && (
          <div className="payment-detail">
            <div className="detail-section">
              <h4>기본 정보</h4>
              <div className="detail-row">
                <span className="detail-label">결제 ID:</span>
                <span className="detail-value">{viewingPayment.id}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">사용자:</span>
                <span className="detail-value">{viewingPayment.user_name} ({viewingPayment.user_email})</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">요금제:</span>
                <span className="detail-value">{viewingPayment.plan_name} ({viewingPayment.plan_code})</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">금액:</span>
                <span className="detail-value">{formatCurrency(viewingPayment.amount, viewingPayment.currency)}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">결제 상태:</span>
                <span className="detail-value">{getStatusTag(viewingPayment.payment_status)}</span>
              </div>
            </div>
            <div className="detail-section">
              <h4>결제 정보</h4>
              <div className="detail-row">
                <span className="detail-label">결제수단:</span>
                <span className="detail-value">{viewingPayment.payment_method}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">결제일시:</span>
                <span className="detail-value">{viewingPayment.payment_date ? dayjs(viewingPayment.payment_date).format('YYYY-MM-DD HH:mm:ss') : '-'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">결제 예정일:</span>
                <span className="detail-value">{viewingPayment.due_date ? dayjs(viewingPayment.due_date).format('YYYY-MM-DD HH:mm:ss') : '-'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">거래 ID:</span>
                <span className="detail-value">{viewingPayment.transaction_id || '-'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">영수증 번호:</span>
                <span className="detail-value">{viewingPayment.receipt_number || '-'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">결제 게이트웨이:</span>
                <span className="detail-value">{viewingPayment.payment_gateway || '-'}</span>
              </div>
              {viewingPayment.failure_reason && (
                <div className="detail-row">
                  <span className="detail-label">실패 사유:</span>
                  <span className="detail-value" style={{ color: 'red' }}>{viewingPayment.failure_reason}</span>
                </div>
              )}
            </div>
            {viewingPayment.refund_amount && (
              <div className="detail-section">
                <h4>환불 정보</h4>
                <div className="detail-row">
                  <span className="detail-label">환불 금액:</span>
                  <span className="detail-value">{formatCurrency(viewingPayment.refund_amount, viewingPayment.currency)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">환불일시:</span>
                  <span className="detail-value">{viewingPayment.refund_date ? dayjs(viewingPayment.refund_date).format('YYYY-MM-DD HH:mm:ss') : '-'}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">환불 사유:</span>
                  <span className="detail-value">{viewingPayment.refund_reason || '-'}</span>
                </div>
              </div>
            )}
            {viewingPayment.payment_details && (
              <div className="detail-section">
                <h4>결제 상세 정보</h4>
                <pre style={{ background: '#f5f5f5', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
                  {viewingPayment.payment_details}
                </pre>
              </div>
            )}
            {viewingPayment.notes && (
              <div className="detail-section">
                <h4>비고</h4>
                <p>{viewingPayment.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

    </PageLayout>
  );
};

export default PaymentList;

