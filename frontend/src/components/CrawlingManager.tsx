/**
 * 크롤링 관리 컴포넌트
 */
import { useState, useEffect } from 'react';
import { crawlingApi } from '../api/crawling';
import type { CrawlingJob, CrawlingSite } from '../api/crawling';
import './CrawlingManager.css';

export default function CrawlingManager() {
  const [jobs, setJobs] = useState<CrawlingJob[]>([]);
  const [sites, setSites] = useState<CrawlingSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [crawlingType, setCrawlingType] = useState('best');
  const [keyword, setKeyword] = useState('');
  const [pages, setPages] = useState(1);
  const [isCrawling, setIsCrawling] = useState(false);

  useEffect(() => {
    loadJobs();
    loadSites();
  }, []);

  const loadJobs = async () => {
    try {
      const response = await crawlingApi.getJobs({ page: 1, page_size: 20 });
      setJobs(response.data.items);
    } catch (err: any) {
      setError(err.message || '작업 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const loadSites = async () => {
    try {
      const response = await crawlingApi.getSites();
      setSites(response.sites);
    } catch (err: any) {
      console.error('사이트 목록 로드 실패:', err);
    }
  };

  const handleStartCrawling = async () => {
    try {
      setIsCrawling(true);
      setError(null);

      // 크롤링 작업 시작
      const startResponse = await crawlingApi.startCrawling({
        site_type: 'domaekkuk',
        job_type: crawlingType === 'search' ? 'Search' : 'ProductList',
        parameters: {
          type: crawlingType,
          keyword: keyword || undefined,
          pages: pages,
        },
      });

      // 실제 크롤링 실행
      await crawlingApi.crawlDomeggook({
        type: crawlingType,
        keyword: keyword || undefined,
        pages: pages,
      });

      alert('크롤링이 시작되었습니다.');
      loadJobs();
    } catch (err: any) {
      setError(err.message || '크롤링 시작에 실패했습니다.');
    } finally {
      setIsCrawling(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; className: string }> = {
      Pending: { label: '대기', className: 'status-pending' },
      Running: { label: '실행중', className: 'status-running' },
      Completed: { label: '완료', className: 'status-completed' },
      Failed: { label: '실패', className: 'status-failed' },
      Cancelled: { label: '취소', className: 'status-cancelled' },
    };

    const statusInfo = statusMap[status] || { label: status, className: 'status-unknown' };
    return (
      <span className={`status-badge ${statusInfo.className}`}>
        {statusInfo.label}
      </span>
    );
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('ko-KR');
  };

  return (
    <div className="crawling-manager-container">
      <h1>크롤링 관리</h1>

      {/* 크롤링 시작 폼 */}
      <div className="crawling-form">
        <h2>새 크롤링 작업</h2>
        <div className="form-group">
          <label>크롤링 타입</label>
          <select
            value={crawlingType}
            onChange={(e) => setCrawlingType(e.target.value)}
            className="form-input"
          >
            <option value="best">베스트 상품</option>
            <option value="search">검색</option>
          </select>
        </div>

        {crawlingType === 'search' && (
          <div className="form-group">
            <label>검색 키워드</label>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="검색할 키워드를 입력하세요"
              className="form-input"
            />
          </div>
        )}

        <div className="form-group">
          <label>페이지 수</label>
          <input
            type="number"
            value={pages}
            onChange={(e) => setPages(parseInt(e.target.value) || 1)}
            min="1"
            max="10"
            className="form-input"
          />
        </div>

        <button
          onClick={handleStartCrawling}
          disabled={isCrawling}
          className="start-button"
        >
          {isCrawling ? '크롤링 중...' : '크롤링 시작'}
        </button>
      </div>

      {/* 에러 메시지 */}
      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {/* 작업 목록 */}
      <div className="jobs-section">
        <h2>크롤링 작업 이력</h2>
        {loading ? (
          <div className="loading">로딩 중...</div>
        ) : (
          <div className="jobs-table">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>사이트</th>
                  <th>타입</th>
                  <th>상태</th>
                  <th>전체</th>
                  <th>성공</th>
                  <th>실패</th>
                  <th>시작일시</th>
                  <th>완료일시</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{job.id}</td>
                    <td>{job.site_type}</td>
                    <td>{job.job_type}</td>
                    <td>{getStatusBadge(job.status)}</td>
                    <td>{job.total_items}</td>
                    <td className="success-count">{job.success_count}</td>
                    <td className="fail-count">{job.fail_count}</td>
                    <td>{formatDate(job.started_at)}</td>
                    <td>{formatDate(job.completed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {jobs.length === 0 && (
              <div className="empty-message">작업 이력이 없습니다.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

