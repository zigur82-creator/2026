/**
 * 실시간 연결 상태 표시 컴포넌트
 */
import React from 'react';
import './ConnectionStatus.css';

export interface ConnectionStatusProps {
  connected: boolean;
  connectedText?: string;
  disconnectedText?: string;
  style?: React.CSSProperties;
  className?: string;
}

export default function ConnectionStatus({
  connected,
  connectedText = '실시간 업데이트 중',
  disconnectedText = '연결 끊김',
  style,
  className = ''
}: ConnectionStatusProps) {
  return (
    <div 
      className={`connection-status ${connected ? 'connected' : 'disconnected'} ${className}`}
      style={style}
    >
      <span className="connection-status-indicator"></span>
      <span className="connection-status-text">
        {connected ? connectedText : disconnectedText}
      </span>
    </div>
  );
}









