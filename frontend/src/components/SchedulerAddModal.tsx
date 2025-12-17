/**
 * 스케줄러 작업 추가 모달
 */
import { useState, useEffect } from 'react';
import { schedulerApi } from '../api/scheduler';
import { productApi } from '../api/product';
import './SchedulerAddModal.css';

interface SchedulerAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  schedulerId?: number; // 편집 모드일 때 스케줄러 ID
}

export default function SchedulerAddModal({ isOpen, onClose, onSuccess, schedulerId }: SchedulerAddModalProps) {
  const [type, setType] = useState<string>('');
  const [site, setSite] = useState<string>('');
  const [productCategory, setProductCategory] = useState<string>('');
  const [jobContentType, setJobContentType] = useState<'best' | 'keyword'>('best');
  const [keyword, setKeyword] = useState<string>('');
  const [jobCycleUnit, setJobCycleUnit] = useState<string>('분');
  const [jobCycleValue, setJobCycleValue] = useState<string>('');
  const [jobQuantity, setJobQuantity] = useState<string>('');
  const [categories, setCategories] = useState<string[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loading, setLoading] = useState(false);

  // 구분 옵션
  const typeOptions = [
    { value: 'crawling', label: '크롤링' },
    { value: 'sync', label: '동기화' },
  ];

  // 사이트 옵션
  const siteOptions = [
    { value: 'domaekkuk', label: '도매꾹' },
  ];

  // 작업주기 단위 옵션
  const cycleUnitOptions = [
    { value: '초', label: '초' },
    { value: '분', label: '분' },
    { value: '시', label: '시' },
    { value: '일', label: '일' },
  ];

  // 카테고리 목록 로드 및 편집 모드일 때 데이터 로드
  useEffect(() => {
    if (isOpen) {
      loadCategories();
      if (schedulerId) {
        loadSchedulerData();
      }
    }
  }, [isOpen, schedulerId]);

  const loadCategories = async () => {
    try {
      setLoadingCategories(true);
      const response = await productApi.getCategories();
      if (response.success && response.data) {
        setCategories(response.data);
      }
    } catch (error) {
      console.error('카테고리 목록 로드 실패:', error);
      setCategories([]);
    } finally {
      setLoadingCategories(false);
    }
  };

  const loadSchedulerData = async () => {
    if (!schedulerId) return;
    
    try {
      setLoading(true);
      const response = await schedulerApi.getScheduler(schedulerId);
      if (response.success && response.data) {
        const scheduler = response.data;
        
        setType(scheduler.type || '');
        setSite(scheduler.site || '');
        setProductCategory(scheduler.category || '');
        
        // 작업내용 파싱
        if (scheduler.job_content) {
          if (scheduler.job_content === '베스트100' || scheduler.job_content === '동기화') {
            setJobContentType('best');
            setKeyword('');
          } else if (scheduler.job_content.startsWith('키워드검색: ')) {
            setJobContentType('keyword');
            setKeyword(scheduler.job_content.replace('키워드검색: ', ''));
          } else {
            setJobContentType('best');
            setKeyword('');
          }
        }
        
        // 작업주기 파싱 (예: "30분" -> value: "30", unit: "분")
        if (scheduler.job_cycle) {
          const cycleMatch = scheduler.job_cycle.match(/^(\d+)(초|분|시|일)$/);
          if (cycleMatch) {
            setJobCycleValue(cycleMatch[1]);
            setJobCycleUnit(cycleMatch[2]);
          }
        }
        
        setJobQuantity(scheduler.job_quantity?.toString() || '');
      }
    } catch (error) {
      console.error('스케줄러 데이터 로드 실패:', error);
      alert('스케줄러 데이터를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 작업구분이 동기화로 변경될 때 관련 필드 초기화
  useEffect(() => {
    if (type === 'sync') {
      setProductCategory('');
      setJobContentType('best');
      setKeyword('');
    }
  }, [type]);

  // 모달 닫을 때 초기화 (편집 모드가 아닐 때만)
  useEffect(() => {
    if (!isOpen && !schedulerId) {
      setType('');
      setSite('');
      setProductCategory('');
      setJobContentType('best');
      setKeyword('');
      setJobCycleUnit('분');
      setJobCycleValue('');
      setJobQuantity('');
    }
  }, [isOpen, schedulerId]);

  const handleSubmit = async () => {
    // 유효성 검사
    if (!type) {
      alert('작업구분을 선택해주세요.');
      return;
    }

    if (!site) {
      alert('사이트를 선택해주세요.');
      return;
    }

    // 동기화가 아닐 때만 상품카테고리 검사
    if (type !== 'sync' && !productCategory) {
      alert('상품카테고리를 선택해주세요.');
      return;
    }

    // 동기화가 아닐 때만 작업내용 검사
    if (type !== 'sync' && jobContentType === 'keyword' && !keyword.trim()) {
      alert('키워드를 입력해주세요.');
      return;
    }

    // 크롤링 또는 동기화일 때 작업수량 검사
    if ((type === 'crawling' || type === 'sync') && (!jobQuantity || isNaN(Number(jobQuantity)) || Number(jobQuantity) <= 0)) {
      alert('작업수량을 올바르게 입력해주세요.');
      return;
    }

    if (!jobCycleValue || isNaN(Number(jobCycleValue)) || Number(jobCycleValue) <= 0) {
      alert('작업주기를 올바르게 입력해주세요.');
      return;
    }

    try {
      const jobCycle = `${jobCycleValue}${jobCycleUnit}`;

      const schedulerData: any = {
        type,
        site,
        job_cycle: jobCycle,
        status: 'Active',
      };

      // 동기화가 아닐 때만 카테고리와 작업내용 추가
      if (type !== 'sync') {
        schedulerData.category = productCategory;
        const jobContent = jobContentType === 'best' 
          ? '베스트100' 
          : `키워드검색: ${keyword}`;
        schedulerData.job_content = jobContent;
      }

      // 크롤링 또는 동기화일 때 작업수량 추가
      if ((type === 'crawling' || type === 'sync') && jobQuantity) {
        schedulerData.job_quantity = Number(jobQuantity);
      }

      if (schedulerId) {
        // 편집 모드
        await schedulerApi.updateScheduler(schedulerId, schedulerData);
        alert('작업이 수정되었습니다.');
      } else {
        // 생성 모드
        await schedulerApi.createScheduler(schedulerData);
        alert('작업이 추가되었습니다.');
      }
      
      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err.message || '작업 추가에 실패했습니다.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="scheduler-modal-overlay" onClick={onClose}>
      <div className="scheduler-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="scheduler-modal-header">
          <h3 className="scheduler-modal-title">{schedulerId ? '작업 수정' : '작업 추가'}</h3>
          <button className="scheduler-modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="scheduler-modal-body">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>로딩 중...</div>
          ) : (
            <>
              {/* 작업구분 선택 */}
              <div className="scheduler-form-row">
                <label className="scheduler-form-label">작업구분</label>
                <select
                  className="scheduler-form-select"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="">선택하세요</option>
                  {typeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

          {/* 사이트 선택 */}
          <div className="scheduler-form-row">
            <label className="scheduler-form-label">사이트</label>
            <select
              className="scheduler-form-select"
              value={site}
              onChange={(e) => setSite(e.target.value)}
            >
              <option value="">선택하세요</option>
              {siteOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* 상품카테고리 선택 (동기화가 아닐 때만 표시) */}
          {type !== 'sync' && (
            <div className="scheduler-form-row">
              <label className="scheduler-form-label">상품카테고리</label>
              <select
                className="scheduler-form-select"
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
                disabled={loadingCategories}
              >
                <option value="">선택하세요</option>
                <option value="자동">자동</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 작업내용 (도매꾹 선택시에만 표시, 동기화가 아닐 때만) */}
          {site === 'domaekkuk' && type !== 'sync' && (
            <>
              <div className="scheduler-form-row">
                <label className="scheduler-form-label">작업내용</label>
                <div className="scheduler-job-content-group">
                  <label className="scheduler-radio-label">
                    <input
                      type="radio"
                      name="jobContent"
                      value="best"
                      checked={jobContentType === 'best'}
                      onChange={(e) => setJobContentType(e.target.value as 'best' | 'keyword')}
                    />
                    <span>베스트100</span>
                  </label>
                  <label className="scheduler-radio-label">
                    <input
                      type="radio"
                      name="jobContent"
                      value="keyword"
                      checked={jobContentType === 'keyword'}
                      onChange={(e) => setJobContentType(e.target.value as 'best' | 'keyword')}
                    />
                    <span>키워드검색</span>
                  </label>
                </div>
              </div>

              {/* 키워드 입력 (키워드검색 선택 시 활성화) */}
              {jobContentType === 'keyword' && (
                <div className="scheduler-form-row">
                  <label className="scheduler-form-label">키워드</label>
                  <input
                    type="text"
                    className="scheduler-form-input"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="검색할 키워드를 입력하세요"
                  />
                </div>
              )}

            </>
          )}

          {/* 작업수량 (크롤링 또는 동기화 선택 시 표시) */}
          {(type === 'crawling' || type === 'sync') && (
            <div className="scheduler-form-row">
              <label className="scheduler-form-label">작업수량</label>
              <input
                type="number"
                className="scheduler-form-input"
                value={jobQuantity}
                onChange={(e) => setJobQuantity(e.target.value)}
                placeholder="수량을 입력하세요"
                min="1"
              />
            </div>
          )}

          {/* 작업주기 */}
          <div className="scheduler-form-row">
            <label className="scheduler-form-label">작업주기</label>
            <div className="scheduler-job-cycle-group">
              <input
                type="number"
                className="scheduler-form-input scheduler-job-cycle-input"
                value={jobCycleValue}
                onChange={(e) => setJobCycleValue(e.target.value)}
                placeholder="숫자 입력"
                min="1"
              />
              <select
                className="scheduler-form-select scheduler-job-cycle-select"
                value={jobCycleUnit}
                onChange={(e) => setJobCycleUnit(e.target.value)}
              >
                {cycleUnitOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
            </>
          )}
        </div>

        <div className="scheduler-modal-footer">
          <button className="scheduler-modal-button scheduler-modal-button-cancel" onClick={onClose}>
            취소
          </button>
          <button className="scheduler-modal-button scheduler-modal-button-submit" onClick={handleSubmit}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}


