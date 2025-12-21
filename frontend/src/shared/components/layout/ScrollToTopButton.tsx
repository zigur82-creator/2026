/**
 * 스크롤 투 탑 버튼 컴포넌트
 * 화면 최상단으로 스크롤
 * - 일정 스크롤 이상 내려갔을 때만 표시
 */
import { useState, useEffect } from 'react';
import './ScrollToTopButton.css';

interface ScrollToTopButtonProps {
  onClick: () => void;
  className?: string;
  scrollContainerId?: string; // 스크롤 컨테이너 ID (기본값: window)
  showAfter?: number; // 버튼을 표시할 스크롤 위치 (기본값: 300px)
}

export default function ScrollToTopButton({ 
  onClick, 
  className = '', 
  scrollContainerId,
  showAfter = 300 
}: ScrollToTopButtonProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  
  useEffect(() => {
    const scrollContainer = scrollContainerId 
      ? document.getElementById(scrollContainerId)
      : null;
    
    const handleScroll = () => {
      if (scrollContainer) {
        // 특정 컨테이너의 스크롤 위치 확인
        setIsVisible(scrollContainer.scrollTop > showAfter);
      } else {
        // window 스크롤 위치 확인
        setIsVisible(window.scrollY > showAfter);
      }
    };

    // 초기 상태 확인
    handleScroll();

    // 스크롤 이벤트 리스너 등록
    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleScroll);
    } else {
      window.addEventListener('scroll', handleScroll);
    }

    // 클린업
    return () => {
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleScroll);
      } else {
        window.removeEventListener('scroll', handleScroll);
      }
    };
  }, [scrollContainerId, showAfter]);
  
  // 버튼이 보이지 않으면 렌더링하지 않음
  if (!isVisible) {
    return null;
  }
  
  return (
    <button
      onClick={onClick}
      className={`scroll-to-top-button ${className} ${isHovered ? 'hovered' : ''}`}
      aria-label="최상단으로 이동"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 19V5M5 12L12 5L19 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}









